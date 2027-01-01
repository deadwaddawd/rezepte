// Testmodus: dieselbe Erkennung wie beim Aufnehmen, aber auf Beispielbildern und mit allen Zwischenergebnissen. Speichert keine Rezepte.
const Dev = (() => {
  const V = /v=(\d+)/.exec(document.currentScript?.src)?.[1] || '?';
  const KEY = 'testlauf', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let res = load(), set = null, busy = false, own = null, K;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(res).filter(([k]) => k !== 'eigenes')))); } catch {} };
  const SAME = { gr: 'g', gramm: 'g', ltr: 'liter', l: 'liter', essl: 'essloeffel', el: 'essloeffel', tl: 'teeloeffel', p: 'paeckchen', pck: 'paeckchen', paeck: 'paeckchen', min: 'minuten', std: 'stunden', u: 'und' };
  const FR = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' }, words = s => String(s).toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/(?<![a-z])(gr|gramm|ltr|l|essl|el|tl|p|pck|paeck|min|std|u)(?![a-z])/g, w => SAME[w]).replace(/[½¼¾⅓⅔⅛]/g, c => ' ' + FR[c]).match(/[a-zà-ÿ0-9]+/g) || [];
  // Anteil der Wörter und Mengen vom Blatt, die auch im Ergebnis stehen (Reihenfolge zählt nicht)
  function score(truth, got) {
    const a = words(truth), n = {}; if (!a.length) return null; for (const w of words(got)) n[w] = (n[w] || 0) + 1;
    return Math.round(a.filter(w => n[w] && n[w]--).length / a.length * 100);
  }
  // Mengen, Zeiten und Temperaturen müssen auch nach dem Korrigieren stimmen
  const nums = s => String(s).replace(/(\d?)\s*([½¼¾⅓⅔⅛])/g, (m, a, c) => (a ? a + ' ' : '') + FR[c]).match(/\d+\s+\d\/\d|\d+\/\d+|\d+(?:[.,]\d+)?/g) || [];
  function amounts(truth, got) {
    const n = {}, a = nums(truth); for (const w of nums(got)) n[w] = (n[w] || 0) + 1;
    const miss = a.filter(w => !(n[w] && n[w]--)); return { all: a.length, miss };
  }
  // Die KI darf korrigieren. Darum zählt, was näher liegt: der Wortlaut oder die Fassung, die herauskommen soll
  const rate = (item, t) => { const c = Rezept.clean(t); return item.truth ? { hit: Math.max(score(item.truth, c), item.soll ? score(item.soll, c) : 0), num: amounts(item.truth, c) } : { hit: null }; };
  const text = p => [p.title, p.ingredients, p.steps].filter(Boolean).join('\n\n');
  const pack = (item, t, p, boxes, n) => ({ text: text(p), spots: Rezept.spots(p).map(s => ({ t: s.text, b: boxes[s.n] || null, w: n?.notes?.[s.n] })), ...rate(item, text(p)), sec: +((performance.now() - t) / 1000).toFixed(1), ...n, notes: undefined });
  async function run(item, blob) {
    const r = { when: Date.now(), v: V }; let t = performance.now();
    const shot = await Scan.load(blob), box = Scan.paper(shot), cut = Scan.crop(shot, box), jpg = await Scan.jpeg(cut); r.box = box;
    try { const o = await Scan.read(cut, () => {}), p = Rezept.parse(o.rows); r.sure = Math.round(o.sure); const bx = Rezept.place(p, o.list, 1); r.browser = pack(item, t, p, bx); } catch (e) { r.browser = { error: String(e.message || e) }; }
    const ai = K.reader();
    if (ai) { t = performance.now(); try { const a = await ai(K.TASK + K.PLACES, { images: jpg }), q = Rezept.answer(a.text, 1); r.ai = pack(item, t, q.p, q.boxes, { model: a.model || K.aiName, raw: a.text, notes: q.notes, missed: a.missed }); if (a.lite) { const l = Rezept.answer(a.lite.text, 1); r.lite = pack(item, t, l.p, l.boxes, { model: a.lite.model, raw: a.lite.text, notes: l.notes, sec: null }); } } catch (e) { r.ai = { error: K.why(e) }; } }
    return r;
  }
  const NAME = { 'gemini-3.5-flash-lite': 'Flash-Lite', 'gemini-3.8-flash': '3.8 Flash', 'gemini-3.6-flash': '3.6 Flash' }, nm = x => NAME[x?.model] || K.aiName;
  const pct = v => v == null ? '' : `${v} % der Wörter richtig`;
  const way = r => r.sure >= K.sureFrom() ? 'Browser' : r.ai ? K.aiName + (r.ai.error ? '' : ' ' + nm(r.ai)) : 'niemandem, es fehlt ein Schlüssel';
  const part = (name, x, it) => !x ? '' : `<section class="sec"><h2>${K.esc(name)}</h2>${x.error ? `<p>${K.esc(x.error)}</p>` : `<p>${[x.hit != null && pct(x.hit), x.num && (x.num.miss.length ? `${x.num.all - x.num.miss.length} von ${x.num.all} Zahlen richtig (fehlt: ${x.num.miss.join(', ')})` : 'alle Zahlen richtig'), x.sec != null && x.sec + ' Sekunden', x.spots.length + (x.spots.length === 1 ? ' unsichere Stelle' : ' unsichere Stellen')].filter(Boolean).map(K.esc).join(', ')}</p>${x.missed ? '<p>Das Rezept war schwierig, aber die bessere KI hat nicht geantwortet. Darum gilt das Ergebnis von Flash-Lite.</p>' : ''}<div class="shotbox" data-i="${K.esc(it)}"><img alt="Testbild mit markierten Stellen">${x.spots.filter(s => s.b).map(s => `<i style="top:${s.b[0] * 100}%;left:${s.b[1] * 100}%;height:${(s.b[2] - s.b[0]) * 100}%;width:${(s.b[3] - s.b[1]) * 100}%"></i>`).join('')}</div><pre>${K.html(x.text)}</pre>${x.spots.some(s => s.w) ? `<ul class="whys">${x.spots.filter(s => s.w).map(s => `<li><b>${K.esc(s.t)}:</b> ${K.esc(s.w)}</li>`).join('')}</ul>` : ''}${x.raw ? `<details><summary>Rohe Antwort</summary><pre>${K.esc(x.raw)}</pre></details>` : ''}`}</section>`;
  const blobOf = async it => it.id === 'eigenes' ? own : (await fetch('test/' + it.file)).blob();
  async function cutUrl(it, box) { const c = Scan.crop(await Scan.load(await blobOf(it)), box); return URL.createObjectURL(await Scan.jpeg(c, 1000)); }
  const all = () => own ? [{ id: 'eigenes', title: 'Eigenes Foto' }, ...set] : set;
  const line = r => !r ? 'Noch nicht getestet' : `Browser: ${r.browser.error ? 'Fehler' : r.browser.hit != null ? r.browser.hit + ' %' : 'gelesen'}${[r.lite, r.ai, r.cmp].filter(Boolean).map(x => `, ${nm(x)}: ${x.error ? 'Fehler' + (/\(Google meldet: (.*)\)/.exec(x.error)?.[1].replace(/^/, ' ') || '') : x.hit != null ? x.hit + ' %' + (x.num?.miss.length && x !== r.browser ? `, ${x.num.miss.length} ${x.num.miss.length === 1 ? 'Zahl' : 'Zahlen'} falsch` : '') : 'gelesen'}${x.error || !x.spots.length ? '' : ` (${x.spots.length} unsicher)`}${x.missed ? ', bessere KI: Fehler ' + x.missed : ''}`).join('')}`;
  async function list(app) {
    if (!set) { try { set = await (await fetch('test/liste.json?v=3')).json(); } catch { set = []; }
      // Gespeicherte Ergebnisse neu bewerten, falls sich die Zählweise geändert hat
      for (const i of set) for (const x of Object.values(res[i.id] || {})) if (x?.text && i.truth) Object.assign(x, rate(i, x.text)); }
    const key = !!K.reader();
    app.innerHTML = `<div class="wrap page"><div class="top"><button class="link" id="b">Zurück</button></div><h1>Testmodus</h1><p>Hier siehst du, wie gut die App echte Handschriften liest. Gespeichert wird dabei kein Rezept.</p>
    ${key ? `<p>Jeder Test verbraucht eine Anfrage bei ${K.esc(K.aiName)}, schwierige Rezepte eine zweite bei der besseren KI.</p>` : '<p class="note">Ohne Gemini-Schlüssel testet die App nur die Texterkennung im Browser. <button class="link" id="k">Schlüssel eintragen</button></p>'}
    <ul class="list tests">${all().map(i => `<li><button data-i="${K.esc(i.id)}">${i.file ? `<img src="test/${K.esc(i.file)}" alt="" loading="lazy">` : ''}<span><b>${K.esc(i.title)}</b><small id="s-${K.esc(i.id)}">${K.esc(line(res[i.id]))}</small></span></button></li>`).join('')}</ul>
    <button class="link" id="mine">Eigenes Foto testen</button>${Object.keys(res).length ? '<br><button class="link" id="copy">Ergebnisse kopieren</button>' : ''}<input id="mf" type="file" accept="image/*" hidden><p class="meta">Version ${V}</p></div>
    ${set.length ? `<div class="bar"><div><button class="main" id="run">Alle ${set.length} testen</button></div></div>` : ''}`;
    const q = s => app.querySelector(s); q('#b').onclick = () => K.go('einstellungen'); if (q('#k')) q('#k').onclick = () => K.go('einstellungen');
    for (const b of app.querySelectorAll('[data-i]')) b.onclick = () => one(app, all().find(i => i.id === b.dataset.i));
    q('#mine').onclick = () => q('#mf').click(); q('#mf').onchange = e => { if (!e.target.files[0]) return; own = e.target.files[0]; delete res.eigenes; one(app, all()[0]); };
    if (q('#copy')) q('#copy').onclick = () => navigator.clipboard.writeText(report()).then(() => K.toast('Ergebnisse kopiert.'), () => K.toast('Kopieren hat nicht geklappt.'));
    if (q('#run')) q('#run').onclick = async e => {
      if (busy) return; busy = true; e.target.disabled = true; let n = 0;
      for (const i of set) {
        // Die Gratisstufe erlaubt nur wenige Anfragen pro Minute, beim besseren Modell rund fünf
        if (n && K.reader()) { const last = res[set[n - 1].id]?.ai, ms = last && !last.lite && !last.missed && !last.error ? 5000 : 13000; for (let t = ms / 1000; t > 0 && location.hash === '#test'; t--) { e.target.textContent = `Weiter in ${t} Sekunden`; await new Promise(ok => setTimeout(ok, Dev.tick)); } }
        if (location.hash !== '#test') break; e.target.textContent = `Bild ${++n} von ${set.length} …`; const s = q('#s-' + i.id); if (s) s.textContent = 'Wird gelesen …'; try { res[i.id] = await run(i, await blobOf(i)); keep(); if (s) s.textContent = line(res[i.id]); } catch (x) { console.error(x); if (s) s.textContent = 'Bild nicht lesbar'; } }
      busy = false; if (location.hash === '#test' && q('#run')) list(app);
    };
  }
  async function one(app, it, again) {
    if (busy) return;
    if (!res[it.id] || again) { busy = true; app.innerHTML = '<div class="wrap wait"><h2 role="status">Das Bild wird getestet …</h2><progress></progress></div>'; try { res[it.id] = await run(it, await blobOf(it)); keep(); } catch (e) { console.error(e); busy = false; K.toast('Dieses Bild lässt sich nicht testen.'); return list(app); } busy = false; if (location.hash !== '#test') return; }
    const r = res[it.id];
    app.innerHTML = `<div class="wrap page"><div class="top"><button class="link" id="b">Alle Tests</button></div><h1>${K.esc(it.title)}</h1><p>Sicherheit der Browser-Erkennung: ${r.sure ?? 0} von 100. Beim Aufnehmen käme das Ergebnis von: <b>${K.esc(way(r))}</b>.</p>
    ${r.ai && NAME[r.ai.model] === 'Flash-Lite' && !r.cmp && K.reader() ? '<button class="second" id="cmp">Mit besserer KI vergleichen</button>' : ''}${part('Vergleich mit ' + nm(r.cmp), r.cmp, it.id)}
    ${part(r.ai?.error ? K.aiName : 'Ergebnis von ' + nm(r.ai), r.ai, it.id)}${part('Erster Versuch von ' + nm(r.lite), r.lite, it.id)}${part('Texterkennung im Browser', r.browser, it.id)}${it.truth ? `<section class="sec"><h2>So steht es auf dem Blatt</h2><pre>${K.esc(it.truth)}</pre></section>` : ''}
    ${it.credit ? `<p class="meta">Bild: ${K.esc(it.credit)}${/^https:\/\//.test(it.source) ? ` <a class="link" href="${K.esc(it.source)}" target="_blank" rel="noopener">Quelle</a>` : ''}</p>` : ''}</div><div class="bar"><div><button class="main" id="again">Noch mal testen</button></div></div>`;
    scrollTo(0, 0); app.querySelector('#b').onclick = () => list(app); app.querySelector('#again').onclick = () => one(app, it, true);
    const c = app.querySelector('#cmp'); if (c) c.onclick = async () => {
      if (busy) return; busy = true; c.disabled = true; c.textContent = 'Die bessere KI liest …'; const t = performance.now();
      try {
        const jpg = await Scan.jpeg(Scan.crop(await Scan.load(await blobOf(it)), r.box)), a = await K.reader()(K.TASK + K.PLACES, { images: jpg, best: true, strict: true });
        const q = Rezept.answer(a.text, 1); r.cmp = pack(it, t, q.p, q.boxes, { model: a.model, raw: a.text, notes: q.notes }); keep();
      } catch (e) { console.error(e); K.toast(K.why(e)); }
      busy = false; if (location.hash === '#test' && c.isConnected) one(app, it);
    };
    cutUrl(it, r.box).then(u => { for (const i of app.querySelectorAll('.shotbox img')) i.src = u; }, () => {});
  }
  // Zum Weitergeben, ohne Schlüssel
  const report = () => all().filter(i => res[i.id]).map(i => { const r = res[i.id], f = (n, x) => !x ? '' : `${n}: ${x.error || `${x.hit ?? '?'} %${x.num?.miss.length ? `, Zahlen fehlen: ${x.num.miss.join(', ')}` : ''} | unsicher: ${x.spots.map(s => s.t + (s.b ? '' : ' (ohne Ort)') + (s.w ? ` [${s.w}]` : '')).join(', ') || 'nichts'}\n${Rezept.clean(x.text)}`}`; return `## ${i.title}\nVersion ${r.v || 'vor 7'}, Sicherheit ${r.sure}\n${r.lite ? f(nm(r.lite) + ', als schwierig erkannt', r.lite) + '\n\n' : ''}${f(nm(r.ai) + (r.ai?.missed ? `, bessere KI nicht erreichbar: ${r.ai.missed}` : ''), r.ai)}\n\n${r.cmp ? f('Vergleich ' + nm(r.cmp), r.cmp) + '\n\n' : ''}${f('Browser', r.browser)}`; }).join('\n\n');
  return { tick: 1000, show(app, tools) { K = tools; return list(app); }, score, amounts, run };
})();
