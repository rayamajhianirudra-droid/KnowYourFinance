import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BackupDialog from "../components/BackupDialog";
import { getBackup, restoreBackup } from "../api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_BACKUP = {
  app: "knowyourfinance",
  version: "1",
  exportedAt: "2026-12-01T00:00:00Z",
  transactions: [{ date: "2026-09-02", description: "Books", amount: 20, type: "EXPENSE", category: "SHOPPING" }],
};

function stubFetch(handler) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    if (String(url).endsWith("/csrf")) {
      return { ok: true, json: async () => ({ headerName: "X-CSRF-TOKEN", token: "mock-token" }) };
    }
    const result = handler(String(url), options);
    return { ok: result.ok ?? true, status: result.status ?? 200, json: async () => result.body };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("backup api", () => {
  it("restoreBackup posts the file with the preview flag", async () => {
    const fetchMock = stubFetch(() => ({ body: { applied: false, total: 1, imported: 1, duplicates: 0, invalid: 0 } }));
    await restoreBackup(SAMPLE_BACKUP, true);
    const call = fetchMock.mock.calls.find(([u]) => u.includes("/backup/restore"));
    expect(call[0]).toContain("preview=true");
    expect(call[1].method).toBe("POST");
    expect(JSON.parse(call[1].body)).toEqual(SAMPLE_BACKUP);
  });

  it("getBackup reads the backup", async () => {
    stubFetch(() => ({ body: SAMPLE_BACKUP }));
    expect(await getBackup()).toEqual(SAMPLE_BACKUP);
  });
});

describe("BackupDialog", () => {
  it("downloads a backup file", async () => {
    stubFetch((url) => (url.endsWith("/api/backup") ? { body: SAMPLE_BACKUP } : { body: {} }));
    const createUrl = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", { ...URL, createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const clicks = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<BackupDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    await waitFor(() => expect(createUrl).toHaveBeenCalled());
    expect(clicks).toHaveBeenCalled();
  });

  it("previews a restore then applies it on confirm, calling onRestored", async () => {
    const fetchMock = stubFetch((url, options) => {
      if (url.includes("/backup/restore")) {
        const applied = url.includes("preview=false");
        return { body: { applied, total: 1, imported: 1, duplicates: 0, invalid: 0 } };
      }
      return { body: {} };
    });
    const onRestored = vi.fn();
    render(<BackupDialog onClose={() => {}} onRestored={onRestored} />);

    const input = screen.getByLabelText("Choose a backup file");
    const file = new File([JSON.stringify(SAMPLE_BACKUP)], "backup.json", { type: "application/json" });
    // jsdom File.text() works in this environment.
    fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByText(/1 new to add/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add 1 transactions" }));

    expect(await screen.findByText(/Added 1 transactions/)).toBeTruthy();
    expect(onRestored).toHaveBeenCalled();
    // A preview call and an apply call were both made.
    const restoreCalls = fetchMock.mock.calls.filter(([u]) => u.includes("/backup/restore"));
    expect(restoreCalls.some(([u]) => u.includes("preview=true"))).toBe(true);
    expect(restoreCalls.some(([u]) => u.includes("preview=false"))).toBe(true);
  });

  it("rejects a file that is not valid JSON", async () => {
    stubFetch(() => ({ body: {} }));
    render(<BackupDialog onClose={() => {}} />);
    const input = screen.getByLabelText("Choose a backup file");
    const bad = new File(["not json {{{"], "bad.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [bad] } });
    expect(await screen.findByText(/not valid JSON/)).toBeTruthy();
  });
});
