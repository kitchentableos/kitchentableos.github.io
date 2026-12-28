/* What the assistant looks like while it stands by, listens, thinks and talks. Six looks, one interface:
     const hud = createHud(canvas, {look: 'rings', color: 'cyan'});
     hud.setState('idle'|'thinking'|'speaking'|'listening'), hud.setAudio(level 0..1, bands[64]), hud.setLook(look, color)
   A new look: add it to HUD_LOOKS here, and its name to LOOKS in config.py. */
const HUD_COLORS = {cyan: [56, 213, 255], emerald: [52, 221, 146], gold: [255, 200, 84], coral: [255, 116, 98], violet: [170, 140, 255], white: [214, 232, 240]};
const HUD_LOOKS = (() => {
  const TAU = Math.PI * 2, {sin, cos, max, min, abs, floor} = Math;
  // draw(c, R, s) around 0,0. s: t seconds, spin (time that runs faster while busy), l loudness 0..1, e energy 0..1, b 64 bands 0..1,
  // state, k(alpha, whiter 0..1): the colour
  const glow = (c, r, s, a) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, s.k(a, 0, 2)); g.addColorStop(1, s.k(0, 0, 2));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  };
  return {
    rings: {name: 'Rings', draw: null},          // the original, drawn below
    liquid: {name: 'Liquid', draw(c, R, s) {
      glow(c, R, s, .2 + s.l * .25);
      for (let j = 3; j >= 0; j--) {
        c.beginPath();
        for (let i = 0; i <= 120; i++) {
          const a = i / 120 * TAU, m = .025 + s.e * .03 + s.l * .09;
          const r = R * (.44 + j * .055 + s.l * .07) * (1 + m * sin(a * 3 + s.spin * (1 + j * .2) + j) + m * .7 * sin(a * 5 - s.spin * 1.4 + j * 2) + m * .4 * sin(a * 2 + s.spin * .7));
          c[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r);
        }
        if (j) c.fillStyle = s.k(.1 + .05 * (3 - j), 0, j);
        else { const g = c.createRadialGradient(-R * .16, -R * .2, 0, 0, 0, R * .6); g.addColorStop(0, s.k(1, .75)); g.addColorStop(.45, s.k(1)); g.addColorStop(1, s.k(.5)); c.fillStyle = g; }
        c.fill();
      }
    }},
    waves: {name: 'Waves', draw(c, R, s) {
      glow(c, R * .8, s, .1 + s.l * .15);
      for (let j = 0; j < 6; j++) {
        c.beginPath();
        for (let i = 0; i <= 100; i++) {
          const x = i / 50 - 1, f = (1 - x * x) ** 2;
          c[i ? 'lineTo' : 'moveTo'](x * R * .95, f * R * (.05 + s.e * .09 + s.l * .42) * (1 - j * .13) * sin(x * (4 + j * .7) + s.spin * (1.6 + j * .25) + j * .8));
        }
        c.lineWidth = R * (j ? .012 : .022); c.strokeStyle = s.k(1 - j * .14, j % 2 ? .45 : 0, j); c.stroke();
      }
    }},
    globe: {name: 'Star globe', draw(c, R, s) {
      glow(c, R * .9, s, .12 + s.l * .2);
      const n = 420;
      for (let i = 0; i < n; i++) {
        const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996 + s.spin * .5, b = s.b[i % 64];
        const r = R * (.62 + min(.3, b * .26) + s.e * .02 * sin(s.t * 2 + i)), z = sin(a) * q, d = (z + 1.6) / 2.6;
        c.fillStyle = s.k(.15 + d * .8, b * .7 * d, i % 3); c.beginPath(); c.arc(cos(a) * q * r, y * r + z * R * .1, R * (.006 + .013 * d + b * .008), 0, TAU); c.fill();
      }
    }},
    bars: {name: 'Bars', draw(c, R, s) {
      const n = 7, w = R * .15, gap = R * .09;
      for (let i = 0; i < n; i++) {
        const m = 1 - abs(i - 3) / 5, wave = .5 + .5 * sin(s.spin * 3 - i * .8), loud = .55 * s.l + .6 * s.b[i * 5 + 4];
        const h = min(R * 1.7, max(w, R * (.15 + (s.state === 'speaking' ? loud * 1.7 * m : s.state === 'thinking' ? wave * .4 : s.state === 'listening' ? (.15 + wave * .3 + s.l * .9) * m : wave * .05))));
        c.fillStyle = s.k(1, i === 3 ? .45 : abs(i - 3) === 1 ? .2 : 0, i); c.beginPath();
        c.roundRect((i - 3) * (w + gap) - w / 2, -h / 2, w, h, w / 2); c.fill();
      }
    }},
    face: {name: 'Face', draw(c, R, s) {
      glow(c, R, s, .18);
      c.fillStyle = s.k(.16); c.strokeStyle = s.k(1); c.lineWidth = R * .025; c.beginPath(); c.roundRect(-R * .68, -R * .58, R * 1.36, R * 1.16, R * .42); c.fill(); c.stroke();
      const p = s.t % 4.2, lid = p < .16 ? abs(p / .08 - 1) : 1, think = s.state === 'thinking', size = s.state === 'listening' ? 1.2 : 1;
      const ex = think ? sin(s.t * 1.6) * R * .09 : 0, ey = think ? -R * .08 : 0;
      c.fillStyle = s.k(1, .55, 2);
      for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * R * .27 + ex, -R * .13 + ey, R * .095 * size, max(R * .012, R * .15 * size * lid), 0, 0, TAU); c.fill(); }
      c.strokeStyle = s.k(1, .55, 1); c.fillStyle = s.k(1, .55, 1); c.lineWidth = R * .04; c.lineCap = 'round'; c.beginPath();
      if (s.state === 'speaking') { c.ellipse(0, R * .24, R * (.17 - s.l * .03), R * (.025 + s.l * .15), 0, 0, TAU); c.fill(); }
      else if (think) { c.moveTo(-R * .08, R * .25); c.lineTo(R * .08, R * .25); c.stroke(); }
      else { c.arc(0, R * .13, R * .17, TAU * .09, TAU * .41); c.stroke(); }
    }},
  };
})();

function createHud(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  let look = 'rings', base = HUD_COLORS.cyan, stopped = false;
  const rgba = (a) => `rgba(${base[0]},${base[1]},${base[2]},${a})`;
  const k = (a, white = 0) => `rgba(${base.map((v) => Math.round(v + (255 - v) * white))},${Math.max(0, Math.min(1, a))})`;
  const TAU = Math.PI * 2;
  let W = 0, H = 0, dpr = 1, t = 0, last = 0, spin = 0;
  let state = 'idle', level = 0, smooth = 0, energy = 0;
  let bands = new Float32Array(64);
  const shown = new Float32Array(64);

  // [radius (fraction of R), line width, dash pattern [on,off] in degrees, base speed deg/s]
  const rings = [
    { r: 0.34, w: 2.2, dash: [70, 20], speed: 18 },
    { r: 0.42, w: 1.2, dash: [8, 6], speed: -26 },
    { r: 0.50, w: 3.4, dash: [110, 35], speed: 11 },
    { r: 0.58, w: 1.0, dash: [2, 4], speed: -14 },
    { r: 0.66, w: 2.0, dash: [40, 50], speed: 8 },
    { r: 0.76, w: 1.2, dash: [150, 30], speed: -6 },
  ];

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(3, window.devicePixelRatio || 1);
    W = Math.max(50, r.width); H = Math.max(50, r.height);
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  const sizes = new ResizeObserver(resize); sizes.observe(canvas);
  resize();

  function arcRing(R, width, dash, rotDeg, alpha, glow) {
    ctx.lineWidth = width;
    ctx.strokeStyle = rgba(alpha);
    ctx.shadowColor = rgba(0.9); ctx.shadowBlur = glow;
    const on = dash[0], off = dash[1], step = on + off;
    const n = Math.max(1, Math.floor(360 / step));
    const rot = rotDeg * Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i * step) * Math.PI / 180;
      ctx.beginPath(); ctx.arc(0, 0, R, a0, a0 + on * Math.PI / 180); ctx.stroke();
    }
  }

  function drawRings(R) {
    // soft backdrop glow
    const g = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R);
    g.addColorStop(0, rgba(0.16 + smooth * 0.22)); g.addColorStop(0.5, rgba(0.05)); g.addColorStop(1, rgba(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();

    // outer tick ring
    ctx.shadowBlur = 6; ctx.shadowColor = rgba(0.8);
    const tickRot = t * (state === 'thinking' ? 40 : 6) * Math.PI / 180;
    for (let i = 0; i < 120; i++) {
      const a = tickRot + i / 120 * TAU, long = i % 10 === 0, mid = i % 5 === 0;
      const r0 = R * 0.92, r1 = R * (long ? 0.855 : mid ? 0.885 : 0.9);
      ctx.strokeStyle = rgba(long ? 0.9 : mid ? 0.55 : 0.28); ctx.lineWidth = long ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
    }

    // rotating rings: faster and brighter with energy
    rings.forEach((ring, i) => {
      const mult = state === 'thinking' ? 4 : 1 + energy * 1.6;
      const rot = t * ring.speed * mult;
      const pulse = 1 + smooth * 0.035 * (i % 2 ? -1 : 1);
      arcRing(R * ring.r * pulse, ring.w, ring.dash, rot, 0.35 + energy * 0.5, 4 + energy * 12);
    });

    // thinking: a sweeping scanner arc
    if (state === 'thinking' || state === 'listening') {
      const a = t * 3.2; ctx.lineWidth = 3; ctx.strokeStyle = rgba(0.95); ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.72, a, a + 0.9); ctx.stroke();
    }

    // radial spectrum around the core
    const N = shown.length, inner = R * 0.215;
    for (let i = 0; i < N; i++) {
      const v = Math.min(1, bands[i] || 0);
      shown[i] += (v - shown[i]) * 0.35;
      const idle = 0.02 + 0.02 * Math.sin(t * 1.6 + i * 0.5);
      const len = R * (0.02 + (shown[i] + idle) * 0.17);
      const a = i / N * TAU - Math.PI / 2;
      ctx.strokeStyle = rgba(0.45 + shown[i] * 0.55); ctx.lineWidth = Math.max(1.4, R * 0.012); ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * (inner + len), Math.sin(a) * (inner + len)); ctx.stroke();
    }

    // core
    const cr = R * (0.115 + smooth * 0.05 + Math.sin(t * 1.4) * 0.004);
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, cr * 2.4);
    core.addColorStop(0, 'rgba(255,255,255,0.95)'); core.addColorStop(0.25, rgba(0.95));
    core.addColorStop(0.6, rgba(0.35 + smooth * 0.3)); core.addColorStop(1, rgba(0));
    ctx.shadowBlur = 30; ctx.shadowColor = rgba(1); ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, cr * 2.4, 0, TAU); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(0.9); ctx.beginPath(); ctx.arc(0, 0, cr, 0, TAU); ctx.stroke();
  }

  function frame(ts) {
    if (stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    t += dt;
    smooth += (level - smooth) * Math.min(1, dt * 14);
    const target = state === 'speaking' ? 1 : state === 'thinking' ? 0.8 : state === 'listening' ? 0.5 : 0.15;
    energy += (target - energy) * Math.min(1, dt * 3);
    spin += dt * (state === 'speaking' ? 1.6 : state === 'thinking' ? 3.2 : state === 'listening' ? 1 : 0.5);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const R = Math.min(W, H) / 2 * 0.94;
    ctx.translate(W / 2, H / 2);
    ctx.shadowBlur = 0; ctx.lineCap = 'butt';
    if (look === 'rings') return drawRings(R);
    for (let i = 0; i < 64; i++) shown[i] += (Math.min(1, bands[i] || 0) - shown[i]) * 0.35;
    HUD_LOOKS[look].draw(ctx, R, {t, spin, l: smooth, e: energy, b: shown, state, k});
  }
  requestAnimationFrame(frame);

  function setLook(l, c) {
    if (HUD_LOOKS[l]) look = l;
    if (HUD_COLORS[c]) { base = HUD_COLORS[c]; }
  }
  setLook(opts.look, opts.color);
  return {
    setLook,
    setState(s) { state = s; },
    setAudio(lv, b) { level = Math.min(1, lv || 0); if (b) bands = b; },
    stop() { stopped = true; sizes.disconnect(); },
  };
}
