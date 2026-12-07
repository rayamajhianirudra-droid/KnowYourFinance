package com.kyf.knowyourfinance.service;

import com.kyf.knowyourfinance.dto.BackupFile;
import com.kyf.knowyourfinance.dto.BackupTransaction;
import com.kyf.knowyourfinance.dto.RestoreResult;
import com.kyf.knowyourfinance.model.Transaction;
import com.kyf.knowyourfinance.model.TransactionCategory;
import com.kyf.knowyourfinance.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Exports an account's transactions as a structured, versioned backup and
 * restores them.
 *
 * <p>Two things are deliberate. The backup holds only the person's own
 * financial data - no passwords, tokens, or database ids - so it carries no
 * account secrets. And on restore the signed-in account is always the owner:
 * whatever a file might claim is ignored, so a backup can never be used to
 * write into another account. Rows that already exist are skipped rather than
 * duplicated, and malformed rows are counted and skipped, never saved.
 */
@Service
public class BackupService {
    private final TransactionRepository transactions;

    public BackupService(TransactionRepository transactions) {
        this.transactions = transactions;
    }

    @Transactional(readOnly = true)
    public BackupFile export(long ownerId) {
        List<BackupTransaction> rows = transactions.findByUserId(ownerId).stream()
                .map(t -> new BackupTransaction(t.getDate(), t.getDescription(), t.getAmount(),
                        t.getType(), t.getCategory()))
                .toList();
        return new BackupFile(BackupFile.APP, BackupFile.VERSION, Instant.now(), rows);
    }

    @Transactional
    public RestoreResult restore(long ownerId, BackupFile file, boolean preview) {
        List<BackupTransaction> rows = (file == null || file.transactions() == null)
                ? List.of() : file.transactions();

        // One query: the account's existing transactions as signatures to match against.
        Set<String> existing = new HashSet<>();
        for (Transaction t : transactions.findByUserId(ownerId)) {
            existing.add(signature(t.getDate(), t.getDescription(), t.getAmount(),
                    t.getType() == null ? null : t.getType().name(),
                    t.getCategory() == null ? null : t.getCategory().name()));
        }

        int imported = 0;
        int duplicates = 0;
        int invalid = 0;
        List<Transaction> toSave = new ArrayList<>();
        Set<String> seenInFile = new HashSet<>();

        for (BackupTransaction row : rows) {
            if (!isValid(row)) {
                invalid++;
                continue;
            }
            TransactionCategory category = row.category() == null ? TransactionCategory.OTHER : row.category();
            String sig = signature(row.date(), row.description(), row.amount(), row.type().name(), category.name());
            if (existing.contains(sig) || seenInFile.contains(sig)) {
                duplicates++;
                continue;
            }
            seenInFile.add(sig);
            imported++;
            // Owner is always the signed-in account - never anything from the file.
            toSave.add(new Transaction(row.date(), row.description().strip(), row.amount(),
                    row.type(), category, ownerId));
        }

        if (!preview && !toSave.isEmpty()) {
            transactions.saveAll(toSave);
        }
        return new RestoreResult(!preview, rows.size(), imported, duplicates, invalid);
    }

    private static boolean isValid(BackupTransaction row) {
        return row != null
                && row.date() != null
                && row.amount() != null
                && row.type() != null
                && row.description() != null
                && !row.description().isBlank();
    }

    private static String signature(LocalDate date, String description, BigDecimal amount,
                                    String type, String category) {
        return date + "|"
                + (description == null ? "" : description.strip()) + "|"
                + (amount == null ? "" : amount.stripTrailingZeros().toPlainString()) + "|"
                + type + "|" + category;
    }
}
