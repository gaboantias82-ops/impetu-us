export function normalizeTxHash(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hash = value.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(hash) ? hash : null;
}

export function normalizeUsdtAmount(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const amount = String(value).trim();
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(amount)) return null;
  return Number(amount) > 0 ? amount : null;
}
