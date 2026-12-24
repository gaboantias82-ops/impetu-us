import { animate, stagger } from "https://cdn.jsdelivr.net/npm/animejs@4.0.2/lib/anime.esm.min.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!reduceMotion) {
  animate("[data-reveal]", {
    opacity: [0, 1],
    translateY: [24, 0],
    delay: stagger(115, { start: 120 }),
    duration: 900,
    ease: "out(3)"
  });

  const art = document.querySelector(".hero-art");
  if (art && window.matchMedia("(pointer:fine)").matches) {
    let active = false;
    art.addEventListener("pointermove", (event) => {
      const rect = art.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      if (active) return;
      active = true;
      animate(art, {
        rotateY: x * 7,
        rotateX: y * -5,
        duration: 420,
        ease: "out(3)",
        onComplete: () => { active = false; }
      });
    });
    art.addEventListener("pointerleave", () => {
      animate(art, { rotateY: 0, rotateX: 0, duration: 650, ease: "out(3)" });
    });
  }

  const spotlight = document.querySelector(".web-spotlight");
  const orbit = document.querySelector(".spotlight-orbit");
  if (spotlight && orbit) {
    animate(orbit, {
      rotate: 360,
      duration: 26000,
      ease: "linear",
      loop: true
    });
  }
}
