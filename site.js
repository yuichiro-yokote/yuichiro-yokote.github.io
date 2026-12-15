// 背景のドット，先頭のドットアニメ，章ナビ．ライブラリは使わない
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const dpr = () => Math.min(devicePixelRatio || 1, 2);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const mouse = { x: -999, y: -999, t: -9999 };
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = performance.now(); }
  }, { passive: true });

  // ---- 背景：濃淡がゆっくり流れるドット ----
  const field = document.getElementById('field');
  const fc = field.getContext('2d');
  const PITCH = 17;
  let fw = 0, fh = 0;
  function sizeField() {
    const k = dpr();
    fw = innerWidth; fh = innerHeight;
    field.width = fw * k; field.height = fh * k;
    fc.setTransform(k, 0, 0, k, 0, 0);
  }
  const wave = (x, y, t) =>
    Math.sin(x * 0.0052 + t * 0.23) + Math.sin(y * 0.0071 - t * 0.19 + x * 0.0021) +
    Math.sin((x - y) * 0.0043 + t * 0.13) + 0.5 * Math.sin(x * 0.013 + y * 0.011 - t * 0.31);
  function drawField(now) {
    const t = now / 1000;
    const top = 1 - clamp(scrollY / fh * 2, 0, 1) * 0.55 - (fw < 860 ? 0.2 : 0);   // 本文の後ろでは薄くする
    fc.clearRect(0, 0, fw, fh);
    const levels = Array.from({ length: 6 }, () => []);
    for (let y = PITCH / 2; y < fh; y += PITCH) {
      for (let x = PITCH / 2; x < fw; x += PITCH) {
        let v = (wave(x, y, t) + 0.35) / 3;
        v *= 0.45 + 0.55 * clamp(x / fw * 1.3, 0, 1);    // 文字のある左側は控えめに
        const d = Math.hypot(x - mouse.x, y - mouse.y);
        if (d < 130) v = Math.max(v, 0) + (1 - d / 130) * 0.5;
        if (v > 0.04) levels[Math.min(5, v * 6 | 0)].push(x, y);
      }
    }
    levels.forEach((pts, i) => {
      if (!pts.length) return;
      const r = 0.6 + i * 0.4;
      fc.fillStyle = `rgba(96,84,60,${(0.12 + i * 0.05) * top})`;
      fc.beginPath();
      for (let k = 0; k < pts.length; k += 2) { fc.moveTo(pts[k] + r, pts[k + 1]); fc.arc(pts[k], pts[k + 1], r, 0, 6.2832); }
      fc.fill();
    });
  }

  // ---- 先頭：3Dアニメをドットで描く ----
  const W = 216, H = 171, COLS = 14, FRAMES = 140, FPS = 10, STILL = 126;
  const hero = document.getElementById('hero-dots');
  const hc = hero.getContext('2d');
  let px = null, sheetW = 0, cell = 0, out = null, ratio = 1, t0 = 0, visible = true;
  // ドットごとの散らばる向きと，集まる順番
  const rnd = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const a = Math.random() * 6.2832, r = 0.3 + Math.random();
    rnd[i * 3] = Math.cos(a) * r; rnd[i * 3 + 1] = Math.sin(a) * r; rnd[i * 3 + 2] = Math.random();
  }
  function sizeHero() {
    ratio = dpr();
    hero.width = Math.round(hero.clientWidth * ratio); hero.height = Math.round(hero.clientHeight * ratio);
    cell = hero.width / W;                       // 以下，先頭の絵の座標は実際の画素で数える
    out = hc.createImageData(hero.width, hero.height);
  }
  function drawHero(frame, gather, leave) {
    const box = hero.getBoundingClientRect(), buf = out.data, w = out.width, h = out.height;
    buf.fill(0);
    const ox = (frame % COLS) * W, oy = (frame / COLS | 0) * H;
    const mx = (mouse.x - box.left) * ratio, my = (mouse.y - box.top) * ratio, R = 60 * ratio;
    const alpha = 255 * (1 - leave * 0.9);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = ((oy + y) * sheetW + ox + x) * 4;
        const r = px[p], g = px[p + 1], b = px[p + 2];
        // 左右の端は点を小さくして，画面の外へ消えていくように見せる
        const edge = clamp(Math.min(x + 1, W - x) / 18, 0, 1);
        const v = clamp(Math.max(250 - r, 247 - g, 240 - b, r - 250, b - 240) / 140, 0, 1);   // 地の色（#faf7f0）からの離れ具合
        if (v < 0.05) continue;
        const i = (y * W + x) * 3;
        const k = gather >= 1 ? 1 : ease(clamp(gather * 1.8 - rnd[i + 2] * 0.8, 0, 1));
        if (k <= 0) continue;
        const spread = ((1 - k) * 110 + leave * leave * 190) * ratio;
        let cx = (x + 0.5) * cell + rnd[i] * spread, cy = (y + 0.5) * cell + rnd[i + 1] * spread;
        const dx = cx - mx, dy = cy - my, d = Math.hypot(dx, dy);
        if (d < R && d > 0) { const f = (1 - d / R) * 9 * ratio / d; cx += dx * f; cy += dy * f; }
        const s = cell * (0.2 + 0.34 * v) * (0.3 + 0.7 * k) * edge;
        // 円を画素に直接書く（図形として描くより速い）
        const x0 = Math.max(0, Math.floor(cx - s - 0.5)), x1 = Math.min(w - 1, Math.ceil(cx + s));
        const y0 = Math.max(0, Math.floor(cy - s - 0.5)), y1 = Math.min(h - 1, Math.ceil(cy + s));
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            const ex = xx + 0.5 - cx, ey = yy + 0.5 - cy;
            const a = clamp(s + 0.5 - Math.sqrt(ex * ex + ey * ey), 0, 1) * alpha, q = (yy * w + xx) * 4;
            if (a > buf[q + 3]) { buf[q] = r; buf[q + 1] = g; buf[q + 2] = b; buf[q + 3] = a; }
          }
        }
      }
    }
    hc.putImageData(out, 0, 0);
  }
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = sheetW = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    px = x.getImageData(0, 0, c.width, c.height).data;
    t0 = performance.now();
    if (still.matches) drawStill();
  };
  img.src = window.HERO_DOTS;
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(hero);

  // ---- 描画のまとめ役：動きが無いときは描き直さない ----
  let lastField = -1e9, lastKey = '';
  function loop(now) {
    if (still.matches) return;
    requestAnimationFrame(loop);
    if (now - lastField > 45) { lastField = now; drawField(now); }
    if (!px || !visible) return;
    const t = (now - t0) / 1000, gather = t / 1.8;
    const leave = clamp((scrollY - 40) / Math.min(innerHeight * 0.85, 480), 0, 1);
    const frame = Math.floor(Math.max(0, t - 1) * FPS) % FRAMES;
    const busy = gather < 1 || now - mouse.t < 120;
    const key = frame + '|' + leave.toFixed(3) + '|' + (busy ? now : '');
    if (key !== lastKey) { lastKey = key; drawHero(frame, gather, leave); }
  }
  function drawStill() { drawField(4000); if (px) drawHero(STILL, 1, 0); }
  function resize() { sizeField(); sizeHero(); lastKey = ''; lastField = -1e9; if (still.matches) drawStill(); }
  addEventListener('resize', resize);
  still.addEventListener('change', () => still.matches ? drawStill() : requestAnimationFrame(loop));
  resize();
  requestAnimationFrame(loop);

  // ---- 章ナビ・上の帯 ----
  const links = [...document.querySelectorAll('.toc a')];
  const secs = links.map(a => document.querySelector(a.hash));
  function mark() {
    document.body.classList.toggle('scrolled', scrollY > 120);
    let on = -1;
    secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.45) on = i; });
    links.forEach((a, i) => {
      a.classList.toggle('on', i === on);
      if (i === on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }
  addEventListener('scroll', mark, { passive: true });
  mark();
})();
