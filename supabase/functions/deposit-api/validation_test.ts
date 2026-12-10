import { normalizeTxHash, normalizeUsdtAmount } from "./validation.ts";

Deno.test("normalizes valid transaction hashes", () => {
  const hash = "A".repeat(64);
  if (normalizeTxHash(hash) !== "a".repeat(64)) throw new Error("hash not normalized");
});

Deno.test("rejects malformed transaction hashes", () => {
  for (const value of ["", "a".repeat(63), "g".repeat(64), "0x" + "a".repeat(64), 123]) {
    if (normalizeTxHash(value) !== null) throw new Error("invalid hash accepted");
  }
});

Deno.test("accepts USDT amounts with up to eight decimals", () => {
  for (const value of ["1", "0.01", "123456789012.12345678", 2.5]) {
    if (normalizeUsdtAmount(value) === null) throw new Error("valid amount rejected");
  }
});

Deno.test("rejects zero, negatives, exponent notation and excess precision", () => {
  for (const value of ["0", "-1", "1e3", "1.123456789", "1000000000000", "  ", null]) {
    if (normalizeUsdtAmount(value) !== null) throw new Error("invalid amount accepted");
  }
});
