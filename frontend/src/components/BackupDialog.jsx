import { useEffect, useRef, useState } from "react";
import { getBackup, restoreBackup } from "../api";
import { downloadBackupFile } from "../utils/backup";

/**
 * Download a backup of the account's transactions, or restore one. A restore
 * always previews first - it says how many transactions are new, how many are
 * already here, and how many are unreadable - so nothing is written until the
 * person confirms. Duplicates are skipped, so restoring the same file twice is
 * safe.
 */
export default function BackupDialog({ onClose, onRestored }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [pendingFile, setPendingFile] = useState(null);
  const [done, setDone] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    function onKey(e) { if (e.key === "Escape" && !busy) onClose(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function download() {
    setBusy(true);
    setError("");
    try {
      downloadBackupFile(await getBackup());
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function onFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setError("");
    setDone(null);
    setPreview(null);
    setPendingFile(null);
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setError("That file is not valid JSON.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setBusy(true);
    try {
      setPreview(await restoreBackup(parsed, true));
      setPendingFile(parsed);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function confirmRestore() {
    if (!pendingFile) return;
    setBusy(true);
    setError("");
    try {
      const result = await restoreBackup(pendingFile, false);
      setDone(result);
      setPreview(null);
      setPendingFile(null);
      if (result.imported > 0 && onRestored) onRestored();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="backup-title">
        <h2 className="dialog__title" id="backup-title">Back up and restore</h2>
        <p className="muted">
          Your backup is a plain JSON file of your transactions. It holds no password or login
          details, so it is safe to keep.
        </p>

        <h3>Download a backup</h3>
        <button type="button" className="btn btn--primary" onClick={download} disabled={busy}>
          {busy ? "Working…" : "Download backup"}
        </button>

        <h3>Restore from a backup</h3>
        <label className="field">
          <span className="field__label">Choose a backup file</span>
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} disabled={busy} />
        </label>

        {preview && (
          <>
            <p role="status">
              This backup has {preview.total} transactions: {preview.imported} new to add,{" "}
              {preview.duplicates} already here{preview.invalid > 0 ? `, ${preview.invalid} unreadable` : ""}.
            </p>
            <div className="dialog__actions">
              <button type="button" className="btn btn--primary" disabled={busy || preview.imported === 0}
                onClick={confirmRestore}>
                {busy ? "Restoring…" : `Add ${preview.imported} transactions`}
              </button>
            </div>
          </>
        )}

        {done && (
          <p role="status">
            Restored. Added {done.imported} transactions, skipped {done.duplicates} already here.
          </p>
        )}

        {error && <p className="field__error" role="alert">{error}</p>}

        <div className="dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>Close</button>
        </div>
      </div>
    </div>
  );
}
