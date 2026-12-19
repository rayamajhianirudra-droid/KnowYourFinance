import { useCallback, useEffect, useRef, useState } from "react";
import { uploadStatements } from "../api";

const SUPPORTED_EXT = /\.(csv|tsv|txt|xlsx)$/i;

function fileSignature(file) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/**
 * Local Bank Statement Sync Bridge:
 * - Links a local statements folder (File System Access API or multi-file fallback).
 * - Tracks already-synced file signatures so only new/updated statements are imported.
 * - Supports optional 30-second Auto-Sync background watching while the tab is open.
 */
export default function LocalSyncBridge({ onSynced }) {
  const [folderName, setFolderName] = useState("");
  const [queuedFiles, setQueuedFiles] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [autoWatch, setAutoWatch] = useState(false);
  const [lastChecked, setLastChecked] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [showPresets, setShowPresets] = useState(false);

  const dirHandleRef = useRef(null);
  const seenFilesRef = useRef(new Set());

  const scanDirectory = useCallback(async (dir, { autoImport = false } = {}) => {
    const found = [];
    for await (const entry of dir.values()) {
      if (entry.kind === "file" && SUPPORTED_EXT.test(entry.name)) {
        const file = await entry.getFile();
        if (!seenFilesRef.current.has(fileSignature(file))) {
          found.push(file);
        }
      }
    }
    const limited = found.slice(0, 12);
    setLastChecked(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));

    if (autoImport && limited.length > 0) {
      setSyncing(true);
      setError("");
      try {
        const result = await uploadStatements(limited, { preview: false });
        const importedCount = (result?.results || []).filter((r) => !r.error).length;
        limited.forEach((f) => seenFilesRef.current.add(fileSignature(f)));
        setQueuedFiles([]);
        setStatus(`Auto-synced ${importedCount} new statement file(s) from "${dir.name}".`);
        onSynced?.();
      } catch (err) {
        setError(err.message || "Auto-sync failed.");
      } finally {
        setSyncing(false);
      }
      return;
    }

    setQueuedFiles(limited);
    setStatus(
      limited.length > 0
        ? `Found ${limited.length} new statement file(s) in "${dir.name}". Ready to sync.`
        : `Folder "${dir.name}" is up to date — no new statements.`,
    );
  }, [onSynced]);

  useEffect(() => {
    if (!autoWatch || !dirHandleRef.current) return undefined;
    const id = window.setInterval(() => {
      if (dirHandleRef.current && !syncing) {
        scanDirectory(dirHandleRef.current, { autoImport: true }).catch(() => {});
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [autoWatch, syncing, scanDirectory]);

  async function pickFolder() {
    setError("");
    setStatus("");
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const dir = await window.showDirectoryPicker({ mode: "read" });
        dirHandleRef.current = dir;
        setFolderName(dir.name);
        await scanDirectory(dir, { autoImport: autoWatch });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    document.getElementById("kyf-bridge-file-input")?.click();
  }

  function onFallbackFiles(e) {
    const files = Array.from(e.target.files || []).filter((f) => SUPPORTED_EXT.test(f.name)).slice(0, 12);
    setFolderName("Selected statements");
    setQueuedFiles(files);
    setStatus(files.length > 0 ? `Queued ${files.length} statement file(s) for sync.` : "");
    e.target.value = "";
  }

  async function runSync() {
    if (queuedFiles.length === 0) return;
    setSyncing(true);
    setError("");
    try {
      const result = await uploadStatements(queuedFiles, { preview: false });
      const importedCount = (result?.results || []).filter((r) => !r.error).length;
      queuedFiles.forEach((f) => seenFilesRef.current.add(fileSignature(f)));
      setQueuedFiles([]);
      setStatus(`Synced ${importedCount} statement file(s) into your local vault.`);
      onSynced?.();
    } catch (err) {
      setError(err.message || "Could not sync statements.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="panel sync-bridge" aria-label="Local statement sync bridge">
      <div className="sync-bridge__header">
        <div>
          <span className="home-widget__eyebrow">
            Local Sync Bridge {autoWatch && dirHandleRef.current ? "• AUTO-SYNC LIVE" : ""}
          </span>
          <h2 className="panel-title">Auto-scan &amp; background sync</h2>
          <p className="muted">
            Link your local Downloads/Statements folder to automatically detect &amp; import new CSV, TSV, TXT, or Excel exports—zero bank passwords required.
          </p>
        </div>
        <div className="sync-bridge__actions">
          <button type="button" className="btn btn--secondary" onClick={pickFolder} disabled={syncing}>
            {folderName ? `Rescan "${folderName}"` : "Link local folder"}
          </button>
          {queuedFiles.length > 0 && (
            <button type="button" className="btn btn--primary" onClick={runSync} disabled={syncing}>
              {syncing ? "Syncing..." : `Sync ${queuedFiles.length} file${queuedFiles.length === 1 ? "" : "s"}`}
            </button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={autoWatch}
            className={`sync-bridge__toggle${autoWatch ? " sync-bridge__toggle--on" : ""}`}
            onClick={() => setAutoWatch((prev) => !prev)}
          >
            <span>Auto-sync (30s): {autoWatch ? "ON" : "OFF"}</span>
          </button>
          <button type="button" className="link-btn" onClick={() => setShowPresets((p) => !p)}>
            {showPresets ? "Hide bank export tips" : "Bank export tips"}
          </button>
        </div>
      </div>

      <input
        id="kyf-bridge-file-input"
        type="file"
        multiple
        accept=".csv,.tsv,.txt,.xlsx"
        className="sr-only"
        onChange={onFallbackFiles}
      />

      {lastChecked && (
        <p className="muted power-hub__note">Last scanned: {lastChecked}</p>
      )}
      {status && <p className="profile__status" role="status">{status}</p>}
      {error && <p className="field__error" role="alert">{error}</p>}

      {showPresets && (
        <div className="sync-bridge__presets">
          <span><strong>Chase / Capital One:</strong> Account → Download account activity → CSV</span>
          <span><strong>Bank of America / Wells Fargo:</strong> Statements &amp; Documents → Download → Comma Delimited (CSV)</span>
          <span><strong>Amex:</strong> Statements &amp; Activity → Download → CSV / Excel</span>
        </div>
      )}
    </section>
  );
}
