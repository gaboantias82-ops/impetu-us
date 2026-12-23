(() => {
  "use strict";

  // No se hacen solicitudes publicitarias hasta que exista una configuración real y aprobada.
  // AdSense se vincula como demanda desde Google Ad Manager; no se instala una segunda etiqueta AdSense.
  const config = window.IMPETU_PUBLISHER_ADS || {};
  const telegram = window.Telegram && window.Telegram.WebApp;
  const isTelegram = Boolean(telegram);
  const enabled = config.enabled === true && config.provider === "gpt"
    && !isTelegram && typeof config.networkCode === "string"
    && /^\d+$/.test(config.networkCode)
    && config.slots && typeof config.slots === "object";

  if (!enabled) return;

  const allowedHosts = Array.isArray(config.allowedHosts) ? config.allowedHosts : [];
  if (!allowedHosts.includes(window.location.hostname)) return;

  const placements = [...document.querySelectorAll("[data-impetu-ad-slot]")];
  const slotDefinitions = placements.map((element) => ({
    element,
    key: element.dataset.impetuAdSlot,
    path: config.slots[element.dataset.impetuAdSlot]
  })).filter((item) => typeof item.path === "string" && item.path.startsWith("/" + config.networkCode + "/") && /^\/[A-Za-z0-9_/-]+$/.test(item.path));

  if (!slotDefinitions.length) return;

  const loadGPT = () => {
    if (window.googletag && window.googletag.apiReady) return Promise.resolve();
    if (window.__impetuGptLoading) return window.__impetuGptLoading;
    window.__impetuGptLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("No se pudo cargar Google Publisher Tag."));
      document.head.appendChild(script);
    });
    return window.__impetuGptLoading;
  };

  loadGPT().then(() => {
    window.googletag = window.googletag || {cmd: []};
    window.googletag.cmd.push(() => {
      const gpt = window.googletag;
      gpt.pubads().enableLazyLoad({fetchMarginPercent: 100, renderMarginPercent: 50, mobileScaling: 1.5});
      gpt.pubads().collapseEmptyDivs();
      slotDefinitions.forEach(({element, path}) => {
        const slot = gpt.defineSlot(path, config.sizes || [[300, 250], [336, 280]], element);
        if (slot) slot.addService(gpt.pubads());
      });
      gpt.enableServices();
      placements.forEach((element) => {
        if (slotDefinitions.some((slot) => slot.element === element)) {
          element.hidden = false;
          gpt.display(element);
        }
      });
    });
  }).catch((error) => {
    console.warn("ÍMPETU publisher ads:", error.message);
  });
})();
