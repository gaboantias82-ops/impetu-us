// ÍMPETU US — configuración pública del navegador.
// Las claves publishable/anon son públicas. Nunca incluir service_role ni tokens de bots.
// El dominio oficial usa producción; las vistas previas aisladas usan staging.
(() => {
  const productionHosts = new Set([
    "impetu-us-game.vercel.app",
    "impetu-us-game-jesustime.vercel.app",
    "impetu-us-game-git-main-jesustime.vercel.app"
  ]);
  const production = productionHosts.has(window.location.hostname);
  const config = production
    ? {
        environment: "production",
        url: "https://tlcofwctbjyvjfxramun.supabase.co",
        anonKey: "sb_publishable_9OhVT42bSaCiXIQaNGnrrA_NiVJ2jZ9"
      }
    : {
        environment: "staging",
        url: "https://sfnpgxbqhqjhoukwzdjb.supabase.co",
        anonKey: "sb_publishable_B4hXr_2sczEWuuB1R_JSjw_Azn9sk6y"
      };
  window.IMPETU_SUPABASE_CONFIG = {
    ...config,
    functionUrl: config.url + "/functions/v1/telegram-register",
    gameApiUrl: config.url + "/functions/v1/game-api"
  };
})();
