// Small helpers for showing a person's name.

/** "Ada Lovelace" becomes "AL". A single name gives one letter. */
export function initials(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** "Ada Lovelace" becomes "Ada". */
export function firstName(fullName) {
  return String(fullName || "").trim().split(/\s+/)[0] || "";
}

/** Formats First + optional Middle initial + Last, e.g. "Sujal K. Rao". */
export function formatFullName(first, middle, last) {
  const f = String(first || "").trim().replace(/\s+/g, " ");
  const m = String(middle || "").trim();
  const l = String(last || "").trim().replace(/\s+/g, " ");
  return [f, m ? `${m[0].toUpperCase()}.` : "", l].filter(Boolean).join(" ");
}
