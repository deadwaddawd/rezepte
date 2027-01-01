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
  root.Rezept = { parse, scale };
})(typeof self !== 'undefined' ? self : globalThis);
