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
    return { t: [...l].sort((a, b) => a.x0 - b.x0).map(w => w.t).join(' '), h, p: !i || up > 2.1 * (h || 20) };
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
    const { data } = await w.recognize(clean(c), {}, { text: true, blocks: true });
    const rows = columns((data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.confidence >= 30).map(l => l.words.map(w => ({ t: w.text, ...w.bbox }))));
    return { rows, text: rows.map(r => (r.p ? '\n' : '') + r.t.trim()).join('\n').trim(), confidence: data.confidence };
  }
  return { load, rotate, crop, jpeg, read, start };
})();
