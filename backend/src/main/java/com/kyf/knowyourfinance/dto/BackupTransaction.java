package com.kyf.knowyourfinance.dto;

import com.kyf.knowyourfinance.model.TransactionCategory;
import com.kyf.knowyourfinance.model.TransactionType;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * One transaction inside a backup file - only the fields a person would want
 * back, never the internal id or the account owner.
 */
public record BackupTransaction(LocalDate date, String description, BigDecimal amount,
                                TransactionType type, TransactionCategory category) {}
