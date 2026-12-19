package com.kyf.knowyourfinance.dto;

/**
 * The outcome of a restore. When applied is false it was a preview - nothing
 * was written - so the person can see what a restore would do before confirming.
 * imported counts the new transactions (added, or that would be added),
 * duplicates the ones already present, and invalid the malformed rows skipped.
 */
public record RestoreResult(boolean applied, int total, int imported, int duplicates, int invalid) {}
