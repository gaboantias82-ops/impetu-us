import { verifyIncomingUsdt } from "./blockchain.ts";

const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const word = (n: number) => n.toString(16).padStart(64, "0");
const asJson = (body: unknown) => new Response(JSON.stringify(body), {
  status: 200, headers: { "content-type": "application/json" },
});

Deno.test("verifies mocked TRC20 and BEP20 deposits without real funds", async () => {
  const oldFetch = globalThis.fetch;
  const oldTronKey = Deno.env.get("TRONGRID_API_KEY");
  const oldBscUrl = Deno.env.get("BSC_RPC_URL");
  const txTron = "a".repeat(64);
  const txBsc = "b".repeat(64);
  const recipientTron = "TZGJUEXHZigQFrsagcELoaTr9U5bkCkxtr";
  const recipientBsc = "0xe3ec3689fb8056fae53894efee1611db63c0548e";
  const contractTron = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
  const contractBsc = "0x55d398326f99059fF775485246999027B3197955";
  const symbol = "0x" + word(32) + word(4) + "55534454" + "0".repeat(56);
  const recipientTopic = "0x" + recipientBsc.slice(2).toLowerCase().padStart(64, "0");

  Deno.env.set("TRONGRID_API_KEY", "unit-test-key");
  Deno.env.set("BSC_RPC_URL", "https://mock-bsc.invalid");
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("mock-bsc.invalid")) {
      const request = JSON.parse(String(init?.body || "{}"));
      let result: unknown = null;
      switch (request.method) {
        case "eth_chainId": result = "0x38"; break;
        case "eth_call": result = request.params[0].data === "0x95d89b41" ? symbol : "0x12"; break;
        case "eth_getTransactionByHash": result = { hash: "0x" + txBsc }; break;
        case "eth_getTransactionReceipt":
          result = { transactionHash: "0x" + txBsc, status: "0x1", blockNumber: "0x64", blockHash: "0xabc",
            logs: [{ address: contractBsc, removed: false, topics: [transferTopic, "0x" + "0".repeat(64), recipientTopic], data: "0xde0b6b3a7640000" }] };
          break;
        case "eth_blockNumber": result = "0x78"; break;
        case "eth_getBlockByNumber": result = request.params[0] === "finalized" ? { number: "0x78" } : { hash: "0xabc" }; break;
        default: throw new Error("Unexpected BSC RPC method: " + request.method);
      }
      return asJson({ jsonrpc: "2.0", id: 1, result });
    }
    if (url.includes("/wallet/gettransactionbyid")) return asJson({ txID: txTron });
    if (url.includes("/walletsolidity/gettransactioninfobyid")) {
      return asJson({ id: txTron, blockNumber: 100, receipt: { result: "SUCCESS" } });
    }
    if (url.includes("/walletsolidity/getnowblock")) {
      return asJson({ block_header: { raw_data: { number: 130 } } });
    }
    if (url.includes("/v1/transactions/")) {
      return asJson({ data: [{ transaction_id: txTron, contract_address: contractTron,
        event_name: "Transfer", result: { to: recipientTron, value: "1000000" } }] });
    }
    throw new Error("Unexpected mocked URL: " + url);
  }) as typeof fetch;

  try {
    const tron = await verifyIncomingUsdt({
      network: "TRC20", txHash: txTron, recipient: recipientTron, amount: "1", minConfirmations: 20,
    });
    if (!tron.verified || tron.amount !== "1" || tron.confirmations !== 31) {
      throw new Error("TRC20 fixture verification failed: " + JSON.stringify(tron));
    }
    const bsc = await verifyIncomingUsdt({
      network: "BEP20", txHash: txBsc, recipient: recipientBsc, amount: "1", minConfirmations: 15,
    });
    if (!bsc.verified || bsc.amount !== "1" || bsc.confirmations !== 21) {
      throw new Error("BEP20 fixture verification failed: " + JSON.stringify(bsc));
    }
  } finally {
    globalThis.fetch = oldFetch;
    if (oldTronKey === undefined) Deno.env.delete("TRONGRID_API_KEY"); else Deno.env.set("TRONGRID_API_KEY", oldTronKey);
    if (oldBscUrl === undefined) Deno.env.delete("BSC_RPC_URL"); else Deno.env.set("BSC_RPC_URL", oldBscUrl);
  }
});


Deno.test("rejects BSC RPC responses with a different transaction hash", async () => {
  const oldFetch = globalThis.fetch;
  const oldBscUrl = Deno.env.get("BSC_RPC_URL");
  const requestedHash = "b".repeat(64);
  const returnedHash = "c".repeat(64);
  const contract = "0x55d398326f99059fF775485246999027B3197955";
  const recipient = "0xe3ec3689fb8056fae53894efee1611db63c0548e";
  const symbol = "0x" + word(32) + word(4) + "55534454" + "0".repeat(56);
  Deno.env.set("BSC_RPC_URL", "https://mock-hash-mismatch.invalid");
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body || "{}"));
    let result: unknown;
    switch (request.method) {
      case "eth_chainId": result = "0x38"; break;
      case "eth_call": result = request.params[0].data === "0x95d89b41" ? symbol : "0x12"; break;
      case "eth_getTransactionByHash": result = { hash: "0x" + returnedHash }; break;
      case "eth_getTransactionReceipt": result = { transactionHash: "0x" + requestedHash }; break;
      default: throw new Error("Unexpected RPC method: " + request.method);
    }
    return asJson({ jsonrpc: "2.0", id: 1, result });
  }) as typeof fetch;
  try {
    const result = await verifyIncomingUsdt({
      network: "BEP20", txHash: requestedHash, recipient, amount: "1", minConfirmations: 15,
    });
    if (result.verified || !result.reason.includes("TXID distinto")) {
      throw new Error("Expected mismatched RPC transaction hash to be rejected: " + JSON.stringify(result));
    }
  } finally {
    globalThis.fetch = oldFetch;
    if (oldBscUrl === undefined) Deno.env.delete("BSC_RPC_URL"); else Deno.env.set("BSC_RPC_URL", oldBscUrl);
  }
});
