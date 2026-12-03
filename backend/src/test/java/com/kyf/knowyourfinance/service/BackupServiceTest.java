package com.kyf.knowyourfinance.service;

import com.kyf.knowyourfinance.dto.BackupFile;
import com.kyf.knowyourfinance.dto.BackupTransaction;
import com.kyf.knowyourfinance.dto.RestoreResult;
import com.kyf.knowyourfinance.model.Transaction;
import com.kyf.knowyourfinance.model.TransactionCategory;
import com.kyf.knowyourfinance.model.TransactionType;
import com.kyf.knowyourfinance.repository.TransactionRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BackupServiceTest {
    private final TransactionRepository transactions = mock(TransactionRepository.class);
    private final BackupService service = new BackupService(transactions);

    private static Transaction tx(String date, String desc, String amount, TransactionCategory cat, long owner) {
        return new Transaction(LocalDate.parse(date), desc, new BigDecimal(amount), TransactionType.EXPENSE, cat, owner);
    }

    private static BackupTransaction row(String date, String desc, String amount, TransactionCategory cat) {
        return new BackupTransaction(LocalDate.parse(date), desc, new BigDecimal(amount), TransactionType.EXPENSE, cat);
    }

    @Test
    void exportCarriesTheFieldsAndNoSecrets() {
        when(transactions.findByUserId(-5L)).thenReturn(List.of(
                tx("2026-09-01", "Coffee", "4.25", TransactionCategory.DINING, -5L)));

        BackupFile file = service.export(-5L);

        assertEquals(BackupFile.APP, file.app());
        assertEquals(BackupFile.VERSION, file.version());
        assertEquals(1, file.transactions().size());
        BackupTransaction only = file.transactions().get(0);
        assertEquals("Coffee", only.description());
        assertEquals(0, new BigDecimal("4.25").compareTo(only.amount()));
        // A BackupTransaction has no id or owner field at all, so none can leak - a compile-time guarantee.
    }

    @Test
    void restoreSkipsDuplicatesAndInvalidRowsAndImportsTheRest() {
        when(transactions.findByUserId(-5L)).thenReturn(List.of(
                tx("2026-09-01", "Coffee", "4.25", TransactionCategory.DINING, -5L)));
        BackupFile file = new BackupFile(BackupFile.APP, BackupFile.VERSION, Instant.now(), List.of(
                row("2026-09-01", "Coffee", "4.25", TransactionCategory.DINING),      // already present
                row("2026-09-02", "Books", "20.00", TransactionCategory.SHOPPING),    // new
                row("2026-09-02", "Books", "20.00", TransactionCategory.SHOPPING),    // duplicate within the file
                new BackupTransaction(null, "no date", new BigDecimal("1"), TransactionType.EXPENSE, TransactionCategory.OTHER)));

        RestoreResult result = service.restore(-5L, file, false);

        assertTrue(result.applied());
        assertEquals(4, result.total());
        assertEquals(1, result.imported());
        assertEquals(2, result.duplicates());
        assertEquals(1, result.invalid());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Transaction>> saved = ArgumentCaptor.forClass(List.class);
        verify(transactions).saveAll(saved.capture());
        assertEquals(1, saved.getValue().size());
        assertEquals("Books", saved.getValue().get(0).getDescription());
        assertEquals(-5L, saved.getValue().get(0).getUserId());  // owner is the caller
    }

    @Test
    void previewCountsButWritesNothing() {
        when(transactions.findByUserId(-5L)).thenReturn(List.of());
        BackupFile file = new BackupFile(BackupFile.APP, BackupFile.VERSION, Instant.now(), List.of(
                row("2026-09-02", "Books", "20.00", TransactionCategory.SHOPPING)));

        RestoreResult result = service.restore(-5L, file, true);

        assertFalse(result.applied());
        assertEquals(1, result.imported());
        verify(transactions, never()).saveAll(any());
    }

    @Test
    void restoreAlwaysOwnsRestoredRowsToTheCaller() {
        when(transactions.findByUserId(-9L)).thenReturn(List.of());
        BackupFile file = new BackupFile(BackupFile.APP, BackupFile.VERSION, Instant.now(), List.of(
                row("2026-09-02", "Books", "20.00", TransactionCategory.SHOPPING)));

        service.restore(-9L, file, false);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Transaction>> saved = ArgumentCaptor.forClass(List.class);
        verify(transactions).saveAll(saved.capture());
        assertEquals(-9L, saved.getValue().get(0).getUserId());
    }
}
