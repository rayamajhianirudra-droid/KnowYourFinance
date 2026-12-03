package com.kyf.knowyourfinance.controller;

import com.kyf.knowyourfinance.auth.AccountPrincipal;
import com.kyf.knowyourfinance.dto.BackupFile;
import com.kyf.knowyourfinance.dto.RestoreResult;
import com.kyf.knowyourfinance.service.BackupService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * GET  /api/backup          - download the signed-in account's transactions as a backup.
 * POST /api/backup/restore  - restore transactions from a backup into the signed-in account.
 *
 * Both are account-scoped: an account only ever reads or writes its own data.
 */
@RestController
@RequestMapping("/api/backup")
public class BackupController {
    private final BackupService backups;

    public BackupController(BackupService backups) {
        this.backups = backups;
    }

    @GetMapping
    public BackupFile export(@AuthenticationPrincipal AccountPrincipal account) {
        return backups.export(account.ownerId());
    }

    /**
     * Restores a backup. preview=true (the default) validates and counts what
     * would happen without writing anything, so the person can confirm first;
     * preview=false applies it. The file is rejected unless it is a backup this
     * app recognises.
     */
    @PostMapping("/restore")
    public RestoreResult restore(@AuthenticationPrincipal AccountPrincipal account,
                                 @RequestBody BackupFile file,
                                 @RequestParam(defaultValue = "true") boolean preview) {
        if (file == null || !BackupFile.APP.equals(file.app()) || !BackupFile.VERSION.equals(file.version())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "This file is not a KnowYourFinance backup (expected version " + BackupFile.VERSION + ").");
        }
        return backups.restore(account.ownerId(), file, preview);
    }
}
