# 27. Financial data backup and restore

## What changed

A new "Backup" button in the top bar lets a person download their transactions as a plain, versioned JSON file, and restore one later. The file holds only the person's own financial data - **no password, login token, database id, or account owner** - so it is safe to keep and carries no account secrets.

Restoring always **previews first**: it says how many transactions in the file are new, how many are already here, and how many are unreadable, so nothing is written until the person confirms. Duplicates are skipped by matching on the date, description, amount, type and category, so restoring the same file twice adds nothing the second time. Malformed rows are counted and skipped, never saved.

The endpoints are `GET /api/backup` (download) and `POST /api/backup/restore?preview=true|false`. Both are scoped to the signed-in account. On restore the signed-in account is **always** the owner of the restored rows - anything a file might claim about ownership is ignored - so a backup can never be used to write into someone else's account. A file is rejected unless it is a backup this app recognises (the right app name and format version).

## How it was checked

A unit test fixes the restore logic: duplicates (already present and repeated within the file) and invalid rows are skipped, the rest are imported, a preview writes nothing, and every restored row is owned by the caller. A controller test checks the wiring: export uses the signed-in account, a file that is not a backup is refused, and restore defaults to a preview. The full backend suite (274 tests) and frontend suite (278 tests) pass and the frontend builds.

The flow was also run end to end against a live Docker Compose stack: signing up, adding a transaction, downloading the backup (confirmed it contained the transaction and **no** password/token/owner), restoring the same file (0 imported, 1 duplicate), previewing a file with one extra transaction (1 new, 1 duplicate, nothing written), applying it (the list grew to two), and confirming a second account's backup was empty - it could not see the first account's data.

## Limits

This first version backs up transactions - the core financial data. Budgets, savings goals and category rules are not yet in the file; the format is versioned so they can be added later without breaking older backups. The restore matches duplicates on the transaction's own fields, so two genuinely identical transactions on the same day are treated as one.
