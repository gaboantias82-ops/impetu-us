# ÍMPETU US — USDT deposits (prelaunch)

## Scope
This is a prelaunch implementation only. It is stored on a feature branch and is not deployed or applied to the active database.

## Included
- Treasury config seed for owner-supplied USDT TRC20 and BEP20 addresses.
- Compatibility migration for the two known deposit-request column layouts.
- Player deposit screen: hides receiving addresses and submission controls while intake is disabled; shows only verified configuration when enabled.
- Authenticated frontend client uses the current Supabase session token; no service key is exposed in the browser.
- `deposit-api` Edge Function:
  - `deposit_info`: returns receiving addresses and disabled/enabled flags.
  - `deposit_submit`: records the player's network, decimal USDT amount and 64-hex TXID when intake is enabled.
  - `deposit_history`: returns only the authenticated player's latest 25 requests.
  - `deposit_queue`: returns the pending queue only to an active treasury admin.
- Submission throttling: maximum 5 deposit requests per player in a rolling 15-minute window.
- GitHub Actions prelaunch checks validate browser/Edge Function syntax and run the deposit input validation tests.
  - `deposit_review`: admin/finance-only manual review.
- Transactional review RPC locks the request and the player's USDT cash wallet, credits the real-cash balance, appends one cash-ledger entry, and records an admin audit event.
- Unique TXID and ledger idempotency keys prevent double submissions/credits.

## Accounting boundary
USDT deposits are credited to `cash_wallets.available_balance` and `cash_ledger_entries`, asset `USDT`. They do not change `wallets.balance_us` or the game's virtual currency. No fixed USDT-to-game-token conversion is assumed.

## Deliberately disabled
`deposit_intake_enabled=false` and `auto_credit_enabled=false`. Public deposit submissions remain blocked until the receiving addresses are confirmed inside BingX and the complete flow is tested in staging.

## Verification boundary
The current review workflow is manual. The 20 TRC20 / 15 BEP20 confirmation values are provisional defaults, not universal finality guarantees; tune them to the selected blockchain data provider and operational risk policy. It requires an authorized reviewer to attest that the TXID exists, the chain is correct, the exact USDT token contract and receiving address match, the amount is correct, and the configured confirmation threshold has been reached. The API does not independently query TRON or BNB Smart Chain. Do not enable automatic credit until a trusted chain indexer/provider performs these checks server-side and is covered by replay, reorg, and duplicate-event tests.

## Before launch
1. Confirm both receiving addresses and network labels in BingX.
2. Confirm the project's USDT cash-wallet accounting and applicable fees/minimums.
3. Provision the owner's admin account through a secure, verified process; no active admin is currently present.
4. Integrate the blockchain verification provider.
5. Build the player deposit UI and the private admin review UI.
6. Test in staging: valid/invalid TXIDs, wrong chain, wrong token contract, wrong recipient, amount mismatch, insufficient confirmations, duplicate TXID, concurrent review, reorg, and retry after timeout.
7. Run Supabase security/performance advisors and independent review before enabling intake.

## Deployment
No migration has been applied and no Edge Function has been deployed.
