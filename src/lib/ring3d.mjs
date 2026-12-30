// Homepage ring in WebGL: one 3D object for three modes (wage split, year, quiz). Loaded lazily; ring-svg.mjs is the fallback.
import * as T from 'three';

export function createRing(host, onPick, { force = false } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true, failIfMajorPerformanceCaveat: !force });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0;
  gl.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(gl.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 60);
  // Odlesky: malé štúdio so svetelnými panelmi
  const st = new T.Scene(); st.background = new T.Color(0x050a18);
  const panel = (c, i, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
  panel(0xdfe9ff, 5, 0, 8, -1, 7, 1.2); panel(0x5c8bff, 5, -8, 1, -1, 2, 6); panel(0x3fe0ff, 4, 8, -1, -1, 1.4, 6); panel(0xcfe0ff, 1.6, 2, -8, 3, 5, .5);
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(st, .03).texture;
  const key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(-3, 6, 3); scene.add(key);
  const rim = new T.PointLight(0x2b6bff, 22); rim.position.set(3, -3, 3); scene.add(rim);
  const tilt = new T.Group(), spin = new T.Group(); tilt.add(spin); scene.add(tilt);
  const orbit = new T.Mesh(new T.TorusGeometry(2.95, .012, 8, 160), new T.MeshBasicMaterial({ color: 0x35d6e8, transparent: true, opacity: .55 }));
  orbit.rotation.set(.28, .2, 0); tilt.add(orbit);
  const R0 = 1.62, R1 = 2.42, D = .5; let segs = [], target = 0, born = 0;
  const arc = (a0, a1) => {
    const s = new T.Shape(); s.absarc(0, 0, R1, a0, a1, false); s.absarc(0, 0, R0, a1, a0, true); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: D, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 5, curveSegments: Math.max(6, Math.ceil((a1 - a0) * 18)) });
    g.translate(0, 0, -D / 2); return g;
  };
  const label = (txt, small) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 128; const x = c.getContext('2d');
    x.font = `700 ${small ? 50 : 58}px Inter, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(0,8,30,.85)'; x.shadowBlur = 12; x.fillStyle = '#fff'; x.fillText(txt, 160, 66);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.15, .46, 1); return s;
  };
  // parts: [{v, color, glow, text}], v = podiel
  function set(parts, o = {}) {
    const keep = o.keep && segs.length === parts.length;
    const old = segs; const sum = parts.reduce((a, p) => a + p.v, 0), gap = .05; let a = o.start || 0;
    old.forEach(s => { spin.remove(s.g); s.m.geometry.dispose(); s.m.material.dispose(); if (s.l) { s.l.material.map.dispose(); s.l.material.dispose(); } });
    segs = parts.map((p, i) => {
      const w = p.v / sum * Math.PI * 2, a0 = a + gap / 2 + .025, a1 = Math.max(a0 + .015, a + w - gap / 2 - .025), mid = a + w / 2; a += w;
      const g = new T.Group(), m = new T.Mesh(arc(a0, a1), new T.MeshPhysicalMaterial({ color: p.color, metalness: .35, roughness: .34, clearcoat: .8, clearcoatRoughness: .16, emissive: p.color, emissiveIntensity: p.glow || .12, envMapIntensity: .8 }));
      m.userData.i = i; g.add(m); let l = null;
      if (p.text) { l = label(p.text, p.small); l.position.set(Math.cos(mid) * (R0 + R1) / 2, Math.sin(mid) * (R0 + R1) / 2, D / 2 + .16); l.renderOrder = 5; g.add(l); }
      spin.add(g);
      return { g, m, l, mid, lift: keep ? old[i].lift : 0, to: p.up || 0, glow: p.glow || .12, glowTo: p.glow || .12 };
    });
    if (!keep) born = performance.now();
    if (o.turn !== undefined) target = o.turn;
  }
  const front = i => { let t = -Math.PI / 2 - segs[i].mid; while (t - spin.rotation.z > Math.PI) t -= Math.PI * 2; while (t - spin.rotation.z < -Math.PI) t += Math.PI * 2; target = t; };
  const ray = new T.Raycaster(), hit = e => { const r = gl.domElement.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = ray.intersectObjects(segs.map(s => s.m))[0]; return h ? h.object.userData.i : -1; };
  let px = 0, py = 0;
  gl.domElement.addEventListener('click', e => { const i = hit(e); if (i >= 0) onPick(i); });
  host.addEventListener('pointermove', e => { const r = host.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - .5; py = (e.clientY - r.top) / r.height - .5; if (e.pointerType === 'mouse') gl.domElement.style.cursor = hit(e) >= 0 ? 'pointer' : ''; });
  const size = () => { const w = host.clientWidth, h = host.clientHeight; gl.setSize(w, h); cam.aspect = w / h; const need = 6.3 / Math.min(1, cam.aspect * 1.02); cam.position.set(0, 0, need / (2 * Math.tan(16 * Math.PI / 180))); cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(host); size();
  let seen = true; const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(host);
  const ease = t => 1 - Math.pow(1 - t, 4);
  function frame(now) {
    requestAnimationFrame(frame); if (!seen) return;
    const k = still ? 1 : .09, w = still ? 0 : now / 1000;
    tilt.rotation.x += (-.62 + py * .22 + Math.sin(w * .7) * .03 - tilt.rotation.x) * k;
    tilt.rotation.y += (.16 + px * .4 + Math.cos(w * .5) * .05 - tilt.rotation.y) * k;
    spin.rotation.z += (target - spin.rotation.z) * k; orbit.rotation.z = w * .1;
    segs.forEach((s, i) => {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - born - i * 45) / 900)), e = ease(t);
      s.lift += (s.to - s.lift) * k * 1.3; s.glow += (s.glowTo - s.glow) * k;
      s.g.position.set(Math.cos(s.mid) * (1 - e) * 1.6, Math.sin(s.mid) * (1 - e) * 1.6, s.lift + (1 - e) * 2.4);
      s.g.scale.setScalar(.6 + .4 * e); s.m.material.emissiveIntensity = s.glow; if (s.l) s.l.material.opacity = e;
    });
    gl.render(scene, cam);
  }
  requestAnimationFrame(frame);
  return { set, front, lift: (i, h, g) => { segs[i].to = h; if (g !== undefined) segs[i].glowTo = g; }, color: (i, c) => { segs[i].m.material.color.set(c); segs[i].m.material.emissive.set(c); } };
}
