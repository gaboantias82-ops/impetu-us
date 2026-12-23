import * as THREE from "three";

const mount=document.getElementById("character-stage");
if(mount){
  try{
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(34,1,.1,100);
    camera.position.set(0,1.55,6.35);
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    renderer.setClearColor(0x000000,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.35;
    renderer.domElement.setAttribute("aria-label","Dos personajes originales de ÍMPETU US en escena 3D");
    mount.appendChild(renderer.domElement);\n    const fallback=mount.querySelector(".stage-fallback");\n    if(fallback)fallback.style.display="none";

    scene.add(new THREE.HemisphereLight(0xdccfff,0x171024,2.1));
    const key=new THREE.DirectionalLight(0xffe4a6,3.1);key.position.set(4,7,5);scene.add(key);
    const rim=new THREE.PointLight(0x9a6cff,22,18);rim.position.set(-4,2,3);scene.add(rim);
    const floor=new THREE.Mesh(new THREE.CircleGeometry(3.5,64),new THREE.MeshBasicMaterial({color:0x9b72ff,transparent:true,opacity:.055}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-1.72;scene.add(floor);

    const gold=new THREE.MeshStandardMaterial({color:0xe6c77d,metalness:.62,roughness:.28});
    const violet=new THREE.MeshStandardMaterial({color:0x8058d4,metalness:.38,roughness:.32});
    const lilac=new THREE.MeshStandardMaterial({color:0xc2a6ff,metalness:.25,roughness:.34});
    const dark=new THREE.MeshStandardMaterial({color:0x29213b,metalness:.18,roughness:.52});
    const skin=new THREE.MeshStandardMaterial({color:0xdcae8d,roughness:.72});
    function block(parent,material,size,pos){const m=new THREE.Mesh(new THREE.BoxGeometry(...size),material);m.position.set(...pos);parent.add(m);return m;}
    function makeAvatar(primary,accent,x,scale){
      const root=new THREE.Group();root.position.x=x;root.scale.setScalar(scale);scene.add(root);
      const torso=new THREE.Group();torso.position.y=-.25;root.add(torso);
      block(torso,primary,[.78,.88,.42],[0,0,0]);
      block(torso,accent,[.82,.12,.45],[0,.31,.02]);
      block(torso,dark,[.24,.18,.46],[0,-.23,.02]);
      const head=new THREE.Group();head.position.set(0,.55,.02);torso.add(head);
      block(head,skin,[.57,.58,.53],[0,0,0]);
      block(head,dark,[.62,.17,.56],[0,.27,0]);
      block(head,dark,[.14,.18,.13],[-.14,.02,.28]);
      block(head,dark,[.14,.18,.13],[.14,.02,.28]);
      block(head,accent,[.24,.07,.08],[0,-.13,.29]);
      const armL=new THREE.Group();armL.position.set(-.48,.27,0);torso.add(armL);
      block(armL,primary,[.23,.62,.27],[0,-.24,0]);block(armL,skin,[.24,.18,.28],[0,-.58,.01]);
      const armR=new THREE.Group();armR.position.set(.48,.27,0);torso.add(armR);
      block(armR,primary,[.23,.62,.27],[0,-.24,0]);block(armR,skin,[.24,.18,.28],[0,-.58,.01]);
      const legL=new THREE.Group();legL.position.set(-.2,-.72,0);root.add(legL);
      block(legL,dark,[.29,.58,.34],[0,-.26,0]);block(legL,accent,[.34,.13,.45],[0,-.54,.06]);
      const legR=new THREE.Group();legR.position.set(.2,-.72,0);root.add(legR);
      block(legR,dark,[.29,.58,.34],[0,-.26,0]);block(legR,accent,[.34,.13,.45],[0,-.54,.06]);
      return {root,torso,head,armL,armR,legL,legR};
    }
    const avatarA=makeAvatar(violet,gold,-.92,1.42);
    const avatarB=makeAvatar(dark,lilac,.92,1.28);
    avatarB.root.position.y=-.08;avatarB.root.rotation.y=-.22;avatarA.root.rotation.y=.18;

    const particles=new THREE.Group();scene.add(particles);
    for(let i=0;i<42;i++){const dot=new THREE.Mesh(new THREE.BoxGeometry(.035,.035,.035),i%3===0?gold:lilac);const a=Math.random()*Math.PI*2,r=2.1+Math.random()*1.3;dot.position.set(Math.cos(a)*r,(Math.random()-.5)*3,Math.sin(a)*.7);particles.add(dot);}
    const pointer=new THREE.Vector2(),target=new THREE.Vector2();let frame=0;
    function resize(){const w=mount.clientWidth||600,h=mount.clientHeight||500;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    const ro=new ResizeObserver(resize);ro.observe(mount);resize();
    function onMove(e){const rect=mount.getBoundingClientRect();target.x=((e.clientX-rect.left)/rect.width-.5)*2;target.y=-((e.clientY-rect.top)/rect.height-.5)*2;}
    mount.addEventListener("pointermove",onMove,{passive:true});
    mount.addEventListener("pointerleave",()=>target.set(0,0),{passive:true});
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function animate(){if(reduce){renderer.render(scene,camera);return;}requestAnimationFrame(animate);frame+=.012;pointer.lerp(target,.045);
      camera.position.x=pointer.x*.34;camera.position.y=1.55+pointer.y*.2;camera.lookAt(0,-.15,0);
      [avatarA,avatarB].forEach((a,i)=>{const phase=frame+(i?1.5:0);a.root.position.y=(i?-.08:0)+Math.sin(phase*1.25)*.07;a.root.rotation.y=(i?-.22:.18)+pointer.x*.13;a.torso.rotation.z=pointer.x*.035;a.head.rotation.y=pointer.x*.17;a.head.rotation.x=pointer.y*.09;a.armL.rotation.z=.12+Math.sin(phase)*.08-pointer.y*.06;a.armR.rotation.z=-.12-Math.sin(phase)*.08-pointer.y*.06;a.legL.rotation.x=Math.sin(phase)*.025;a.legR.rotation.x=-Math.sin(phase)*.025;});
      particles.rotation.y=frame*.08;renderer.render(scene,camera);
    }
    if(!reduce)animate();else renderer.render(scene,camera);
    const fallback=mount.querySelector(".stage-fallback");
    if(fallback)fallback.style.display="none";
  }catch(err){console.warn("3D scene unavailable; static fallback retained.",err);}
}