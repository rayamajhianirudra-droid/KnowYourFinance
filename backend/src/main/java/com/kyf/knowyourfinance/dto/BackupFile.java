package com.kyf.knowyourfinance.dto;

import java.time.Instant;
import java.util.List;

/**
 * The structure of a downloadable backup. It is deliberately spare: the app
 * name and a format version (so a restore can tell it is reading a backup it
 * understands), when it was made, and the account's transactions. It holds no
 * passwords, tokens, database ids, or account owner - only the person's own
 * financial data - so the file is safe to keep and carries no account secrets.
 */
public record BackupFile(String app, String version, Instant exportedAt, List<BackupTransaction> transactions) {
    public static final String APP = "knowyourfinance";
    public static final String VERSION = "1";
}
