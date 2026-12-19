/**
 * Saves a backup object to a JSON file on the person's computer, using the same
 * anchor-click trick as the CSV export. The file is pretty-printed so it is
 * readable, and the temporary object URL is released afterwards.
 */
export function downloadBackupFile(data) {
  const today = new Date().toLocaleDateString("en-CA");
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `know-your-finance-backup-${today}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
