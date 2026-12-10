# ÍMPETU US — USDT deposits (prelaunch)

This folder contains the prelaunch implementation for the deposit intake foundation.

## Included
- Treasury config seed for USDT TRC20 and BEP20 receiving addresses.
- Database migration adds treasury controls and deposit verification metadata.
- `deposit-api` Edge Function exposes:
  - `deposit_info`: returns receiving addresses and operational flags.
  - `deposit_submit`: records a player's TXID and amount when intake is explicitly enabled.
  - `deposit_review`: owner/admin/finance-only review that requires explicit TXID, chain, recipient, and confirmation checks before crediting.
- Credit posting uses a database transaction, wallet row lock, unique TXID and append-only ledger entry.

## Deliberately disabled
The migration seeds `deposit_intake_enabled=false` and `auto_credit_enabled=false`. No funds are accepted by the app until the owner enables intake after validating the addresses in the exchange account and testing the chain verifier.

## Verification boundary
The current implementation prepares a secure manual-review workflow. It does not claim to independently query TRON or BNB Smart Chain. A production blockchain indexer/provider and chain-specific contract/token validation must be connected before automatic credit can be enabled. Admin review must verify the TXID, exact network, USDT token contract, receiving address, amount, and minimum confirmations using a trusted explorer/provider.

## Conversion
The existing product screen specifies 1,000 internal US units per 1 USDT. The review RPC applies that ratio and writes a single `usdt_deposit` ledger entry. Reconfirm this conversion and any legal/operational terms before launch.

## Deployment
Not deployed. The migration and function are source artifacts only on the feature branch. Do not apply migrations or deploy the function until reviewed and tested in a staging environment.
