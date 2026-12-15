// 手法の図：攻撃者 → 攻撃用の画像 → 本手法 → 画像認識AI → （答え）→ 攻撃者 の繰り返しを，先頭のアニメと同じドットで描く
// 置き場所は HTML の .pic の位置から読むので，横並び（PC）でも2×2の輪（スマホ）でも同じコードで動く
(() => {
  const stage = document.querySelector('.stage');
  if (!stage || !window.FIG_DOTS) return;
  const cv = stage.querySelector('canvas'), c = cv.getContext('2d');
  const pics = [...stage.querySelectorAll('.pic')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const BG = [250, 247, 240], INK = '34,38,43', BLUE = '#2f64a0';

  // 再現できる乱数（図の見た目が毎回同じになる）
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ---- 1周ごとに変わるもの ----
  const CYCLE = 3.6, CELLS = 12, E = 60, P = 24, PN = 8;   // 秒，攻撃用ノイズの格子，ワシの絵の幅，防御用ノイズの幅（ドット）と格子
  const POS = [[4, 5], [31, 3], [27, 31], [6, 32], [18, 17], [33, 18], [3, 20], [20, 34]];
  const ANS = [[.82, .10, .08], [.60, .28, .12], [.73, .10, .17], [.55, .31, .14], [.78, .15, .07], [.63, .14, .23]];
  const r0 = rng(7), tone = () => [0, 0, 0].map(() => 120 + r0() * 135 | 0);
  const patch = Array.from({ length: PN * PN }, (() => { const r = rng(11); return () => [40 + r() * 170 | 0, 80 + r() * 140 | 0, 60 + r() * 150 | 0]; })());
  // 攻撃用ノイズ：1周ごとに，格子のいくつかだけを変える（少しずつ更新）
  const ROUNDS = 24, noise = [Array.from({ length: CELLS * CELLS }, tone)], changed = [new Set()];
  for (let n = 1; n < ROUNDS; n++) {
    const a = noise[n - 1].slice(), s = new Set();
    while (s.size < 12) { const k = r0() * a.length | 0; a[k] = tone(); s.add(k); }
    noise.push(a); changed.push(s);
  }

  // ---- 絵の読み込み ----
  const spr = {};
  let ready = 0, D = null, t0 = 0, visible = false, ratio = 1;
  for (const [k, f] of Object.entries(FIG_DOTS)) {
    const im = new Image();
    im.onload = () => {
      const o = document.createElement('canvas'); o.width = im.width; o.height = im.height;
      const x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      spr[k] = { ...f, sw: im.width, px: x.getImageData(0, 0, im.width, im.height).data };
      if (++ready === 3) { layout(); t0 = performance.now(); still.matches ? draw(STILL) : start(); }
    };
    im.src = f.src;
  }

  const layer = (w, h) => { const o = document.createElement('canvas'); o.width = Math.ceil(w * ratio); o.height = Math.ceil(h * ratio); const x = o.getContext('2d'); x.scale(ratio, ratio); return [o, x]; };
  const dot = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill(); };
  // 絵を1画素1ドットで描く．地の色に近い所ほど点を小さくする（印刷の網点と同じ）
  function sprite(s, f, p) {
    const [o, x] = layer(s.w * p, s.h * p);
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const q = (j * s.sw + f * s.w + i) * 4, a = s.px[q + 3];
      if (a < 90) continue;
      const col = [s.px[q], s.px[q + 1], s.px[q + 2]], v = Math.max(...col.map((u, k) => Math.abs(u - BG[k]))) / 255;
      dot(x, (i + .5) * p, (j + .5) * p, p * (.27 + .3 * clamp(v * 1.8, 0, 1)), `rgb(${col})`);
    }
    return o;
  }
  const eagles = new Map();
  function eagle(n) {                                     // n周目の攻撃用の画像
    if (eagles.has(n)) return eagles.get(n);
    if (eagles.size > 5) eagles.delete(eagles.keys().next().value);
    const s = spr.eagle, p = D.p, [o, x] = layer(E * p, E * p), m = E / CELLS;
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) {
      const q = (j * E + i) * 4, t = noise[n][(j / m | 0) * CELLS + (i / m | 0)], a = .3;
      dot(x, (i + .5) * p, (j + .5) * p, p * .53, `rgb(${[0, 1, 2].map(k => s.px[q + k] * (1 - a) + t[k] * a | 0)})`);
    }
    eagles.set(n, o); return o;
  }

  function layout() {
    ratio = Math.min(devicePixelRatio || 1, 2);
    const w = stage.clientWidth, h = stage.clientHeight, o = stage.getBoundingClientRect();
    cv.width = Math.round(w * ratio); cv.height = Math.round(h * ratio);
    if (ready < 3) return;
    const b = pics.map(e => { const r = e.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; });
    const size = Math.min(b[1].w, b[1].h), p = size / E, loop = b[2].y > b[0].y + 10;
    D = { w, h, p, b, loop, size };
    eagles.clear();
    const at = (k, sw, sh) => ({ x: b[k].x + (b[k].w - sw) / 2, y: b[k].y + (b[k].h - sh) / 2 });
    const pn = Math.min(b[0].w / spr.ninja.w, b[0].h / spr.ninja.h), pr = Math.min(b[3].w / spr.robot.w, (b[3].h - 46) / spr.robot.h);
    D.ninja = Array.from({ length: spr.ninja.n }, (_, f) => sprite(spr.ninja, f, pn)); D.nin = at(0, spr.ninja.w * pn, spr.ninja.h * pn); D.nw = spr.ninja.w * pn; D.nh = spr.ninja.h * pn;
    D.robot = sprite(spr.robot, 0, pr); D.rob = { x: b[3].x + (b[3].w - spr.robot.w * pr) / 2, y: b[3].y }; D.rw = spr.robot.w * pr; D.rh = spr.robot.h * pr;
    D.A = at(1, size, size); D.B = at(2, size, size);
    D.bar = { x: b[3].x + (b[3].w - 104) / 2, y: b[3].y + b[3].h - 36, w: 104 };
    // 防御用ノイズ（1枚だけ．どの周でも同じものを使う）
    const [po, x] = layer(P * p, P * p);
    x.fillStyle = 'rgb(250,247,240)'; x.fillRect(0, 0, P * p, P * p);
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) dot(x, (i + .5) * p, (j + .5) * p, p * .55, `rgb(${patch[(j / 3 | 0) * PN + (i / 3 | 0)]})`);
    D.patch = po;
    // 通り道
    const mid = k => ({ x: b[k].x + b[k].w / 2, y: b[k].y + b[k].h / 2 }), g = 9;
    if (!loop) {
      const y = D.A.y + size / 2, low = h - 6, end = k => pics[k].parentNode.lastElementChild.getBoundingClientRect().bottom - o.top + 7;
      D.paths = [
        [[D.nin.x + D.nw + g, y], [D.A.x - g, y]], [[D.A.x + size + g, y], [D.B.x - g, y]], [[D.B.x + size + g, y], [Math.min(D.bar.x, D.rob.x) - g, y]],
        [[mid(3).x, end(3)], [mid(3).x, low], [mid(0).x, low], [mid(0).x, end(0)]]];
    } else {
      const y1 = D.A.y + size / 2, y2 = D.B.y + size / 2;
      const l1 = pics[1].parentNode.getBoundingClientRect().bottom - o.top, l4 = pics[0].parentNode.getBoundingClientRect().bottom - o.top;
      D.paths = [[[D.nin.x + D.nw + 4, y1], [D.A.x - 5, y1]], [[mid(1).x, l1 + 5], [mid(2).x, D.B.y - 6]], [[D.B.x - 6, y2], [D.rob.x + D.rw + 5, y2]], [[mid(3).x, D.rob.y - 6], [mid(0).x, l4 + 5]]];
    }
  }
  const along = (pts, u) => {
    const L = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); let d = u * L.reduce((a, b) => a + b, 0);
    for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const k = clamp(d / L[i], 0, 1); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } d -= L[i]; }
  };
  const length = pts => pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
  function road(pts) {                                    // 点線の道と矢じり
    const n = Math.round(length(pts) / 7);
    for (let i = 0; i <= n; i++) { const [x, y] = along(pts, i / n); dot(c, x, y, 1.1, `rgba(${INK},.3)`); }
    const [a, b] = pts.slice(-2), an = Math.atan2(b[1] - a[1], b[0] - a[0]);
    c.strokeStyle = `rgba(${INK},.65)`; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath();
    for (const s of [2.5, -2.5]) { c.moveTo(b[0] + Math.cos(an + s) * 7, b[1] + Math.sin(an + s) * 7); c.lineTo(b[0], b[1]); } c.stroke();
  }
  function stream(pts, u, cols, n) {                      // 道の上を流れる光の点
    if (u <= 0 || u >= 1) return;
    for (let i = 0; i < n; i++) {
      const k = u * 1.5 - i / n * .5; if (k < 0 || k > 1) continue;
      const [x, y] = along(pts, k), a = i * 2.4; dot(c, x + Math.cos(a) * 3.2, y + Math.sin(a * 1.7) * 3.2, 1.5 + (i % 3) * .5, cols[i % cols.length]);
    }
  }
  function frameRect(x, y, s, alpha, w) { c.strokeStyle = `rgba(29,78,137,${alpha})`; c.lineWidth = w; c.setLineDash([4, 3]); c.strokeRect(x, y, s, s); c.setLineDash([]); }

  const IMG = ['#6d93bd', '#5b3a2a', '#b98f4d', '#8fb0d2', '#c9659a', '#57b7a6'], RET = [BLUE, '#7f8c99', BLUE];
  const STILL = CYCLE * 3 + 2.6;
  function draw(t) {
    if (!D) return;
    const round = Math.floor(t / CYCLE), s = t - round * CYCLE, R = k => ((round + k) % ROUNDS + ROUNDS) % ROUNDS;
    const pick = (L, k) => L[((round + k) % L.length + L.length) % L.length];
    c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, D.w, D.h);
    const put = (o, x, y) => c.drawImage(o, x, y, o.width / ratio, o.height / ratio);
    D.paths.forEach(road);
    put(D.ninja[Math.floor(t * 5) % D.ninja.length], D.nin.x, D.nin.y);
    put(D.robot, D.rob.x, D.rob.y);
    // 攻撃用の画像：0.5秒で，格子のいくつかが変わる
    const newA = s > .5; put(eagle(R(newA ? 0 : -1)), D.A.x, D.A.y);
    const q = D.p * E / CELLS, glow = newA ? 1 - smooth((s - .5) / .9) : 0;
    if (glow > 0) { c.strokeStyle = `rgba(200,60,110,${glow})`; c.lineWidth = 1.5; for (const k of changed[R(0)]) c.strokeRect(D.A.x + k % CELLS * q + 1, D.A.y + (k / CELLS | 0) * q + 1, q - 2, q - 2); }
    // 本手法：1枚の防御用ノイズが，次の位置へ動く．前の位置は枠だけ残す
    put(eagle(R(s > 1.35 ? 0 : -1)), D.B.x, D.B.y);
    const from = pick(POS, -1), to = pick(POS, 0), m = smooth((s - 1) / .6), old = pick(POS, -2), pw = P * D.p;
    const xy = a => [D.B.x + a[0] * D.p, D.B.y + a[1] * D.p];
    frameRect(...xy(old), pw, .45 * (1 - m), 1.2); frameRect(...xy(from), pw, .2 + .35 * m, 1.2);
    const [px, py] = xy([from[0] + (to[0] - from[0]) * m, from[1] + (to[1] - from[1]) * m]);
    put(D.patch, px, py); frameRect(px, py, pw, 1, 1.8);
    // 答えの棒
    const a0 = pick(ANS, -1), a1 = pick(ANS, 0), k = smooth((s - 2.1) / .5);
    a1.forEach((v, i) => {
      const y = D.bar.y + i * 13; c.fillStyle = `rgba(${INK},.1)`; c.fillRect(D.bar.x, y, D.bar.w, 8);
      c.fillStyle = i ? '#98a1ab' : BLUE; c.fillRect(D.bar.x, y, D.bar.w * (a0[i] + (v - a0[i]) * k), 8);
    });
    stream(D.paths[0], s / .7, ['#c9659a', '#57b7a6', '#7b4fae'], 9); stream(D.paths[1], (s - .75) / .7, IMG, 10);
    stream(D.paths[2], (s - 1.6) / .7, IMG, 10); stream(D.paths[3], (s - 2.5) / 1.1, RET, 12);
  }

  let on = false, last = 0;
  function loop(now) {
    if (!visible || still.matches) { on = false; return; }
    requestAnimationFrame(loop);
    if (now - last < 30) return;
    last = now; draw((now - t0) / 1000 + CYCLE * 2);
  }
  function start() { if (!on && visible && ready === 3 && !still.matches) { on = true; requestAnimationFrame(loop); } }
  new IntersectionObserver(e => { visible = e[0].isIntersecting; start(); }, { rootMargin: '80px' }).observe(stage);
  new ResizeObserver(() => { layout(); if (D) draw(still.matches ? STILL : (performance.now() - t0) / 1000 + CYCLE * 2); }).observe(stage);
  still.addEventListener('change', () => { if (still.matches) draw(STILL); else start(); });
})();
