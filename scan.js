// Foto vorbereiten und Text direkt im Browser erkennen (Tesseract). Das Foto geht an keinen Erkennungsdienst.
const Scan = (() => {
  async function load(file) {
    const url = URL.createObjectURL(file), img = new Image();
    try { img.src = url; await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    const f = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas(img.naturalWidth * f, img.naturalHeight * f);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
  function rotate(c) {
    const o = canvas(c.height, c.width), x = o.getContext('2d');
    x.translate(o.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0); return o;
  }
  function crop(c, r) {
    const o = canvas(c.width * r.w, c.height * r.h);
    o.getContext('2d').drawImage(c, c.width * r.x, c.height * r.y, o.width, o.height, 0, 0, o.width, o.height); return o;
  }
  const jpeg = (c, max = 1600) => new Promise(ok => {
    const f = Math.min(1, max / Math.max(c.width, c.height)), o = canvas(c.width * f, c.height * f);
    o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); o.toBlob(ok, 'image/jpeg', .82);
  });
  // Schatten und Papierfarbe herausrechnen: jedes Pixel durch die helle Umgebung teilen
  function clean(src) {
    const f = Math.min(2, 2200 / Math.max(src.width, src.height)), c = canvas(src.width * f, src.height * f), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data, B = 32, W = Math.ceil(c.width / B), H = Math.ceil(c.height / B), bg = new Float32Array(W * H);
    const g = new Uint8Array(c.width * c.height);
    for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    for (let by = 0; by < H; by++) for (let bx = 0; bx < W; bx++) {
      const a = []; for (let y = by * B; y < Math.min(c.height, by * B + B); y += 3) for (let q = bx * B; q < Math.min(c.width, bx * B + B); q += 3) a.push(g[y * c.width + q]);
      a.sort((m, n) => m - n); bg[by * W + bx] = a[Math.floor(a.length * .85)] || 255;
    }
    const sm = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { let s = 0, n = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const yy = y + v, xx = q + u; if (yy >= 0 && yy < H && xx >= 0 && xx < W) { s += bg[yy * W + xx]; n++; } } sm[y * W + q] = s / n; }
    for (let y = 0; y < c.height; y++) {
      const fy = Math.max(0, Math.min(H - 1, y / B - .5)), y0 = fy | 0, y1 = Math.min(H - 1, y0 + 1), ty = fy - y0;
      for (let q = 0; q < c.width; q++) {
        const fx = Math.max(0, Math.min(W - 1, q / B - .5)), x0 = fx | 0, x1 = Math.min(W - 1, x0 + 1), tx = fx - x0;
        const b = (sm[y0 * W + x0] * (1 - tx) + sm[y0 * W + x1] * tx) * (1 - ty) + (sm[y1 * W + x0] * (1 - tx) + sm[y1 * W + x1] * tx) * ty;
        const i = y * c.width + q, v = Math.min(255, g[i] / Math.max(b, 40) * 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      }
    }
    x.putImageData(im, 0, 0); return c;
  }
  // Kochbuchseiten haben oft Zutaten links und Zubereitung rechts: Spalten an der leeren Gasse trennen
  const med = a => a.sort((x, y) => x - y)[a.length >> 1] || 0;
  function columns(lines) {
    lines = lines.filter(l => l.length).sort((a, b) => mid(a) - mid(b));
    const H = med(lines.flatMap(l => l.map(w => w.y1 - w.y0))), xs = new Set();
    for (const l of lines) { const s = [...l].sort((a, b) => a.x0 - b.x0); s.forEach((w, i) => { if (i && w.x0 - s[i - 1].x1 > H * .9) xs.add(Math.round((w.x0 + s[i - 1].x1) / 2)); xs.add(Math.round(w.x0 - H * .6)); }); }
    let best = null;
    for (const x of xs) {
      let from = 0;
      for (let i = 0; i <= lines.length; i++) {
        if (i < lines.length && !lines[i].some(w => w.x0 < x + H * .25 && w.x1 > x - H * .25)) continue;
        const run = lines.slice(from, i), L = run.map(l => l.filter(w => w.x1 <= x)).filter(l => l.length), R = run.map(l => l.filter(w => w.x0 >= x)).filter(l => l.length);
        // linke Spalte nur aus Mengen („250 g“) ist keine eigene Spalte
        const letters = a => med(a.map(l => l.map(w => w.t).join('').replace(/[^A-Za-zÄÖÜäöüß]/g, '').length));
        const top = a => Math.min(...a.map(l => l[0].y0)), low = a => Math.max(...a.map(l => l[0].y1));
        if (L.length > 3 && R.length > 3 && letters(L) > 4 && letters(R) > 4) {
          const both = Math.min(low(L), low(R)) - Math.max(top(L), top(R)), score = Math.min(L.length, R.length);
          if (both > H * 4 && (!best || score > best.score)) best = { score, from, i, L, R };
        }
        from = i + 1;
      }
    }
    return best ? [...columns(lines.slice(0, best.from)), ...flat(best.L), ...flat(best.R), ...columns(lines.slice(best.i))] : flat(lines);
  }
  const mid = l => l.reduce((s, w) => s + w.y0 + w.y1, 0) / l.length / 2;
  const flat = ls => ls.map((l, i) => {
    const h = med(l.filter(w => w.t.length > 2).map(w => w.y1 - w.y0)), up = i && mid(l) - mid(ls[i - 1]);
    const ws = [...l].sort((a, b) => a.x0 - b.x0);
    return { t: ws.map(w => w.t).join(' '), ws, h, p: !i || up > 2.1 * (h || 20) };
  });
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Nicht geladen: ' + src)); }; document.head.append(s); });
  let engine, report = () => {};
  function start() {
    return engine ||= (async () => {
      if (!window.Tesseract) await script('ocr/tesseract.min.js');
      if (!window.OCR_DEU) await script('ocr/deu.js');
      const data = Uint8Array.from(atob(OCR_DEU), c => c.charCodeAt(0)), at = p => new URL(p, document.baseURI).href;
      // worker.min.js ist an einer Stelle angepasst (l.data -> l.code), sonst startet tesseract.js 6.0.1 nicht mit mitgelieferter Sprache
      let stop; const broken = new Promise((_, no) => { stop = no; setTimeout(no, 60000, new Error('Texterkennung startet nicht')); }); broken.catch(() => {});
      const w = await Promise.race([broken, Tesseract.createWorker([{ code: 'deu', data }], 1, { errorHandler: stop, workerPath: at('ocr/worker.min.js'), corePath: at('ocr'), cacheMethod: 'none', logger: m => m.status === 'recognizing text' && report(m.progress) })]);
      return w;
    })().catch(e => { engine = null; throw e; });
  }
  async function read(c, onProgress) {
    report = onProgress;
    const w = await start();
    await w.setParameters({ tessedit_pageseg_mode: '3' });
    const page = clean(c);
    const { data } = await w.recognize(page, {}, { text: true, blocks: true });
    const rows = columns((data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.confidence >= 30).map(l => l.words.map(w => ({ t: w.text, c: w.confidence, ...w.bbox }))));
    const all = rows.flatMap(r => r.ws), list = [], W = page.width, H = page.height;
    for (const r of rows) r.ws.forEach((w, i) => {
      if (w.c >= 62 || !/[A-Za-zÄÖÜäöüß0-9]/.test(w.t)) return;
      const last = list[list.length - 1];
      if (last && last.row === r && last.to === i - 1) { last.t += ' ' + w.t; last.to = i; last.r = r.ws[i + 1]?.t; last.box = [Math.min(last.box[0], w.y0 / H), last.box[1], Math.max(last.box[2], w.y1 / H), w.x1 / W]; return; }
      list.push({ row: r, to: i, t: w.t, l: r.ws[i - 1]?.t, r: r.ws[i + 1]?.t, box: [w.y0 / H, w.x0 / W, w.y1 / H, w.x1 / W] });
    });
    // Mittlere Sicherheit, lange Wörter zählen mehr. Handschrift liegt deutlich unter Druck
    const len = all.reduce((s, w) => s + w.t.length, 0), sure = len ? all.reduce((s, w) => s + w.c * w.t.length, 0) / len : 0;
    return { rows, list: list.map(({ row, to, ...u }) => u), sure, words: all.length };
  }
  // Heller Zettel auf dunklerem Grund: größte helle Fläche suchen und ihren Rahmen vorschlagen
  function paper(c) {
    const f = 160 / Math.max(c.width, c.height), s = canvas(c.width * f, c.height * f), W = s.width, H = s.height, x = s.getContext('2d'); x.drawImage(c, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H), hist = new Array(256).fill(0), whole = { x: 0, y: 0, w: 1, h: 1 };
    for (let i = 0; i < g.length; i++) { g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; hist[g[i]]++; }
    let sum = 0, sb = 0, wb = 0, top = 0, cut = 128; hist.forEach((n, i) => { sum += n * i; });
    for (let t = 0; t < 256; t++) { wb += hist[t]; const wf = g.length - wb; if (!wb || !wf) continue; sb += t * hist[t]; const v = wb * wf * (sb / wb - (sum - sb) / wf) ** 2; if (v > top) { top = v; cut = t; } }
    let edge = 0, dark = 0; for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) if (!y || !q || y === H - 1 || q === W - 1) { edge++; if (g[y * W + q] <= cut) dark++; }
    if (dark / edge < .45) return whole;
    const seen = new Uint8Array(W * H); let best = null;
    for (let i = 0; i < g.length; i++) {
      if (seen[i] || g[i] <= cut) continue; const st = [i], b = { n: 0, l: W, r: 0, t: H, u: 0 }; seen[i] = 1;
      while (st.length) { const k = st.pop(), q = k % W, y = (k - q) / W; b.n++; b.l = Math.min(b.l, q); b.r = Math.max(b.r, q); b.t = Math.min(b.t, y); b.u = Math.max(b.u, y);
        for (const [m, ok] of [[k - 1, q > 0], [k + 1, q < W - 1], [k - W, y > 0], [k + W, y < H - 1]]) if (ok && !seen[m] && g[m] > cut) { seen[m] = 1; st.push(m); } }
      if (!best || b.n > best.n) best = b;
    }
    if (!best) return whole; const w = best.r - best.l + 1, h = best.u - best.t + 1;
    if (w * h < W * H * .15 || best.n < w * h * .55) return whole;
    const l = Math.max(0, best.l / W - .01), t = Math.max(0, best.t / H - .01); return { x: l, y: t, w: Math.min(1 - l, w / W + .02), h: Math.min(1 - t, h / H + .02) };
  }
  return { load, paper, rotate, crop, jpeg, read, start };
})();
