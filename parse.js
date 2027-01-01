// Zerlegt erkannten Text in Titel, Zutaten und Schritte. Keine KI, nur Regeln.
(function (root) {
  const NUM = '(?:\\d+\\s+\\d\\s*/\\s*\\d|\\d+\\s*/\\s*\\d+|\\d*\\s*[½¼¾⅓⅔⅛]|\\d+(?:[.,]\\d+)?)';
  const UNIT = '(?:k?g|mg|m?l|cl|dl|liter|gramm|kilo|el|tl|msp|essl(?:öffel)?|teel(?:öffel)?|esslöffel|teelöffel|prisen?|pck|pkt|pck|päckchen|packungen?|pkg|becher|tassen?|dosen?|gläser|glas|bund|zweige?|zehen?|scheiben?|stück|stk|stangen?|blatt|blätter|handvoll|tropfen|würfel|rollen?|cm)';
  const ING = new RegExp('^(?:ca\\.?\\s*)?' + NUM + '(?:\\s*[-–]\\s*' + NUM + ')?\\s*(?:' + UNIT + '\\b\\.?)?\\s*\\(?[A-Za-zÄÖÜäöüß]', 'i');
  const LOOSE = /^(etwas|einige?|ein paar|eine? (prise|handvoll|bund|schuss|spritzer|messerspitze)|prise|salz|pfeffer|zucker|mehl|butter|öl|olivenöl)\b/i;
  const H_ING = /^(die\s+)?(zutaten|das brauchst du|du brauchst|man nehme)(?![a-zäöüß])/i;
  const H_STEP = /^(die\s+)?(zubereitung|anleitung|so geht['’´]?s|und so geht|vorbereitung|arbeitsschritte)(?![a-zäöüß])/i;
  const STEPNO = /^(schritt\s*)?\d{1,2}\s*[.):]\s+(?=\S)/i;
  const PORT = /(\d{1,3})(?:\s*[-–]\s*\d+)?\s*(personen|portionen|portion|pers\b|stück|stücke)/i;
  const TIME = /(\d+(?:[.,]\d+)?\s*(?:std|stunden?|h)\b\.?(?:\s*(?:und\s*)?\d+\s*min(?:uten)?\b)?|\d+(?:\s*[-–]\s*\d+)?\s*min(?:uten)?\b)/i;
  const META = /(zeit|dauer|portion|personen|pers\.|kcal|schwierig|backofen:|ergibt)/i;
  const bullet = s => fix(s.replace(/^[\s•·●▪◦*»«>~_|=°—–-]+(?=\S)/, '').trim());
  // typische Lesefehler bei Mengen
  const fix = s => s.replace(/^(\d*)\s*(?:%|Y[2z]|V[2z])\s+(?=[A-Za-zÄÖÜ])/, '$1½ ').replace(/^(\d+)\s*(?:mil|mi|m1)\s+(?=[A-ZÄÖÜ])/, '$1 ml ')
    .replace(/^([1-9])[1lI|]\s+(?=\S*\s?\S*(?:brühe|milch|wasser|sahne|wein|saft|fond|öl)(?![a-zäöüß]))/i, '$1 l ');
  const isIng = s => s.length < 70 && !STEPNO.test(s) && !/\b(minuten|min\.|grad|°)/i.test(s) && (ING.test(s) || (LOOSE.test(s) && s.length < 40 && !/[.!]$/.test(s)));
  const isText = s => s.length > 48 || /[a-zäöüß]{2,}[.!]$/.test(s) && s.split(' ').length > 3;

  // rows: [{t:Text, h:Zeilenhöhe oder 0, p:true wenn neuer Absatz}]
  function parse(rows) {
    if (typeof rows === 'string') {
      let gap = false; const out = [];
      for (let l of rows.split(/\r?\n/)) { l = l.replace(/[*#`]+/g, '').replace(/^\s*(name|titel|rezept)\s*:\s*/i, ''); if (!l.trim()) { gap = true; continue; } out.push({ t: l, h: 0, p: gap }); gap = false; }
      rows = out;
    }
    rows = rows.map(r => ({ ...r, t: r.t.replace(/\s+/g, ' ').trim() }))
      .filter(r => (r.t.match(/[A-Za-zÄÖÜäöüß0-9½¼¾]/g) || []).length >= 2);
    const res = { title: '', servings: '', time: '', ingredients: [], steps: [] };
    if (!rows.length) return { ...res, ingredients: '', steps: '' };

    // Titel: größte Schrift vor der ersten Überschrift oder Zutat, sonst die erste Zeile
    let end = rows.findIndex(r => H_ING.test(r.t) || H_STEP.test(r.t) || isIng(bullet(r.t)) || STEPNO.test(r.t));
    if (end < 0) end = Math.min(rows.length, 4);
    const head = rows.slice(0, end).map((r, i) => ({ ...r, i })).filter(r => r.t.length < 70 && !(META.test(r.t) && /\d/.test(r.t)) && /[A-Za-zÄÖÜäöü]{3}/.test(r.t));
    const used = new Set();
    if (head.length) {
      const max = Math.max(...head.map(r => r.h));
      let k = max ? head.findIndex(r => r.h === max) : 0;
      while (max && k > 0 && head[k - 1].h >= max * .8 && head[k - 1].i === head[k].i - 1) k--;
      const parts = [head[k]];
      while (max && head[k + 1] && head[k + 1].h >= max * .8 && head[k + 1].i === head[k].i + 1) parts.push(head[++k]);
      res.title = parts.map(r => r.t).join(' ').replace(/-\s(?=[a-zäöü])/g, '').replace(/[\s:.,;|]+$/, '');
      if (/^[^a-zäöüß]+$/.test(res.title)) res.title = res.title.toLowerCase().replace(/(^|[\s-])([a-zäöü])/g, m => m.toUpperCase());
      parts.forEach(r => used.add(r.i));
    }

    let mode = '';
    rows.forEach((r, i) => {
      if (used.has(i)) return;
      let s = r.t;
      if (!res.servings && mode !== 'step') { const m = s.match(PORT); if (m) res.servings = m[1]; }
      if (!res.time && mode !== 'step') { const m = s.match(TIME); if (m && (META.test(s) || s.length < 28)) res.time = m[1].trim(); }
      if (H_ING.test(s)) {
        mode = 'ing';
        s = s.replace(H_ING, '').replace(/^[^:]*:\s*/, '').trim();
        if (isIng(s)) res.ingredients.push(...s.split(/,\s+/)); return;
      }
      if (H_STEP.test(s)) {
        mode = 'step';
        s = s.replace(H_STEP, '').replace(/^\s*[:.-]\s*/, '').trim();
        if (isText(s)) addStep(s, true); return;
      }
      if (mode !== 'step' && META.test(s) && (PORT.test(s) || TIME.test(s)) && s.length < 60) return;
      const b = bullet(s);
      if (mode === 'ing') {
        if (STEPNO.test(s) || (isText(s) && !isIng(b))) { mode = 'step'; addStep(s, true); return; }
        const last = res.ingredients.length - 1;
        if (last >= 0 && /([,(-]|\s(in|und|oder|mit|zum|für))$/.test(res.ingredients[last]) && !isIng(b)) res.ingredients[last] = glue(res.ingredients[last], b);
        else res.ingredients.push(b);
        return;
      }
      if (mode === 'step') { addStep(s, r.p); return; }
      if (isIng(b)) res.ingredients.push(b); else if (res.ingredients.length || isText(s)) addStep(s, r.p);
      else if (STEPNO.test(s)) addStep(s, true); else addStep(s, true);
    });
    function glue(a, b) { return /[a-zäöüß]-$/.test(a) && /^[a-zäöüß]/.test(b) && !/^(und|oder)\b/.test(b) ? a.slice(0, -1) + b : a + ' ' + b; }
    function addStep(s, fresh) {
      const n = res.steps.length, no = STEPNO.test(s);
      s = s.replace(STEPNO, '').trim();
      if (!s) return;
      if (!n || no || (fresh && /[.!?:]["“)]?$/.test(res.steps[n - 1]))) res.steps.push(s);
      else res.steps[n - 1] = glue(res.steps[n - 1], s);
    }
    return { ...res, ingredients: res.ingredients.join('\n'), steps: res.steps.join('\n\n') };
  }

  const FR = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
  function val(s) {
    s = s.trim(); let m;
    if (m = s.match(/^(\d+)\s+(\d)\s*\/\s*(\d)$/)) return +m[1] + m[2] / m[3];
    if (m = s.match(/^(\d+)\s*\/\s*(\d+)$/)) return m[1] / m[2];
    if (m = s.match(/^(\d*)\s*([½¼¾⅓⅔⅛])$/)) return +(m[1] || 0) + FR[m[2]];
    return parseFloat(s.replace(',', '.'));
  }
  function fmt(n) {
    if (n >= 20) return String(Math.round(n));
    const w = Math.floor(n + .02), r = n - w;
    if (Math.abs(r) < .03) return String(w);
    for (const k in FR) if (Math.abs(r - FR[k]) < .03) return (w || '') + k;
    return String(Math.round(n * 10) / 10 || Math.round(n * 100) / 100).replace('.', ',');
  }
  const LEAD = new RegExp('^(ca\\.?\\s*)?(' + NUM + ')(?:(\\s*[-–]\\s*)(' + NUM + '))?(?![\\d.,]*\\s*%)', 'i');
  function scale(line, f) {
    if (f === 1) return line;
    return line.replace(LEAD, (_, ca, a, dash, b) => (ca || '') + fmt(val(a) * f) + (b ? dash + fmt(val(b) * f) : ''));
  }

  // ---------- Unsichere Stellen. Im Text stehen sie zwischen unsichtbaren Zeichen: Anfang, Nummer, Wort, Ende
  const A = '\uE000', Z = '\uE001', chr = n => String.fromCharCode(0xE100 + n), SPOT = /\uE000([\uE100-\uE1FF])([^\uE000\uE001]*)\uE001/g;
  const clean = s => String(s || '').replace(/\uE000[\uE100-\uE1FF]|[\uE000\uE001]/g, '');
  const FIELDS = ['title', 'ingredients', 'steps'];
  function spots(r) {
    const out = [];
    for (const f of FIELDS) for (const m of String(r[f] || '').matchAll(SPOT)) {
      const from = r[f].lastIndexOf('\n', m.index) + 1; let to = r[f].indexOf('\n', m.index); if (to < 0) to = r[f].length;
      out.push({ n: m[1].charCodeAt(0) - 0xE100, f, text: m[2], before: clean(r[f].slice(from, m.index)), after: clean(r[f].slice(m.index + m[0].length, to)) });
    }
    return out;
  }
  const settle = (r, n, text) => { for (const f of FIELDS) r[f] = String(r[f] || '').replace(SPOT, (m, c) => c === chr(n) ? text : m); };
  // list: [{t: Wort, l: Wort davor, r: Wort danach, box}]. Sucht jede Stelle im fertig zerlegten Rezept wieder
  function place(p, list, first) {
    const kept = {}; let n = first;
    const word = /[A-Za-zÄÖÜäöüß0-9½¼¾⅓⅔⅛]/;
    for (const u of list) {
      if (!u.t || n > 254) continue; let best = null;
      for (const f of FIELDS) for (let i = p[f].indexOf(u.t); i >= 0; i = p[f].indexOf(u.t, i + 1)) {
        const b = p[f].slice(0, i), a = p[f].slice(i + u.t.length);
        if (b.lastIndexOf(A) > b.lastIndexOf(Z) || (word.test(u.t[0]) && word.test(b.slice(-1))) || (word.test(u.t.slice(-1)) && word.test(a[0] || ''))) continue;
        const lw = clean(b).trim().split(/\s+/).pop() || '', rw = clean(a).trim().split(/\s+/)[0] || '', sc = (u.l && lw === u.l ? 2 : 0) + (u.r && rw === u.r ? 2 : 0) + (u.l || u.r ? 0 : 1);
        if (!best || sc > best.sc) best = { f, i, sc };
      }
      if (!best) continue;
      p[best.f] = p[best.f].slice(0, best.i) + A + chr(n) + u.t + Z + p[best.f].slice(best.i + u.t.length); kept[n++] = u.box || null;
    }
    return kept;
  }
  // Antwort einer KI: ((unsicher)) im Text, am Ende „Stellen:“ mit [ymin, xmin, ymax, xmax] von 0 bis 1000
  function answer(text, first) {
    const cut = text.search(/^\W*Stellen\W*:/mi), body = (cut < 0 ? text : text.slice(0, cut)).replace(/(\S+)\s*\[\?\]/g, '(($1))'), tail = cut < 0 ? '' : text.slice(cut);
    const boxes = [...tail.matchAll(/\[\s*(\d+)\D+(\d+)\D+(\d+)\D+(\d+)\s*\]/g)].map(m => m.slice(1).map(v => Math.min(1000, +v) / 1000)).map(b => b[2] > b[0] && b[3] > b[1] ? b : null);
    // Hinter jeder Stelle steht, warum sie geprüft werden soll
    const whys = [...tail.matchAll(/\[\s*\d+\D+\d+\D+\d+\D+\d+\s*\][ \t:–-]*([^\n\[]*)/g)].map(m => m[1].trim().slice(0, 200));
    const list = [], flat = s => s.replace(/\(\(([^()]*)\)\)/g, '$1');
    for (const m of body.matchAll(/\(\(([^()\n]+)\)\)/g)) list.push({ t: m[1].trim(), l: flat(body.slice(0, m.index)).trim().split(/\s+/).pop(), r: flat(body.slice(m.index + m[0].length)).trim().split(/\s+/)[0] });
    const fits = boxes.length === list.length;
    if (fits) list.forEach((u, i) => { u.box = boxes[i]; });
    const notes = {}, kept = {}; let k = 0;
    const s = strict(body.replace(/\(\(([^()\n]+)\)\)/g, (m, t) => { const n = first + k, u = list[k++]; if (n > 254) return t; kept[n] = u.box || null; if (fits && whys[k - 1]) notes[n] = whys[k - 1]; return A + chr(n) + t.trim() + Z; }));
    if (s) return { p: s, boxes: kept, notes };
    const p = parse(flat(body)); return { p, boxes: place(p, list, first), notes: {} };
  }
  // Hält sich die KI an die verlangte Form, wird nichts geraten: eine Zeile ist eine Zutat, eine Nummer ein Schritt
  function strict(text) {
    const rows = text.replace(/([a-zäöüß])\[([a-zäöüß]{1,3})\]/gi, '$1$2').split(/\r?\n/).map(l => l.replace(/[*#`]+/g, '').replace(/^\s*[-•–]\s+/, '').trim()).filter(Boolean);
    const a = rows.findIndex(l => H_ING.test(clean(l))), b = rows.findIndex((l, i) => i > a && H_STEP.test(clean(l)));
    if (a < 0 || a > 6 || b < 0) return null;
    const res = { title: '', servings: '', time: '', ingredients: '', steps: '' }, ing = [], steps = [];
    const meta = l => { const c = clean(l), p = c.match(PORT), t = c.match(TIME); if (p) res.servings ||= p[1]; else if (t && META.test(c)) res.time ||= t[1].trim(); else return false; return true; };
    for (const l of rows.slice(0, a)) if (!meta(l) && !res.title) res.title = l.replace(/^(name( des rezepts)?|titel|rezept)\s*:\s*/i, '').replace(/[\s:.,;]+$/, '');
    // „Zutaten zum Teig:“ ist Überschrift und Teil in einem
    const part = l => { const r = l.replace(H_ING, '').replace(/^[\s:]+|[\s:]+$/g, ''); if (!r) return; if (!(PORT.test(r) && meta(r))) ing.push(r[0].toUpperCase() + r.slice(1) + ':'); };
    part(rows[a]); for (const l of rows.slice(a + 1, b)) H_ING.test(clean(l)) ? part(l) : ing.push(l);
    const rest = rows[b].replace(H_STEP, '').replace(/^[\s:.-]+/, ''), how = [...(rest ? [rest] : []), ...rows.slice(b + 1)], num = how.some(l => STEPNO.test(l));
    for (const l of how) { const t = l.replace(STEPNO, ''); if (!num || STEPNO.test(l) || !steps.length) steps.push(t); else steps[steps.length - 1] += ' ' + t; }
    res.ingredients = ing.join('\n'); res.steps = steps.join('\n\n'); return ing.length || steps.length ? res : null;
  }

  // ---------- Kochen
  function minutes(s) {
    const m = s.match(/(\d+(?:[.,]\d+)?|½|¼|¾)\s*(?:[-–]|bis)?\s*(\d+)?\s*(std|stunden?|h|min|minuten?)\b/i); if (!m) return 0;
    const v = val(m[1]) * (/^(s|h)/i.test(m[3]) ? 60 : 1); return v >= 1 && v <= 1440 ? Math.round(v) : 0;
  }
  const plain = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const stem = w => w.length > 5 ? w.replace(/(ern|en|er|es|e|n|s)$/, '') : w.length > 4 ? w.replace(/[ens]$/, '') : w;
  const UNITS = /^(Prise|Pck|Pkt|Päckchen|Packung|Becher|Tassen?|Dosen?|Gläser|Glas|Bund|Zehen?|Scheiben?|Stück|Stangen?|Blatt|Liter|Msp|Würfel|Zweige?|Handvoll|Esslöffel|Teelöffel|Messerspitzen?|Tropfen|Prisen|Gramm|Spritzer|Schuss|Etwas|Einige|Für|Zum|Zur)$/;
  const nouns = l => /:$/.test(l.trim()) ? [] : (l.replace(/\([^)]*\)/g, '').match(/[A-ZÄÖÜ][a-zäöüß]+/g) || []).filter(w => !UNITS.test(w));
  const finder = step => { const words = plain(step).split(/[^a-z0-9]+/).filter(Boolean); return k => words.some(x => k.length < 4 ? x === k || (k === 'ei' && /^eier/.test(x)) : x.startsWith(k) || (x.length > 3 && k.endsWith(stem(x)) && stem(x).length > 3)); };
  // Welche Zutaten ein Schritt braucht, als Zeilennummern. Kommt Butter in Teig und Creme vor, zählt nur der Teil, um den es im Schritt geht
  function plan(steps, lines) {
    let g = 0, last = 0; const part = lines.map((l, i) => { if (/:$/.test(l.trim()) && i) g++; return g; });
    const names = []; lines.forEach((l, i) => { if (/:$/.test(l.trim())) names[part[i]] = (l.match(/[A-ZÄÖÜ][a-zäöüß]+/g) || []).filter(w => !/^(Für|Zum|Zur|Zutaten|Die|Der|Den|Das)$/.test(w)).map(w => stem(plain(w))); });
    const keys = lines.map(l => nouns(l).map(w => stem(plain(w))));
    return steps.map(step => {
      const has = finder(step);
      const hit = keys.map(k => k.filter(has)), sum = Array(g + 1).fill(0);
      hit.forEach((h, i) => { if (h.length) sum[part[i]]++; });
      sum.forEach((n, k) => { if (n && names[k]?.some(has)) sum[k] += 2; });
      // Bei Gleichstand weiter mit dem Teil des letzten Schritts, sonst mit dem nächsten
      const max = Math.max(...sum); if (max) last = sum[last] === max ? last : sum.findIndex((n, k) => n === max && k > last) >= 0 ? sum.findIndex((n, k) => n === max && k > last) : sum.indexOf(max);
      const own = new Set(hit.flatMap((h, i) => part[i] === last ? h : []));
      return hit.flatMap((h, i) => h.length && (part[i] === last || !h.some(k => own.has(k))) ? [i] : []);
    });
  }
  const needs = (step, lines) => plan([step], lines)[0].map(i => lines[i]);
  // ---------- Kochmodus: Schritte in einzelne Handgriffe zerlegen, jede Zutat steht dort, wo sie zum ersten Mal gebraucht wird
  const HEAD = /^([^.:!?\n]{3,48}):\s+(?=\S)/;
  function split(step) {
    const m = step.match(HEAD), title = m ? m[1].trim() : '', parts = [];
    for (const s of step.slice(m ? m[0].length : 0).split(/\n+|(?<=[.!?]["“)]?)\s+(?=[\uE000„"(]*[\uE100-\uE1FF]?[A-ZÄÖÜ\d½¼¾])/)) { if (!s.trim()) continue; const l = parts.length - 1; if (l >= 0 && /(^|[\s(])(ca|min|std|bzw|evtl|ggf|nr|z\. ?b|d\. ?h|u\. ?a|\d)\.$/i.test(parts[l])) parts[l] += ' ' + s.trim(); else parts.push(s.trim()); }
    return { title, tasks: parts };
  }
  function tasks(steps, lines) {
    const used = new Set(), by = plan(steps.map(clean), lines);
    return steps.map((s, i) => { const { title, tasks } = split(s); return { title, tasks: tasks.map(text => { const has = finder(clean(text)), use = by[i].filter(n => !used.has(n) && nouns(lines[n]).some(w => has(stem(plain(w))))); use.forEach(n => used.add(n)); return { text, use }; }) }; });
  }
  // „Butter schaumig rühren“ wird „160 g Butter schaumig rühren“, aber nur wo der Satz richtig bleibt. Sonst kommt die Zutat darunter
  const SPANNE = NUM + '(?:\\s*[-–]\\s*' + NUM + ')?';
  const AMOUNT = new RegExp('(?<![\\d.,\\/½¼¾⅓⅔⅛-])(?<!\\b(?:je|jeweils|à)\\s)(' + SPANNE + ')(?=\\s*(?:g|kg|ml|cl|l|Gramm|Liter|EL|TL|Esslöffel|Teelöffel|Tassen?|Becher|Päckchen|Prisen?|Messerspitzen?|Dosen?|Zehen?|Scheiben?|Bund)(?![a-zäöüß-])(?!\\s+(?:Topf|Form|Schüssel)))', 'g');
  // Mengen, die im Satz selbst stehen, wachsen mit den Portionen mit. „je 80 g“ bleibt, das ist eine Größe pro Stück
  function rescale(text, f, lines = []) {
    if (f === 1) return text; let t = text.replace(AMOUNT, m => scale(m, f));
    for (const l of lines) { const m = new RegExp('^(' + SPANNE + ')\\s+([A-ZÄÖÜ][a-zäöüß]+)$').exec(l.trim()); if (m && !UNITS.test(m[2])) t = t.replace(new RegExp('(?<![\\d.,\\/½¼¾⅓⅔⅛-])' + m[1].replace(/[.]/g, '\\.') + '(?=\\s+' + m[2] + '(?![a-zäöüß]))'), n => scale(n, f)); }
    return t;
  }
  function weave(text, line) {
    const noun = line.replace(/\s*\([^)]*\)/g, '').trim().split(/\s+/).pop(), own = /^[A-ZÄÖÜ]/.test(noun) && new RegExp('(?<![\\d\\/.,-])' + SPANNE + '\\s*(?:(?!Min|Std|Stund|Sek|Grad|Uhr|Mal)[A-Za-zÄÖÜäöüß]+\\s+)?' + noun.replace(/[^A-Za-zÄÖÜäöüß-]/g, '') + '(?![a-zäöüß-])').exec(text);
    if (own) return text.slice(0, own.index) + '\uE002' + own[0] + '\uE003' + text.slice(own.index + own[0].length); // die Menge steht schon im Satz
    const short = line.replace(/\s*\([^)]*\)/g, '').trim(), w = short.split(/\s+/).pop(); if (!/^[\d½¼¾⅓⅔⅛]/.test(short) || !/^[A-ZÄÖÜ]/.test(w)) return null;
    const m = new RegExp('(^|(?:^|\\s)(?:und|oder|sowie|dann|danach|mit)\\s|,\\s)' + w.replace(/[^A-Za-zÄÖÜäöüß-]/g, '\\$&') + '(?![a-zäöüß-])').exec(text); if (!m) return null;
    const at = m.index + m[1].length; return text.slice(0, at) + '\uE002' + short + '\uE003' + text.slice(at + w.length);
  }
  const TOOL = /(?:^|[^A-Za-zÄÖÜäöüß])((?:[A-ZÄÖÜ][a-zäöüß]*(?:form|blech|topf|pfanne|schüssel|sieb|papier|gerät|mixer|besen|beutel|gitter|holz|eisen|schaber)|Form|Blech|Topf|Pfanne|Schüssel|Sieb|Mixer|Spieße|Kranz Form))(?![a-zäöüß])(?!\s+(?:bringen|halten))/g;
  function tools(steps) { const out = []; for (const m of clean(steps).matchAll(TOOL)) { const t = m[1] === 'Kranz Form' ? 'Kranzform' : m[1]; if (!out.includes(t)) out.push(t); } return out.filter(t => !out.some(o => o !== t && o.toLowerCase().endsWith(t.toLowerCase()))); }
  function guess(title) {
    const t = plain(title);
    for (const [c, r] of [['Backen', /kuchen|torte|platzchen|kekse|muffin|brot|brotchen|geback|waffel|streusel|stollen|zopf/], ['Suppe & Salat', /suppe|salat|eintopf|bruhe/], ['Nachtisch', /pudding|creme|eis$|mousse|tiramisu|kompott|dessert/], ['Frühstück', /musli|porridge|marmelade|fruhstuck/], ['Getränk', /saft|smoothie|punsch|likor|limonade|tee$/], ['Hauptgericht', /auflauf|braten|gulasch|nudel|spaghetti|lasagne|pizza|schnitzel|curry|pfanne|risotto|linsen|fisch|rouladen|spatzle|pfannkuchen/]]) if (r.test(t)) return c;
    return '';
  }
  root.Rezept = { parse, scale, clean, spots, settle, place, answer, minutes, needs, plan, split, tasks, weave, rescale, tools, guess, SPOT };
})(typeof self !== 'undefined' ? self : globalThis);
