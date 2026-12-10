import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTxHash, normalizeUsdtAmount } from "./validation.ts";

test("normalizes valid transaction hashes", () => {
  assert.equal(normalizeTxHash("A".repeat(64)), "a".repeat(64));
});

test("rejects malformed transaction hashes", () => {
  for (const value of ["", "a".repeat(63), "g".repeat(64), "0x" + "a".repeat(64), 123]) {
    assert.equal(normalizeTxHash(value), null);
  }
});

test("accepts valid USDT decimal amounts", () => {
  for (const value of ["1", "0.01", "123456789012.12345678", 2.5]) {
    assert.notEqual(normalizeUsdtAmount(value), null);
  }
});

test("rejects zero, negative, exponent and excessive precision", () => {
  for (const value of ["0", "-1", "1e3", "1.123456789", "1000000000000", "  ", null]) {
    assert.equal(normalizeUsdtAmount(value), null);
  }
});
