/* Companion robot: drops in on load, follows the cursor, then travels to the corner
   as you scroll and reacts to each section with a face and a line. */
(function () {
  const canvas = document.getElementById('stage');
  const hero = document.getElementById('top');
  const hit = document.getElementById('hit');
  const bubble = document.getElementById('bubble');
  const fail = () => { window.__robotReady && window.__robotReady(); };
  if (!window.THREE || !canvas) return fail();

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { return fail(); }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.6, 10.5);
  camera.lookAt(0, 0.45, 0);

  /* ---------- environment (soft studio with pink floor bounce) ---------- */
  const ec = document.createElement('canvas'); ec.width = 16; ec.height = 256;
  const eg = ec.getContext('2d'); const gr = eg.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#a7c2b5'); gr.addColorStop(0.55, '#0b2a20');
  gr.addColorStop(0.8, '#fa1a92'); gr.addColorStop(1, '#2a0518');
  eg.fillStyle = gr; eg.fillRect(0, 0, 16, 256);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ec), side: THREE.BackSide })));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.04).texture;

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0x0b3b2d, 0.45));
  const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(-4, 6, 6); scene.add(key);
  const pinkL = new THREE.PointLight(0xfa1a92, 4, 14, 1.6); scene.add(pinkL);
  const rim = new THREE.DirectionalLight(0x9effd2, 0.9); rim.position.set(3, 3, -5); scene.add(rim);
  const cursorL = new THREE.PointLight(0xffffff, 0.9, 9, 2); scene.add(cursorL);

  /* ---------- helpers ---------- */
  function rbox(w, h, d, r) {
    const s = new THREE.Shape(), x = (w - 2 * r) / 2, y = (h - 2 * r) / 2, e = 0.001;
    s.moveTo(-x, -y + e); s.lineTo(-x, y - e); s.quadraticCurveTo(-x, y, -x + e, y);
    s.lineTo(x - e, y); s.quadraticCurveTo(x, y, x, y - e); s.lineTo(x, -y + e);
    s.quadraticCurveTo(x, -y, x - e, -y); s.lineTo(-x + e, -y); s.quadraticCurveTo(-x, -y, -x, -y + e);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, 0.001), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 6, curveSegments: 4 });
    g.center(); g.computeVertexNormals(); return g;
  }
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const flat = (shape) => { const g = new THREE.ShapeGeometry(shape, 24); g.center(); return g; };

  const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xf1f4f1, roughness: 0.3, metalness: 0.02, clearcoat: 0.8, clearcoatRoughness: 0.18 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe7e2, roughness: 0.16, metalness: 1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x020605, roughness: 0.06, metalness: 0.3, clearcoat: 1, envMapIntensity: 1.5 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xfa1a92, emissive: 0xff2b9c, emissiveIntensity: 2.2, roughness: 0.4, side: THREE.DoubleSide });
  const pinkMat = new THREE.MeshPhysicalMaterial({ color: 0xfa1a92, roughness: 0.3, clearcoat: 0.6 });

  /* ---------- robot ---------- */
  const rig = new THREE.Group(); scene.add(rig);         // moved around the screen
  const robot = new THREE.Group(); rig.add(robot);       // local bounce / jump

  const body = new THREE.Group(); robot.add(body);
  const torso = new THREE.Mesh(rbox(1.55, 1.35, 1.3, 0.26), ceramic); torso.position.y = -1.0; body.add(torso);
  const belt = new THREE.Mesh(rbox(1.0, 0.12, 0.06, 0.05), glow); belt.position.set(0, -0.92, 0.66); body.add(belt);
  const dots = [0, 1, 2].map(i => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), glass); d.position.set(-0.22 + i * 0.22, -1.25, 0.66); body.add(d); return d; });
  const arms = [-1, 1].map(side => {
    const p = new THREE.Group(); p.position.set(side * 0.92, -0.62, 0); body.add(p);
    p.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), chrome));
    const a = new THREE.Mesh(rbox(0.3, 0.82, 0.34, 0.14), ceramic); a.position.y = -0.48; p.add(a);
    return p;
  });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.32, 24), chrome); neck.position.y = -0.2; body.add(neck);

  const head = new THREE.Group(); head.position.y = -0.05; robot.add(head);
  head.add(at(new THREE.Mesh(rbox(2.05, 1.62, 1.6, 0.34), ceramic), 0, 0.86, 0));
  head.add(at(new THREE.Mesh(rbox(1.66, 1.12, 0.12, 0.06), glass), 0, 0.86, 0.76));
  [-1, 1].forEach(side => {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 28), pinkMat);
    ear.rotation.z = Math.PI / 2; ear.position.set(side * 1.08, 0.86, 0); head.add(ear);
  });
  const antenna = new THREE.Group(); antenna.position.set(0.45, 1.66, 0); head.add(antenna);
  antenna.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), chrome), 0, 0.2, 0));
  antenna.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), glow), 0, 0.44, 0));

  /* ---------- faces: each expression is a pair of shapes that pops in and out ---------- */
  const face = new THREE.Group(); face.position.set(0, 0.88, 0.84); head.add(face);
  const pair = (geo, gap = 0.34) => { const g = new THREE.Group(); [-1, 1].forEach(s => { const m = new THREE.Mesh(geo, glow); m.position.x = s * gap; g.add(m); }); g.scale.setScalar(0.001); face.add(g); return g; };

  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.09 : 0.21, a = Math.PI / 2 + i * Math.PI / 5; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.17); heart.bezierCurveTo(-0.05, -0.12, -0.21, -0.03, -0.21, 0.07); heart.bezierCurveTo(-0.21, 0.17, -0.1, 0.21, 0, 0.12);
  heart.bezierCurveTo(0.1, 0.21, 0.21, 0.17, 0.21, 0.07); heart.bezierCurveTo(0.21, -0.03, 0.05, -0.12, 0, -0.17);
  const arc = (r1, r2, a0, a1) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r2, a1, a0, true); return s; };

  const faces = {
    normal: pair(rbox(0.24, 0.44, 0.04, 0.11)),
    happy: pair(flat(arc(0.15, 0.095, Math.PI * 0.12, Math.PI * 0.88))),
    star: pair(flat(star)),
    heart: pair(flat(heart)),
    load: pair(new THREE.TorusGeometry(0.14, 0.035, 8, 32, Math.PI * 1.4))
  };
  const mouth = new THREE.Mesh(flat(arc(0.16, 0.11, Math.PI * 1.15, Math.PI * 1.85)), glow);
  mouth.position.y = -0.24; mouth.scale.setScalar(0.001); face.add(mouth);

  /* ---------- floor shadow + dust ---------- */
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sg = sc.getContext('2d'); const rg = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(0,0,0,.65)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = rg; sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.9; rig.add(shadow);

  const N = 140, pos = new Float32Array(N * 3), spd = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 12; pos[i * 3 + 1] = Math.random() * 6 - 2.5; pos[i * 3 + 2] = (Math.random() - 0.5) * 4; spd[i] = 0.1 + Math.random() * 0.3; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dg = dc.getContext('2d');
  const drg = dg.createRadialGradient(16, 16, 0, 16, 16, 16); drg.addColorStop(0, 'rgba(255,120,190,1)'); drg.addColorStop(1, 'rgba(255,120,190,0)'); dg.fillStyle = drg; dg.fillRect(0, 0, 32, 32);
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.09, map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  /* ---------- layout ---------- */
  let W = 1, H = 1, heroScale = 1, cornerScale = 0.3;
  const heroPos = new THREE.Vector3(), cornerPos = new THREE.Vector3();
  function screenToWorld(px, py, out) {
    const v = new THREE.Vector3(px / W * 2 - 1, -(py / H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    return out.copy(camera.position).addScaledVector(v, -camera.position.z / v.z);
  }
  function resize() {
    W = innerWidth; H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.fov = W < 700 ? 38 : 32; camera.updateProjectionMatrix();
    heroScale = Math.min(1, Math.max(0.62, W / 1000));
    heroPos.set(0, 0, 0);
    const unitPx = H / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.length());
    const targetPx = W < 700 ? 84 : 130;                       // robot height in the corner
    cornerScale = targetPx / (4.1 * unitPx);
    const m = W < 700 ? 14 : 28;
    screenToWorld(W - m - 1.15 * cornerScale * unitPx, H - m - 2.2 * cornerScale * unitPx, cornerPos);
  }
  addEventListener('resize', resize); resize();

  /* ---------- input ---------- */
  let tx = 0, ty = 0, lastMove = -10, clock = 0, px = W / 2, py = H / 2;
  const tmp = new THREE.Vector3();
  function aim(x, y) { px = x; py = y; lastMove = clock; }
  addEventListener('pointermove', e => aim(e.clientX, e.clientY), { passive: true });
  addEventListener('touchmove', e => { const t = e.touches[0]; if (t) aim(t.clientX, t.clientY); }, { passive: true });

  let bubbleT = 0;
  function say(t, dur = 3) { bubble.textContent = t; bubble.classList.add('on'); bubbleT = dur; }

  let jump = 0, happyT = 0, spin = 0, pokes = 0;
  const pokeLines = ["Hi! I'm Lama's bot.", "Hey, that tickles!", "Scroll down, the good stuff is there.", "Okay okay, I'm awake!", "Lama is open to junior roles."];
  function poke() {
    jump = 1; happyT = 1.6; if (pokes % 3 === 2) spin = 1;
    say(pokeLines[pokes++ % pokeLines.length], 2.4);
  }
  hit.addEventListener('click', poke);
  hero.addEventListener('click', e => { if (!e.target.closest('a,button') && scrollY < H * 0.3) poke(); });

  /* ---------- section moods ---------- */
  let mood = 'normal', wave = false;
  const seen = new Set();
  const mo = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target; mood = el.dataset.mood || 'normal'; wave = 'wave' in el.dataset;
    if (el.dataset.say && !seen.has(el)) { seen.add(el); setTimeout(() => say(el.dataset.say, 3.2), 350); }
  }), { rootMargin: '-45% 0px -45% 0px' });
  document.querySelectorAll('[data-mood]').forEach(el => mo.observe(el));

  /* ---------- loop ---------- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let started = false, drop = 0, booted = 0, blink = 0, nextBlink = 3, yaw = 0, pitch = 0, ex = 0, ey = 0, prog = 0, last = performance.now();
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const bounce = t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };
  const proj = new THREE.Vector3();

  window.__start = () => { started = true; canvas.classList.add('ready'); };

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;

    // intro drop + screen power-on
    if (started) { drop = Math.min(1, drop + dt / 1.3); if (drop > 0.75) booted = Math.min(1, booted + dt * 2.5); }
    const dropY = reduce ? 0 : (1 - bounce(drop)) * 7;
    if (started && drop >= 1 && !seen.has(hero)) { seen.add(hero); say("Hi! I'm Lama's bot. Move your cursor.", 3.4); }

    // scroll travel: hero centre -> bottom-right corner
    const target = Math.min(1, Math.max(0, scrollY / (H * 0.75)));
    prog += (target - prog) * (1 - Math.pow(0.002, dt));
    const p = ease(prog);
    rig.position.lerpVectors(heroPos, cornerPos, p);
    rig.position.y += dropY;
    rig.scale.setScalar(heroScale + (cornerScale - heroScale) * p);
    rig.rotation.y = -0.35 * p;
    shadow.material.opacity = (1 - p) * (1 - Math.min(1, dropY));
    dust.material.opacity = 0.9 * (1 - p);
    pinkL.position.set(rig.position.x, rig.position.y - 2.2 * rig.scale.x, 3);
    pinkL.intensity = (3.6 + Math.sin(clock * 1.6) * 0.5) * (1 - 0.5 * p);

    // look at the pointer (idle: look around)
    head.getWorldPosition(tmp); tmp.y += 0.86 * rig.scale.y; tmp.project(camera);
    const hx = (tmp.x + 1) / 2 * W, hy = (1 - tmp.y) / 2 * H;
    let ax = Math.max(-1, Math.min(1, (px - hx) / (W * 0.45))), ay = Math.max(-1, Math.min(1, (py - hy) / (H * 0.5)));
    if (clock - lastMove > 4) { ax = Math.sin(clock * 0.5) * 0.55; ay = Math.sin(clock * 0.37) * 0.2 - 0.05; }
    const k = 1 - Math.pow(0.0025, dt);
    yaw += (ax * 0.7 - yaw) * k; pitch += (ay * 0.4 - pitch) * k;
    head.rotation.set(pitch, yaw - rig.rotation.y * 0.6, -yaw * 0.08);
    body.rotation.y = yaw * 0.3;
    ex += (ax * 0.2 - ex) * k * 1.4; ey += (-ay * 0.12 - ey) * k * 1.4;
    face.position.x = ex; face.position.y = 0.88 + ey;
    screenToWorld(px, py, cursorL.position); cursorL.position.z = 3;

    // expression
    happyT = Math.max(0, happyT - dt);
    const show = happyT > 0 ? 'happy' : mood;
    nextBlink -= dt; if (nextBlink < 0) { blink = 0.15; nextBlink = 2.5 + Math.random() * 3; }
    blink = Math.max(0, blink - dt);
    for (const name in faces) {
      const g = faces[name], on = name === show ? booted : 0;
      const s = g.scale.x + (on - g.scale.x) * 0.25;
      g.scale.set(s, name === 'normal' && blink > 0 ? 0.08 : s, s);
    }
    faces.load.children.forEach((m, i) => m.rotation.z = -clock * 5 - i);
    faces.heart.children.forEach(m => m.scale.setScalar(1 + Math.sin(clock * 8) * 0.08));
    const smile = (show === 'happy' || show === 'heart' || show === 'star') ? booted : 0.001;
    mouth.scale.setScalar(mouth.scale.x + (smile - mouth.scale.x) * 0.25);

    // motion: bob, jump, spin, wave
    jump = Math.max(0, jump - dt * 1.6); spin = Math.max(0, spin - dt * 0.9);
    const hop = reduce ? 0 : Math.sin(jump * Math.PI) * 0.7;
    robot.position.y = reduce ? 0 : Math.sin(clock * 1.6) * 0.05 + hop;
    robot.rotation.y = (1 - spin) * Math.PI * 2 * (spin > 0 ? 1 : 0);
    const sw = Math.sin(clock * 1.6) * 0.08;
    arms[0].rotation.set(sw - hop * 1.4, 0, -0.12 - hop * 0.9);
    const waving = wave && p > 0.5;
    arms[1].rotation.set(-sw - hop * 1.4, 0, waving ? 2.6 + Math.sin(clock * 9) * 0.35 : 0.12 + hop * 0.9);
    antenna.rotation.z = Math.sin(clock * 3) * 0.06 - yaw * 0.15;

    glow.emissiveIntensity = (2 + Math.sin(clock * 3) * 0.3 + (happyT > 0 ? 1 : 0)) * (0.15 + 0.85 * booted);
    dots.forEach((d, i) => d.material = (Math.floor(clock * 2) % 3 === i) ? glow : glass);

    // dust drifts upward
    const a = dustGeo.attributes.position.array;
    for (let i = 0; i < N; i++) { a[i * 3 + 1] += spd[i] * dt; if (a[i * 3 + 1] > 3.5) a[i * 3 + 1] = -2.5; }
    dustGeo.attributes.position.needsUpdate = true;

    // clickable area + bubble follow the robot
    tmp.set(0, 0.2, 0).applyMatrix4(rig.matrixWorld).project(camera);
    const cx = (tmp.x + 1) / 2 * W, cy = (1 - tmp.y) / 2 * H;
    const unit = H / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.length()) * rig.scale.x;
    const hw = 1.1 * unit, hh = 2.1 * unit;
    hit.style.cssText = `left:${cx - hw}px;top:${cy - hh}px;width:${hw * 2}px;height:${hh * 2}px;display:${p > 0.5 ? 'block' : 'none'}`;

    bubbleT -= dt; if (bubbleT < 0) bubble.classList.remove('on');
    proj.set(0, 2.2, 0).applyMatrix4(rig.matrixWorld).project(camera);
    const bx = (proj.x + 1) / 2 * W, by = (1 - proj.y) / 2 * H;
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    bubble.style.left = Math.max(12, Math.min(W - bw - 12, p > 0.5 ? bx - bw + 30 : bx + 40)) + 'px';
    bubble.style.top = Math.max(70, by - bh - 6) + 'px';
    bubble.style.borderRadius = p > 0.5 ? '16px 16px 4px 16px' : '16px 16px 16px 4px';

    renderer.render(scene, camera);
  }
  requestAnimationFrame(t => { last = t; frame(t); window.__robotReady && window.__robotReady(); });
})();
