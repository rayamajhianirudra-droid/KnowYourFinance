export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (p) => p.length >= 8 },
  { id: "upper", label: "One uppercase letter (A-Z)", test: (p) => /[A-Z]/.test(p) },
  { id: "lower", label: "One lowercase letter (a-z)", test: (p) => /[a-z]/.test(p) },
  { id: "number", label: "One number (0-9)", test: (p) => /[0-9]/.test(p) },
  { id: "special", label: "One special character (@, #, !, etc.)", test: (p) => /[^A-Za-z0-9\s]/.test(p) },
];

export function validatePassword(password) {
  const value = String(password || "");
  if (new TextEncoder().encode(value).length > 72) {
    return "Password exceeds 72 UTF-8 bytes.";
  }
  const failing = PASSWORD_RULES.filter((rule) => !rule.test(value));
  if (failing.length > 0) {
    return "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.";
  }
  return "";
}
