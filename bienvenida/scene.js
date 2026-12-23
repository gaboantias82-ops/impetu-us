import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { animate } from "https://cdn.jsdelivr.net/npm/animejs/+esm";

const mount = document.getElementById("character-stage");
if (mount) {
  let renderer;
  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 1.28, 6.35);
    camera.lookAt(0, -0.02, 0);

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute("aria-label", "Dos avatares tridimensionales de ÍMPETU US");
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xded4ff, 0x21152d, 2.0));
    const key = new THREE.DirectionalLight(0xffe6b4, 3.2);
    key.position.set(4, 7, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb59aff, 1.45);
    fill.position.set(-5, 2, 4);
    scene.add(fill);
    const rim = new THREE.PointLight(0x9866ff, 24, 16);
    rim.position.set(-3, 2, -2);
    scene.add(rim);
    const warmRim = new THREE.PointLight(0xffd58b, 15, 13);
    warmRim.position.set(4, 1, -1);
    scene.add(warmRim);

    const mat = (color, metalness = 0, roughness = .55) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe7c77c, metalness: .78, roughness: .22, emissive: 0x4a2d08, emissiveIntensity: .16 });
    const goldDark = mat(0x8c672f, .62, .34);
    const violet = new THREE.MeshStandardMaterial({ color: 0x7852c9, metalness: .5, roughness: .26, emissive: 0x28104f, emissiveIntensity: .22 });
    const violetLight = new THREE.MeshStandardMaterial({ color: 0xb69aff, metalness: .45, roughness: .22, emissive: 0x39206b, emissiveIntensity: .2 });
    const charcoal = mat(0x282238, .25, .48);
    const charcoalLight = mat(0x49405d, .3, .42);
    const skin = mat(0xc98f70, 0, .76);
    const skinLight = mat(0xe0ad8b, 0, .7);
    const hair = mat(0x201a2b, .12, .42);
    const eyeWhite = mat(0xf5eee6, 0, .3);
    const eyeDark = mat(0x211a2b, .08, .28);

    function cube(parent, material, size, position, bevel = false) {
      const radius = Math.min(...size) * 0.12;
      const geometry = new THREE.RoundedBoxGeometry(...size, 3, radius);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function makeAvatar(primary, secondary, x, scale, style) {
      const root = new THREE.Group();
      root.position.set(x, -.12, 0);
      root.scale.setScalar(scale);
      scene.add(root);

      const body = new THREE.Group();
      body.position.y = -.18;
      root.add(body);

      // Neck, tailored jacket and layered chest armor.
      cube(body, skin, [.23, .22, .22], [0, .72, 0]);
      cube(body, primary, [.82, .91, .43], [0, .13, 0]);
      cube(body, secondary, [.88, .15, .47], [0, .52, .015]);
      cube(body, charcoal, [.86, .12, .46], [0, -.32, .015]);
      cube(body, secondary, [.17, .57, .035], [0, .08, .235]);
      cube(body, charcoalLight, [.27, .22, .035], [0, .27, .25]);
      cube(body, gold, [.12, .12, .045], [0, .27, .28]);
      // Shoulder guards and jacket seams.
      cube(body, secondary, [.25, .25, .48], [-.48, .48, 0]);
      cube(body, secondary, [.25, .25, .48], [.48, .48, 0]);
      cube(body, goldDark, [.055, .53, .035], [-.29, .12, .238]);
      cube(body, goldDark, [.055, .53, .035], [.29, .12, .238]);

      // Head with hairline, ears, eyes, brows and mouth.
      const head = new THREE.Group();
      head.position.set(0, .91, .015);
      body.add(head);
      cube(head, skinLight, [.59, .63, .53], [0, 0, 0]);
      cube(head, skin, [.12, .2, .12], [-.34, -.04, 0]);
      cube(head, skin, [.12, .2, .12], [.34, -.04, 0]);
      cube(head, hair, [.64, .18, .57], [0, .27, -.005]);
      cube(head, hair, [.16, .22, .56], [-.23, .16, .005]);
      cube(head, hair, [.16, .22, .56], [.23, .16, .005]);
      cube(head, eyeWhite, [.13, .105, .035], [-.145, .025, .273]);
      cube(head, eyeWhite, [.13, .105, .035], [.145, .025, .273]);
      cube(head, eyeDark, [.055, .085, .025], [-.13, .018, .298]);
      cube(head, eyeDark, [.055, .085, .025], [.16, .018, .298]);
      cube(head, hair, [.17, .045, .045], [-.145, .115, .28]);
      cube(head, hair, [.17, .045, .045], [.145, .115, .28]);
      cube(head, skin, [.075, .09, .07], [0, -.075, .285]);
      cube(head, charcoal, [.16, .035, .025], [0, -.19, .277]);

      // Articulated arms, cuffs and hands.
      const armL = new THREE.Group();
      armL.position.set(-.51, .43, 0);
      body.add(armL);
      cube(armL, primary, [.25, .56, .3], [0, -.22, 0]);
      cube(armL, secondary, [.28, .13, .33], [0, -.49, .015]);
      cube(armL, skinLight, [.23, .22, .25], [0, -.66, .025]);
      const armR = new THREE.Group();
      armR.position.set(.51, .43, 0);
      body.add(armR);
      cube(armR, primary, [.25, .56, .3], [0, -.22, 0]);
      cube(armR, secondary, [.28, .13, .33], [0, -.49, .015]);
      cube(armR, skinLight, [.23, .22, .25], [0, -.66, .025]);

      // Separate legs, knee plates and substantial boots.
      const legL = new THREE.Group();
      legL.position.set(-.21, -.48, 0);
      root.add(legL);
      cube(legL, charcoal, [.31, .62, .36], [0, -.27, 0]);
      cube(legL, secondary, [.34, .17, .39], [0, -.43, .02]);
      cube(legL, goldDark, [.36, .18, .48], [0, -.62, .095]);
      cube(legL, charcoal, [.39, .18, .55], [0, -.76, .12]);
      const legR = new THREE.Group();
      legR.position.set(.21, -.48, 0);
      root.add(legR);
      cube(legR, charcoal, [.31, .62, .36], [0, -.27, 0]);
      cube(legR, secondary, [.34, .17, .39], [0, -.43, .02]);
      cube(legR, goldDark, [.36, .18, .48], [0, -.62, .095]);
      cube(legR, charcoal, [.39, .18, .55], [0, -.76, .12]);

      // High-contrast chest insignia, collar and metallic shoulder details.
      cube(body, gold, [.2, .075, .045], [0, .42, .255]);
      cube(body, charcoal, [.12, .12, .045], [0, -.08, .27]);
      cube(body, gold, [.055, .22, .05], [-.48, .47, .25]);
      cube(body, gold, [.055, .22, .05], [.48, .47, .25]);
      // Small identity crest on each shoulder.
      cube(body, gold, [.13, .13, .04], [style === "imperial" ? -.49 : .49, .48, .255]);
      return { root, body, head, armL, armR, legL, legR };
    }

    const imperial = makeAvatar(violet, gold, -.94, 1.12, "imperial");
    const explorer = makeAvatar(goldDark, violetLight, .94, 1.04, "explorer");
    imperial.root.rotation.y = .16;
    explorer.root.rotation.y = -.2;
    explorer.root.position.y = -.2;

    // A soft illuminated platform anchors the characters in the scene.
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.08, .12, 64),
      new THREE.MeshStandardMaterial({ color: 0x241a36, metalness: .62, roughness: .35, transparent: true, opacity: .88 })
    );
    platform.position.set(0, -1.63, 0);
    platform.receiveShadow = true;
    scene.add(platform);
    const platformRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.96, .018, 8, 100),
      new THREE.MeshBasicMaterial({ color: 0xe7c77c, transparent: true, opacity: .7 })
    );
    platformRing.rotation.x = Math.PI / 2;
    platformRing.position.y = -1.55;
    scene.add(platformRing);

    const particles = new THREE.Group();
    scene.add(particles);
    for (let i = 0; i < 36; i++) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(.025, .025, .025), i % 3 ? violetLight : gold);
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.15 + Math.random() * 1.15;
      dot.position.set(Math.cos(angle) * radius, (Math.random() - .5) * 2.7, Math.sin(angle) * .5 - .3);
      particles.add(dot);
    }

    const pointer = { x: 0, y: 0 };
    let targetX = 0, targetY = 0, frame = 0;
    function onMove(event) {
      const rect = mount.getBoundingClientRect();
      targetX = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width - .5) * 2, -1, 1);
      targetY = THREE.MathUtils.clamp(-((event.clientY - rect.top) / rect.height - .5) * 2, -1, 1);

    }
    function onLeave() {
      targetX = 0; targetY = 0;

    }
    mount.addEventListener("pointermove", onMove, { passive: true });
    mount.addEventListener("pointerleave", onLeave, { passive: true });

    function resize() {
      const width = mount.clientWidth || 600;
      const height = mount.clientHeight || 540;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Anime.js gives the entrance and idle motion a softer, spring-like cadence.
    if (!reducedMotion) {
      [imperial, explorer].forEach((avatar, index) => {
        avatar.root.scale.setScalar(.01);
        animate(avatar.root.scale, {
          x: index ? 1.04 : 1.12, y: index ? 1.04 : 1.12, z: index ? 1.04 : 1.12,
          duration: 1250, delay: index * 170, ease: "out(4)"
        });
        animate(avatar.root.position, {
          y: index ? -.12 : .02, duration: 2400, delay: index * 150,
          ease: "inOutSine", alternate: true, loop: true
        });
      });
    }

    function render() {
      frame += .012;
      const px = pointer.x, py = pointer.y;
      pointer.x += (targetX - pointer.x) * .095;
      pointer.y += (targetY - pointer.y) * .095;
      const px = pointer.x, py = pointer.y;
      camera.position.x = px * .62;
      camera.position.y = 1.28 + py * .34;
      camera.lookAt(px * .22, -.02 + py * .10, 0);
      [imperial, explorer].forEach((avatar, index) => {
        const phase = frame + (index ? 1.4 : 0);
        avatar.root.rotation.y = (index ? -.2 : .16) + px * .34;
        avatar.body.rotation.z = px * .025;
        avatar.head.rotation.y = px * .48;
        avatar.head.rotation.x = -py * .32;
        avatar.armL.rotation.z = .08 + Math.sin(phase) * .035 - py * .045;
        avatar.armR.rotation.z = -.08 - Math.sin(phase) * .035 - py * .045;
        avatar.legL.rotation.x = Math.sin(phase) * .012;
        avatar.legR.rotation.x = -Math.sin(phase) * .012;
      });
      particles.rotation.y = frame * .045;
      platformRing.rotation.z = frame * .04;
      renderer.render(scene, camera);
      requestAnimationFrame(render);
    }
    render();

    const fallback = mount.querySelector(".stage-fallback");
    if (fallback) fallback.style.display = "none";
  } catch (error) {
    console.warn("3D scene unavailable; static fallback retained.", error);
  }
}
