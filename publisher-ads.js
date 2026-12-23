(() => {
  "use strict";

  // AdSense permanece apagado hasta tener aprobación, publisher ID y unidades reales.
  // No se solicita publicidad dentro de Telegram ni en hosts no autorizados.
  const config = window.IMPETU_PUBLISHER_ADS || {};
  const isTelegram = Boolean(window.Telegram && window.Telegram.WebApp);
  const publisherId = typeof config.publisherId === "string" ? config.publisherId : "";
  const enabled = config.enabled === true
    && config.provider === "adsense"
    && !isTelegram
    && /^ca-pub-\d{16}$/.test(publisherId)
    && config.slots
    && typeof config.slots === "object";

  if (!enabled) return;

  const allowedHosts = Array.isArray(config.allowedHosts) ? config.allowedHosts : [];
  if (!allowedHosts.includes(window.location.hostname)) return;

  const placements = [...document.querySelectorAll("[data-impetu-ad-slot]")];
  const slotDefinitions = placements.map((element) => ({
    element,
    slotId: config.slots[element.dataset.impetuAdSlot]
  })).filter((item) => typeof item.slotId === "string" && /^\d{4,20}$/.test(item.slotId));

  if (!slotDefinitions.length) return;

  const loadAdSense = () => {
    if (window.__impetuAdSenseLoaded) return Promise.resolve();
    if (window.__impetuAdSenseLoading) return window.__impetuAdSenseLoading;

    window.__impetuAdSenseLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(publisherId);
      script.onload = () => {
        window.__impetuAdSenseLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error("No se pudo cargar el código oficial de AdSense."));
      document.head.appendChild(script);
    });

    return window.__impetuAdSenseLoading;
  };

  const renderPlacement = (element, slotId) => {
    if (element.dataset.impetuAdLoaded === "true") return;
    element.dataset.impetuAdLoaded = "true";

    const ad = document.createElement("ins");
    ad.className = "adsbygoogle";
    ad.style.display = "block";
    ad.dataset.adClient = publisherId;
    ad.dataset.adSlot = slotId;
    ad.dataset.adFormat = "auto";
    ad.dataset.fullWidthResponsive = "true";
    element.appendChild(ad);

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      element.dataset.impetuAdLoaded = "error";
      console.warn("ÍMPETU AdSense:", error && error.message ? error.message : "No se pudo inicializar el bloque.");
    }
  };

  const activate = (element, slotId) => {
    loadAdSense()
      .then(() => renderPlacement(element, slotId))
      .catch((error) => {
        console.warn("ÍMPETU AdSense:", error.message);
      });
  };

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const definition = slotDefinitions.find((item) => item.element === entry.target);
        if (definition) activate(definition.element, definition.slotId);
        observer.unobserve(entry.target);
      });
    }, {rootMargin: "300px 0px"});

    slotDefinitions.forEach(({element}) => observer.observe(element));
  } else {
    slotDefinitions.forEach(({element, slotId}) => activate(element, slotId));
  }
})();
