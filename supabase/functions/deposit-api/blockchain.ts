// Read-only on-chain verification for incoming USDT. This module never credits balances.
const TRON_USDT_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const BSC_USDT_CONTRACT = "0x55d398326f99059fF775485246999027B3197955";
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

type VerificationSuccess = { verified: true; network: "TRC20" | "BEP20"; txHash: string; tokenContract: string; recipient: string; amount: string; confirmations: number; blockNumber: string; verificationSource: string };
type VerificationResult = VerificationSuccess | { verified: false; reason: string };
type Input = {
  network: "TRC20" | "BEP20";
  txHash: string;
  recipient: string;
  amount: string;
  minConfirmations: number;
};
const fail = (reason: string): VerificationResult => ({ verified: false, reason });

function decodeAbiString(value: string): string {
  const hex = value.toLowerCase().replace(/^0x/, "");
  if (hex.length < 128) throw new Error("Metadatos BEP20 incompletos");
  const offset = Number(BigInt("0x" + hex.slice(0, 64)));
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error("Metadatos BEP20 no válidos");
  const lengthStart = offset * 2;
  const length = Number(BigInt("0x" + hex.slice(lengthStart, lengthStart + 64)));
  const dataStart = lengthStart + 64;
  if (!Number.isSafeInteger(length) || length < 0 || dataStart + length * 2 > hex.length) throw new Error("Metadatos BEP20 truncados");
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = parseInt(hex.slice(dataStart + i * 2, dataStart + i * 2 + 2), 16);
  return new TextDecoder().decode(bytes);
}
async function tronAddressHex(address: string): Promise<string> {
  const candidate = address.startsWith("0x") ? address.slice(2) : address;
  if (/^41[0-9a-f]{40}$/i.test(candidate)) return candidate.slice(2).toLowerCase();
  if (/^[0-9a-f]{40}$/i.test(candidate)) return candidate.toLowerCase();
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let number = 0n;
  for (const char of address) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Dirección TRON no válida");
    number = number * 58n + BigInt(digit);
  }
  let hex = number.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  hex = hex.padStart(50, "0");
  const bytes = new Uint8Array(hex.match(/.{2}/g)!.map((part) => parseInt(part, 16)));
  if (bytes.length !== 25) throw new Error("Longitud de dirección TRON no válida");
  const payload = bytes.slice(0, 21);
  const first = new Uint8Array(await crypto.subtle.digest("SHA-256", payload));
  const second = new Uint8Array(await crypto.subtle.digest("SHA-256", first));
  for (let i = 0; i < 4; i++) if (second[i] !== bytes[21 + i]) throw new Error("Checksum de dirección TRON no válido");
  if (payload[0] !== 0x41) throw new Error("Prefijo de red TRON no válido");
  return Array.from(payload.slice(1)).map((part) => part.toString(16).padStart(2, "0")).join("");
}
async function tronAddressMatches(a: unknown, b: string): Promise<boolean> {
  if (typeof a !== "string") return false;
  if (a === b) return true;
  try { return await tronAddressHex(a) === await tronAddressHex(b); }
  catch { return false; }
}
function topicAddress(value: unknown) {
  const h = typeof value === "string" ? value.toLowerCase().replace(/^0x/, "") : "";
  return h.length === 64 ? "0x" + h.slice(24) : "";
}
function parseUnits(raw: string, decimals: number): string {
  const n = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const whole = n / base;
  const fraction = (n % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
function toScaled(value: string): bigint {
  if (!/^\d+(\.\d{1,8})?$/.test(value)) throw new Error("Importe no válido");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100000000n + BigInt((fraction + "00000000").slice(0, 8));
}
function amountMatches(a: string, b: string) {
  return toScaled(a) === toScaled(b);
}
async function bscRpc(url: string, method: string, params: unknown[]) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) throw new Error(`BSC RPC HTTP ${response.status}`);
  const body = await response.json();
  if (body.error || body.result === undefined) throw new Error("Respuesta RPC BSC no válida");
  return body.result;
}
async function verifyBsc(input: Input) {
  const rpcUrl = Deno.env.get("BSC_RPC_URL");
  if (!rpcUrl) return fail("BSC_RPC_URL no está configurada");
  const contract = BSC_USDT_CONTRACT.toLowerCase();
  const txHash = input.txHash.startsWith("0x") ? input.txHash : `0x${input.txHash}`;
  if (!/^0x[a-f0-9]{40}$/i.test(input.recipient) || !/^0x[a-f0-9]{64}$/i.test(txHash)) {
    return fail("Dirección o TXID BEP20 no válido");
  }
  const chainId = await bscRpc(rpcUrl, "eth_chainId", []);
  if (BigInt(chainId) !== 56n) return fail("El RPC no corresponde a BNB Smart Chain mainnet");
  const [symbolHex, decimalsHex] = await Promise.all([
    bscRpc(rpcUrl, "eth_call", [{ to: contract, data: "0x95d89b41" }, "latest"]),
    bscRpc(rpcUrl, "eth_call", [{ to: contract, data: "0x313ce567" }, "latest"]),
  ]);
  if (decodeAbiString(String(symbolHex)).toUpperCase() !== "USDT" || BigInt(decimalsHex) !== 18n) {
    return fail("El contrato BEP20 no coincide con USDT de 18 decimales");
  }
  const [tx, receipt] = await Promise.all([
    bscRpc(rpcUrl, "eth_getTransactionByHash", [txHash]),
    bscRpc(rpcUrl, "eth_getTransactionReceipt", [txHash]),
  ]);
  if (!tx || !receipt) return fail("Transacción BEP20 no encontrada o sin recibo");
  if (String(tx.hash || "").toLowerCase() !== txHash ||
    String(receipt.transactionHash || "").toLowerCase() !== txHash) {
    return fail("El RPC devolvió un TXID distinto al solicitado");
  }
  if (receipt.status !== "0x1") return fail("La transacción BEP20 falló");
  const block = BigInt(receipt.blockNumber);
  const [canonicalBlock, finalizedBlock] = await Promise.all([
    bscRpc(rpcUrl, "eth_getBlockByNumber", [receipt.blockNumber, false]),
    bscRpc(rpcUrl, "eth_getBlockByNumber", ["finalized", false]),
  ]);
  if (!canonicalBlock || String(canonicalBlock.hash).toLowerCase() !== String(receipt.blockHash).toLowerCase()) {
    return fail("El recibo BSC no coincide con el bloque canónico (posible reorganización)");
  }
  if (!finalizedBlock?.number) return fail("El RPC BSC no proporcionó altura finalizada");
  const finalizedHeight = BigInt(finalizedBlock.number);
  if (finalizedHeight < block) return fail("La transacción BSC aún no está finalizada");
  const confirmations = Number(finalizedHeight - block + 1n);
  if (confirmations < input.minConfirmations) return fail("Confirmaciones BEP20 insuficientes");
  const recipient = input.recipient.toLowerCase();
  const transferLogs = (receipt.logs || []).filter((log: any) =>
    String(log.address).toLowerCase() === contract &&
    log.removed !== true &&
    String(log.topics?.[0]).toLowerCase() === TRANSFER_TOPIC &&
    topicAddress(log.topics?.[2]).toLowerCase() === recipient
  );
  for (const log of transferLogs) {
    const amount = parseUnits(BigInt(log.data).toString(), 18);
    if (amountMatches(amount, input.amount)) {
      return {
        verified: true as const, network: "BEP20" as const, txHash: input.txHash,
        tokenContract: contract, recipient, amount, confirmations,
        blockNumber: block.toString(), verificationSource: "bsc_json_rpc_receipt",
      };
    }
  }
  return fail("No hay evento Transfer del contrato USDT esperado con destinatario e importe exactos");
}
async function verifyTron(input: Input) {
  const base = Deno.env.get("TRONGRID_BASE_URL") || "https://api.trongrid.io";
  const apiKey = Deno.env.get("TRONGRID_API_KEY");
  if (!apiKey) return fail("TRONGRID_API_KEY no está configurada");
  if (!/^[a-f0-9]{64}$/i.test(input.txHash)) return fail("TXID TRC20 no válido");
  const contract = TRON_USDT_CONTRACT;
  const headers = { "TRON-PRO-API-KEY": apiKey, "content-type": "application/json" };
  const [txResponse, infoResponse, headResponse] = await Promise.all([
    fetch(`${base}/wallet/gettransactionbyid`, { method: "POST", headers, body: JSON.stringify({ value: input.txHash }) }),
    fetch(`${base}/walletsolidity/gettransactioninfobyid`, { method: "POST", headers, body: JSON.stringify({ value: input.txHash }) }),
    fetch(`${base}/walletsolidity/getnowblock`, { method: "POST", headers, body: "{}" }),
  ]);
  if (!txResponse.ok || !infoResponse.ok || !headResponse.ok) return fail("No se pudo consultar TRONGrid");
  const [tx, info, head] = await Promise.all([txResponse.json(), infoResponse.json(), headResponse.json()]);
  if (!tx?.txID || String(tx.txID).toLowerCase() !== input.txHash.toLowerCase() || !info?.id || String(info.id).toLowerCase() !== input.txHash.toLowerCase()) {
    return fail("Transacción TRON no encontrada o aún no solidificada");
  }
  if (info.receipt?.result !== "SUCCESS") return fail("La transacción TRON no terminó correctamente");
  const block = Number(info.blockNumber);
  const latest = Number(head.block_header?.raw_data?.number);
  const confirmations = latest - block + 1;
  if (!Number.isSafeInteger(confirmations) || confirmations < input.minConfirmations) {
    return fail("Confirmaciones TRC20 insuficientes");
  }
  const eventsUrl = `${base}/v1/transactions/${encodeURIComponent(input.txHash)}/events?only_confirmed=true`;
  const eventsResponse = await fetch(eventsUrl, { headers });
  if (!eventsResponse.ok) return fail("No se pudieron consultar los eventos de la transacción en TRONGrid");
  const events = await eventsResponse.json();
  let record: any = null;
  for (const item of (events.data || [])) {
    if (String(item.transaction_id).toLowerCase() !== input.txHash.toLowerCase() ||
      String(item.event_name) !== "Transfer") continue;
    if (await tronAddressMatches(item.contract_address || item.caller_contract_address, contract) &&
      await tronAddressMatches(item.result?.to, input.recipient)) {
      record = item;
      break;
    }
  }
  if (!record) return fail("No existe evento Transfer del contrato USDT esperado hacia la dirección receptora");
  const amount = parseUnits(String(record.result?.value), 6);
  if (!amountMatches(amount, input.amount)) return fail("El importe recibido no coincide con la solicitud");
  return {
    verified: true as const, network: "TRC20" as const, txHash: input.txHash,
    tokenContract: contract, recipient: input.recipient, amount, confirmations,
    blockNumber: String(block), verificationSource: "trongrid_solidified_trc20",
  };
}
export async function verifyIncomingUsdt(input: Input): Promise<VerificationResult> {
  try {
    if (!input || !["TRC20", "BEP20"].includes(input.network)) return fail("Red no válida");
    if (!Number.isInteger(input.minConfirmations) || input.minConfirmations < 1) return fail("Confirmaciones mínimas no válidas");
    return input.network === "TRC20" ? await verifyTron(input) : await verifyBsc(input);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Error consultando blockchain");
  }
}
