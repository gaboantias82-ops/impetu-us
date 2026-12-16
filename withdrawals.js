(() => {
  const $ = (id) => document.getElementById(id);
  const grossInput = $("payoutGrossUS");
  if (!grossInput) return;
  let treasuryInfo = null;
  let activePayout = null;
  let availableUS = 0;
  let ready = false;
  let loadBusy = false;
  const money = (value) => Number(value || 0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:8});
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const setText = (id, value) => { const node=$(id); if(node) node.textContent=value || ""; };
  const api = async (action, payload={}) => {
    if (typeof window.IMPETU_TREASURY_API !== "function") throw new Error("La sesión aún no está lista. Abre ÍMPETU US desde Telegram.");
    return window.IMPETU_TREASURY_API(action,payload);
  };
  const updatePurchaseQuote = () => {
    const amount=Number($("purchaseAmountUSDT")?.value||0);
    const valid=Number.isFinite(amount)&&amount>=1&&amount<=10;
    setText("purchaseExpectedUS",valid?`Recibirás ${(amount*1000).toLocaleString("es-ES")} US en tu saldo interno después de verificar y aprobar el depósito.`:"Elige un importe entre 1 y 10 USDT.");
  };
  const renderPurchaseHistory = (rows=[]) => {
    const host=$("purchaseHistory");if(!host)return;
    host.replaceChildren();
    if(!rows.length){host.textContent="Todavía no tienes compras registradas.";return;}
    rows.forEach(p=>{const item=document.createElement("article");item.style.cssText="padding:10px 0;border-top:1px solid rgba(160,180,210,.2)";item.innerHTML=`<strong>${money(p.amount_usdt)} USDT · ${(Number(p.amount_usdt)*1000).toLocaleString("es-ES")} US solicitados</strong><div>${escapeHtml(p.network)} · ${escapeHtml(p.status||"pendiente")}</div><small>${new Date(p.created_at).toLocaleString("es-ES")}</small>`;host.append(item);});
  };
  const renderBreakdown = (gross, hint="Calculado según el importe introducido") => {
    const maintenance=gross*0.20, net=gross-maintenance, unlock=gross*0.10;
    setText("payoutGrossValue",money(gross)+" USDT");
    setText("payoutMaintenanceValue",money(maintenance)+" USDT");
    setText("payoutNetValue",money(net)+" USDT");
    setText("payoutUnlockValue",money(unlock)+" USDT");
    setText("payoutGrossHint",hint);
  };
  const calculation = () => {
    const raw = Number(grossInput.value || 0);
    if (!Number.isSafeInteger(raw) || raw < 10000 || raw % 1000 !== 0) {
      setText("payoutCalculation","Mínimo 10.000 US; usa múltiplos de 1.000 US. 1.000 US = 1 USDT.");
      if(raw>0){["payoutGrossValue","payoutMaintenanceValue","payoutNetValue","payoutUnlockValue"].forEach(id=>setText(id,"—"));setText("payoutGrossHint","Importe no válido");}
      return null;
    }
    const gross = raw / 1000;
    const maintenance = gross * 0.20;
    const net = gross - maintenance;
    const unlock = gross * 0.10;
    renderBreakdown(gross);
    setText("payoutCalculation",`Bruto: ${money(gross)} USDT · Mantenimiento 20%: ${money(maintenance)} USDT · Recibirás: ${money(net)} USDT · Desbloqueo adicional 10%: ${money(unlock)} USDT, pagado por separado.${raw>availableUS?" El saldo actual no cubre este importe.":""}`);
    return {raw,gross,maintenance,net,unlock};
  };
  const networkAddress = (network) => treasuryInfo?.networks?.[network]?.address || "";
  const showUnlock = (payout) => {
    if(!treasuryInfo?.intakeEnabled){setText("payoutFormMessage","La recepción está desactivada. No envíes el desbloqueo hasta que tesorería valide las redes.");return;}
    activePayout = payout;
    const address = networkAddress(payout.network);
    $("payoutUnlockPanel").hidden = false;
    setText("payoutUnlockInstructions",
      `Solicitud ${payout.id}. Envía exactamente ${money(payout.unlock_fee_usdt)} USDT por ${payout.network} a esta dirección oficial: ${address || "Dirección no disponible"} . No uses otra red ni envíes un importe distinto. Tu saldo bruto ya quedó reservado al crear la solicitud; la verificación del desbloqueo solo confirma el pago adicional y no descuenta saldo otra vez.`);
    $("payoutUnlockTx").value = "";
  };
  const statusLabel = (p) => {
    if (p.status==="under_review" && p.unlock_status==="pending") return "Esperando pago de desbloqueo";
    if (p.unlock_status==="verified" && p.status==="requested") return "Desbloqueo verificado · esperando revisión";
    if (p.status==="approved") return "Aprobado · pago manual pendiente";
    if (p.status==="paid") return "Pagado";
    if (p.status==="rejected") return "Rechazado";
    if (p.status==="processing") return "En proceso manual";
    return p.status;
  };
  const load = async () => {
    if (!ready || loadBusy) return;
    loadBusy = true;
    const historyRefreshButton=$("payoutHistoryRefresh");
    if(historyRefreshButton){historyRefreshButton.disabled=true;historyRefreshButton.textContent="ACTUALIZANDO…";}
    try {
      const [info,balance,history,deposits] = await Promise.all([
        api("deposit_info"),api("payout_balance"),api("payout_history"),api("deposit_history")
      ]);
      treasuryInfo=info.data;
      const purchaseButton=$("purchaseSubmitButton");
      if(purchaseButton)purchaseButton.disabled=!Boolean(treasuryInfo?.intakeEnabled);
      setText("purchaseDepositAddress",treasuryInfo?.networks?.BEP20?.address||"Dirección BEP20 no disponible. No envíes fondos.");
      renderPurchaseHistory(deposits.data||[]);
      updatePurchaseQuote();
      availableUS=Number(balance.data?.balanceUS || 0);
      const intakeEnabled=Boolean(treasuryInfo?.intakeEnabled);
      const createButton=$("payoutCreateButton");
      if(createButton){createButton.disabled=!intakeEnabled;createButton.textContent=intakeEnabled?"Crear solicitud de retiro":"Tesorería en comprobación";}
      setText("payoutTreasuryStatus","Saldo disponible: "+money(availableUS)+" US · Equivalente: "+money(availableUS/1000)+" USDT · "+(intakeEnabled?"Cálculo de conversión activo · pagos manuales":"Conversión calculable · recepción desactivada; no envíes fondos"));
      const host=$("payoutPlayerHistory");
      host.replaceChildren();
      if (!history.data?.length) host.textContent="Todavía no tienes solicitudes de retiro.";
      for (const p of (history.data||[])) {
        const item=document.createElement("article");
        item.style.cssText="padding:12px 0;border-top:1px solid rgba(160,180,210,.2)";
        const gross=p.gross_amount_us ? money(Number(p.gross_amount_us)/1000)+" USDT bruto" : "Importe bruto no disponible";
        item.innerHTML=`<strong>${money(p.amount)} USDT netos</strong><div>${escapeHtml(p.network)} · ${escapeHtml(statusLabel(p))}</div><small>${gross} · Mantenimiento: ${money(p.maintenance_fee_usdt)} USDT · Desbloqueo: ${money(p.unlock_fee_usdt)} USDT</small>${p.transaction_hash?`<div>TXID pago: <span class="mono">${escapeHtml(p.transaction_hash)}</span></div>`:""}`;
        if (p.status==="rejected" && p.unlock_status==="verified") {
          const refund=document.createElement("div");
          refund.textContent="Reembolso del desbloqueo: "+(p.unlock_refund_status==="refunded"?"registrado":"pendiente de reembolso manual");
          item.append(refund);
          if(p.unlock_refund_tx_hash){const tx=document.createElement("div");tx.textContent="TXID reembolso: "+p.unlock_refund_tx_hash;tx.className="mono";item.append(tx);}
        }
        if (p.status==="under_review" && p.unlock_status==="pending") {
          const button=document.createElement("button");
          button.type="button";button.className="secondary";button.textContent="Continuar verificación de desbloqueo";
          button.addEventListener("click",()=>showUnlock(p));
          item.append(button);
        }
        host.append(item);
      }
    } catch(error) { setText("payoutFormMessage",error.message); }
    finally { loadBusy = false; if(historyRefreshButton){historyRefreshButton.disabled=false;historyRefreshButton.textContent="ACTUALIZAR HISTORIAL";} }
  };
  $("payoutHistoryRefresh")?.addEventListener("click",()=>{if(!loadBusy){setText("payoutFormMessage","Actualizando historial de retiros…");load();}});
  $("purchaseAmountUSDT")?.addEventListener("input",updatePurchaseQuote);
  $("purchaseSubmitButton")?.addEventListener("click",async()=>{
    const amount=Number($("purchaseAmountUSDT").value);
    const txHash=$("purchaseTxHash").value.trim();
    if(!Number.isFinite(amount)||amount<1||amount>10){setText("purchaseMessage","El importe debe estar entre 1 y 10 USDT.");return;}
    if(!txHash){setText("purchaseMessage","Introduce el TXID de tu transferencia BEP20.");return;}
    if(!treasuryInfo?.intakeEnabled){setText("purchaseMessage","La recepción de depósitos está desactivada. No envíes fondos.");return;}
    if(!confirm("Confirma la compra de "+money(amount)+" USDT. Recibirás "+(amount*1000).toLocaleString("es-ES")+" US después de la verificación y aprobación manual de tesorería."))return;
    const button=$("purchaseSubmitButton");button.disabled=true;setText("purchaseMessage","Registrando tu compra para verificación…");
    try{
      const result=await api("deposit_submit",{network:"BEP20",amountUsdt:String(amount),txHash});
      setText("purchaseMessage","Solicitud registrada. El saldo US se acreditará únicamente después de la verificación y aprobación manual.");
      $("purchaseTxHash").value="";
      await load();
    }catch(error){setText("purchaseMessage",error.message||"No se pudo registrar la compra.");}
    finally{button.disabled=!Boolean(treasuryInfo?.intakeEnabled);}
  });
  renderBreakdown(10,"Ejemplo del retiro mínimo · no es saldo disponible");
  grossInput.addEventListener("input",calculation);
  $("payoutCreateButton")?.addEventListener("click",async()=>{
    const calc=calculation();
    if (!calc) return;
    const network=$("payoutNetwork").value;
    const destinationAddress=$("payoutDestination").value.trim();
    if (!destinationAddress) {setText("payoutFormMessage","Introduce la dirección de tu billetera.");return;}
    if (calc.raw>availableUS) {setText("payoutFormMessage","Tu saldo disponible no cubre el importe bruto.");return;}
    if (!confirm(`Confirma el retiro: bruto ${money(calc.gross)} USDT, mantenimiento ${money(calc.maintenance)} USDT, neto ${money(calc.net)} USDT y desbloqueo adicional ${money(calc.unlock)} USDT por separado.`)) return;
    const button=$("payoutCreateButton");button.disabled=true;setText("payoutFormMessage","Creando solicitud segura…");
    try {
      const result=await api("payout_submit",{grossAmountUs:String(calc.raw),network,destinationAddress,
        idempotencyKey:typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():"payout-"+Date.now()+"-"+Math.random().toString(16).slice(2)});
      showUnlock({id:result.data.payout_id,network,unlock_fee_usdt:result.data.unlock_fee_usdt});
      setText("payoutFormMessage","Solicitud creada. Para continuar, paga el desbloqueo indicado y luego registra su TXID.");
      await load();
    } catch(error) {setText("payoutFormMessage",error.message);}
    finally {button.disabled=false;}
  });
  $("payoutVerifyUnlockButton")?.addEventListener("click",async()=>{
    if (!activePayout) {setText("payoutUnlockMessage","Selecciona una solicitud pendiente.");return;}
    const txHash=$("payoutUnlockTx").value.trim();
    if (!txHash) {setText("payoutUnlockMessage","Introduce el TXID.");return;}
    if (!confirm("Se consultará la blockchain para verificar el importe, red y dirección receptora. No se aceptarán capturas como prueba.")) return;
    const button=$("payoutVerifyUnlockButton");button.disabled=true;setText("payoutUnlockMessage","Verificando directamente en blockchain…");
    try {
      const result=await api("payout_unlock_submit",{payoutId:activePayout.id,txHash});
      setText("payoutUnlockMessage",result.verified?"Desbloqueo verificado. Tu saldo ya estaba reservado desde la creación y la solicitud pasó a revisión administrativa.":"No se pudo verificar el TXID.");
      $("payoutUnlockPanel").hidden=true;activePayout=null;await load();
    } catch(error) {setText("payoutUnlockMessage",error.message);}
    finally {button.disabled=false;}
  });
  let accountReady = Boolean(window.IMPETU_ACCOUNT?.authenticated);
  let withdrawalsOpened = false;
  const init = () => {
    if (ready || !accountReady || !withdrawalsOpened) return;
    ready = true;
    load();
  };
  window.addEventListener("impetu:account-ready", () => { accountReady = true; init(); });
  window.addEventListener("impetu:withdrawals-open", () => { withdrawalsOpened = true; init(); });
  init();
})();