// Read-only verification of incoming USDT on BNB Smart Chain (BEP20).
// This module never credits balances or sends funds.
const BSC_USDT_CONTRACT = "0x55d398326f99059fF775485246999027B3197955";
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
type VerificationSuccess = { verified: true; network: "BEP20"; txHash: string; tokenContract: string; recipient: string; amount: string; confirmations: number; blockNumber: string; verificationSource: string };
type VerificationResult = VerificationSuccess | { verified: false; reason: string };
type Input = { network: "BEP20"; txHash: string; recipient: string; amount: string; minConfirmations: number; sender?: string };
const fail = (reason: string): VerificationResult => ({ verified: false, reason });
function decodeAbiString(value: string): string {
 const hex=value.toLowerCase().replace(/^0x/,"");
 if(hex.length<128||!/^[0-9a-f]+$/.test(hex))throw new Error("Metadatos BEP20 incompletos");
 const offset=Number(BigInt("0x"+hex.slice(0,64)));
 if(!Number.isSafeInteger(offset)||offset<0)throw new Error("Metadatos BEP20 no válidos");
 const start=offset*2,length=Number(BigInt("0x"+hex.slice(start,start+64))),dataStart=start+64;
 if(!Number.isSafeInteger(length)||length<0||dataStart+length*2>hex.length)throw new Error("Metadatos BEP20 truncados");
 const bytes=new Uint8Array(length);
 for(let i=0;i<length;i++)bytes[i]=Number.parseInt(hex.slice(dataStart+i*2,dataStart+i*2+2),16);
 return new TextDecoder().decode(bytes);
}
function topicAddress(value:unknown):string{const h=typeof value==="string"?value.toLowerCase().replace(/^0x/,""):"";return h.length===64?"0x"+h.slice(24):"";}
function parseUnits(raw:string,decimals:number):string{const n=BigInt(raw),base=10n**BigInt(decimals),whole=n/base,fraction=(n%base).toString().padStart(decimals,"0").replace(/0+$/,"");return fraction?`${whole}.${fraction}`:whole.toString();}
function toScaled(value:string):bigint{if(!/^\d+(\.\d{1,8})?$/.test(value))throw new Error("Importe no válido");const [whole,fraction=""]=value.split(".");return BigInt(whole)*100000000n+BigInt((fraction+"00000000").slice(0,8));}
function amountMatches(a:string,b:string){return toScaled(a)===toScaled(b);}
async function bscRpc(url:string,method:string,params:unknown[]){
 let response:Response;
 try{response=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(12000)});}
 catch(error){if(error instanceof DOMException&&error.name==="TimeoutError")throw new Error("Tiempo de espera agotado al consultar BNB Smart Chain");throw new Error("No se pudo conectar con el RPC de BNB Smart Chain");}
 if(!response.ok)throw new Error(`BSC RPC HTTP ${response.status}`);
 const body=await response.json();if(body.error||body.result===undefined||body.result===null)throw new Error("Respuesta RPC BSC no válida");return body.result;
}
async function verifyBsc(input:Input):Promise<VerificationResult>{
 const rpcUrl=Deno.env.get("BSC_RPC_URL");if(!rpcUrl)return fail("BSC_RPC_URL no está configurada");
 const contract=BSC_USDT_CONTRACT.toLowerCase(),txHash=input.txHash.startsWith("0x")?input.txHash:`0x${input.txHash}`;
 if(!/^0x[a-f0-9]{40}$/i.test(input.recipient)||!/^0x[a-f0-9]{64}$/i.test(txHash))return fail("Dirección o TXID BEP20 no válido");
 const chainId=await bscRpc(rpcUrl,"eth_chainId",[]);if(BigInt(String(chainId))!==56n)return fail("El RPC no corresponde a BNB Smart Chain mainnet");
 const [symbolHex,decimalsHex]=await Promise.all([bscRpc(rpcUrl,"eth_call",[{to:contract,data:"0x95d89b41"},"latest"]),bscRpc(rpcUrl,"eth_call",[{to:contract,data:"0x313ce567"},"latest"])]);
 if(decodeAbiString(String(symbolHex)).toUpperCase()!=="USDT"||BigInt(String(decimalsHex))!==18n)return fail("El contrato BEP20 no coincide con USDT de 18 decimales");
 const [tx,receipt]=await Promise.all([bscRpc(rpcUrl,"eth_getTransactionByHash",[txHash]),bscRpc(rpcUrl,"eth_getTransactionReceipt",[txHash])]);
 if(!tx||!receipt)return fail("Transacción BEP20 no encontrada o sin recibo");
 if(String(tx.hash||"").toLowerCase()!==txHash||String(receipt.transactionHash||"").toLowerCase()!==txHash)return fail("El RPC devolvió un TXID distinto al solicitado");
 if(receipt.status!=="0x1")return fail("La transacción BEP20 falló");
 if(!receipt.blockNumber||!receipt.blockHash)return fail("El recibo BEP20 no contiene bloque válido");
 const block=BigInt(receipt.blockNumber);
 const [canonicalBlock,finalizedBlock]=await Promise.all([bscRpc(rpcUrl,"eth_getBlockByNumber",[receipt.blockNumber,false]),bscRpc(rpcUrl,"eth_getBlockByNumber",["finalized",false])]);
 if(!canonicalBlock||String(canonicalBlock.hash).toLowerCase()!==String(receipt.blockHash).toLowerCase())return fail("El recibo BSC no coincide con el bloque canónico (posible reorganización)");
 if(!finalizedBlock?.number)return fail("El RPC BSC no proporcionó altura finalizada");
 const finalizedHeight=BigInt(finalizedBlock.number);if(finalizedHeight<block)return fail("La transacción BSC aún no está finalizada");
 const confirmations=Number(finalizedHeight-block+1n);if(!Number.isSafeInteger(confirmations)||confirmations<input.minConfirmations)return fail("Confirmaciones BEP20 insuficientes");
 const recipient=input.recipient.toLowerCase();
 const sender=input.sender?.toLowerCase();
 if(sender&&!/^0x[a-f0-9]{40}$/.test(sender))return fail("Dirección emisora BEP20 no válida");
 const logs=(receipt.logs||[]).filter((log:any)=>String(log.address).toLowerCase()===contract&&log.removed!==true&&String(log.topics?.[0]).toLowerCase()===TRANSFER_TOPIC&&(!sender||topicAddress(log.topics?.[1]).toLowerCase()===sender)&&topicAddress(log.topics?.[2]).toLowerCase()===recipient);
 for(const log of logs){const amount=parseUnits(BigInt(log.data).toString(),18);if(amountMatches(amount,input.amount))return{verified:true,network:"BEP20",txHash:input.txHash,tokenContract:contract,recipient,amount,confirmations,blockNumber:block.toString(),verificationSource:"bsc_json_rpc_receipt"};}
 return fail("No hay evento Transfer del contrato USDT esperado con destinatario e importe exactos");
}
export async function verifyIncomingUsdt(input:Input):Promise<VerificationResult>{
 try{if(!input||input.network!=="BEP20")return fail("ÍMPETU US solo acepta BEP20");if(!Number.isInteger(input.minConfirmations)||input.minConfirmations<1)return fail("Confirmaciones mínimas no válidas");return await verifyBsc(input);}
 catch(error){return fail(error instanceof Error?error.message:"Error consultando blockchain");}
}
