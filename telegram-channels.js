(() => {
  "use strict";
  const mountTelegramChannels = () => {
    const community = document.getElementById("communityView");
    if (!community || community.querySelector("#telegramChannelsPanel")) return;
    const panel = document.createElement("section");
    panel.id = "telegramChannelsPanel";
    panel.className = "telegram-channels-panel";
    panel.setAttribute("aria-labelledby", "telegramChannelsTitle");
    panel.innerHTML = `
      <div class="telegram-channels-heading">
        <div>
          <p class="eyebrow">CANALES OFICIALES · ÍMPETU US</p>
          <h3 id="telegramChannelsTitle">Conecta con la comunidad</h3>
          <p>Accede a los espacios oficiales de información y jugadores.</p>
        </div>
        <span class="telegram-channels-mark" aria-hidden="true">✦</span>
      </div>
      <div class="telegram-channel-grid">
        <article class="telegram-channel-card">
          <span class="telegram-channel-icon" aria-hidden="true">✓</span>
          <div class="telegram-channel-copy">
            <small>INFORMACIÓN VERIFICADA</small>
            <h4>Pagos comprobados</h4>
            <p>Consulta las publicaciones de pagos confirmados por la administración.</p>
          </div>
          <a href="https://t.me/ImpetuPagos" target="_blank" rel="noopener noreferrer" aria-label="Abrir el canal Pagos comprobados en Telegram">ABRIR CANAL ↗</a>
        </article>
        <article class="telegram-channel-card">
          <span class="telegram-channel-icon" aria-hidden="true">◎</span>
          <div class="telegram-channel-copy">
            <small>JUGADORES ÍMPETU</small>
            <h4>Comunidad</h4>
            <p>Participa en las conversaciones y comparte ideas con otros jugadores.</p>
          </div>
          <a href="https://t.me/ImpetuComunidad" target="_blank" rel="noopener noreferrer" aria-label="Abrir la comunidad de ÍMPETU US en Telegram">UNIRME ↗</a>
        </article>
      </div>
      <p class="telegram-channels-note">Estos accesos abren Telegram. ÍMPETU US no publica mensajes ni realiza pagos automáticamente desde esta sección.</p>
    `;
    const socialGrid = community.querySelector(".social-grid");
    if (socialGrid) community.insertBefore(panel, socialGrid);
    else community.prepend(panel);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountTelegramChannels, { once: true });
  } else {
    mountTelegramChannels();
  }
})();
