{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const { clean, spots, settle, scale } = Rezept;
const CATS = ['Hauptgericht', 'Suppe & Salat', 'Beilage', 'Backen', 'Nachtisch', 'Frühstück', 'Getränk', 'Sonstiges'];
const TASK = `Du überträgst ein Rezept vom Foto in ein sauberes Kochbuch. Lies zuerst alles, auch Handschrift und alte deutsche Schrift. Denke dann mit wie jemand, der viel kocht und backt, und schreibe erst danach.

So gehst du vor:
- Logik: Prüfe, ob jedes Wort und jeder Satz im Rezept Sinn ergibt, und vergleiche Zutaten und Zubereitung miteinander. Ist ein Wort verschrieben oder ergibt es keinen Sinn, schreibe das Wort, das dort gemeint ist. Beispiel: aus „Zubaten“ wird „Zutaten“, aus „die Butte“ wird „die Butter“.
- Sprache: Korrigiere Rechtschreibung, Zeichensetzung und holprige oder abgebrochene Sätze. Der Sinn bleibt gleich. Markennamen und Erklärungen in runden Klammern bleiben stehen, zum Beispiel „Sustin (Maisena)“. Übersetze nichts.
- Abkürzungen: Schreibe sie aus. Beispiele: „Päck.“ wird „Päckchen“, „Backp.“ wird „Backpulver“, „Puddingp.“ wird „Puddingpulver“, „Messersp.“ wird „Messerspitze“, „EL“ wird „Esslöffel“, „TL“ wird „Teelöffel“, „ltr“ wird „Liter“, „Min.“ wird „Minuten“, „u.“ wird „und“. Nur g, kg und ml bleiben kurz, aus „gr.“ wird „g“.
- Zutaten: Eine Zutat pro Zeile, immer mit ihrer Menge davor. Stehen mehrere Zutaten in einer Zeile, trenne sie. Ist eine Zutat auf zwei Zeilen verteilt, füge sie zusammen. Gibt es mehrere Teile wie Teig, Creme und Verzierung, setze über jeden Teil eine eigene Zeile mit Doppelpunkt, zum Beispiel „Für den Teig:“. Fehlt eine Zutatenliste, stelle sie aus dem Text zusammen.
- Zubereitung: Teile sie in Arbeitsschritte. Jeder bekommt eine Nummer und eine kurze Überschrift mit Doppelpunkt, zum Beispiel „1. Teig rühren:“. Dahinter stehen die Handgriffe in der richtigen Reihenfolge, jeder als eigener kurzer Satz in der Form „Butter schaumig rühren. Zucker und Eier dazugeben.“ Lass dabei keinen Handgriff weg. Mengen, die nur im Text der Zubereitung stehen, behältst du.
- Mengen, Zeiten und Temperaturen: Ändere, ergänze oder streiche sie nie. Wirkt eine davon unlogisch, schreibe sie so ab, wie sie dasteht, und markiere sie.
- Erfinde nichts dazu. Stehen mehrere Rezepte auf dem Foto, nimm nur das, das am vollständigsten zu sehen ist.

Markiere mit doppelten runden Klammern, zum Beispiel ((250 g)) Mehl, nur das betroffene Wort oder die betroffene Menge, wenn
- du sie nicht sicher lesen kannst,
- eine Menge, Zeit oder Temperatur unlogisch wirkt,
- du ein Wort durch ein anderes ersetzt hast und etwas anderes gemeint sein könnte.
Reine Rechtschreibfehler und ausgeschriebene Abkürzungen markierst du nicht.

Antworte nur mit dem Rezept als einfachem Text in genau dieser Form, ohne Einleitung, ohne Formatierung und ohne eckige Klammern:

Name des Rezepts
Für 4 Portionen
Dauer: 45 Minuten
Zutaten:
Für den Teig:
250 g Mehl
1 Teelöffel Salz
Für die Füllung:
3 Äpfel
Zubereitung:
1. Teig rühren: Erster Handgriff. Zweiter Handgriff.
2. Backen: Dritter Handgriff.

Lass Portionen oder Dauer weg, wenn sie nicht auf dem Foto stehen. Hat das Rezept keine Teile, lass deren Überschriften weg. Fehlt der Name, wähle einen kurzen passenden und markiere ihn.`;
const PLACES = `\n\nSchreibe danach eine Zeile „Stellen:“ und darunter für jede Markierung, in derselben Reihenfolge, eine Zeile: zuerst wo sie auf dem Foto steht, als [ymin, xmin, ymax, xmax] mit Werten von 0 bis 1000, dahinter in Anführungszeichen Buchstabe für Buchstabe, was dort auf dem Foto steht, ohne jede Korrektur, und dann in höchstens zwölf Wörtern der Grund. Beispiel: [310, 80, 340, 210] „5 kg“: Das ist sehr viel für 2 Eier.`;
const GERR = { key: 'Google nimmt den Schlüssel nicht an. Bitte prüfe ihn.', quota: 'Das Gratis-Kontingent bei Google ist gerade aufgebraucht. Versuch es später noch mal.', busy: 'Gemini ist gerade nicht erreichbar. Versuch es später noch mal.', net: 'Keine Verbindung zu Google. Prüfe das Internet und ob ein Werbeblocker die Seite stört.', denied: 'Google verweigert diesem Schlüssel den Zugriff. Lege in Google AI Studio einen neuen an.', place: 'Google bietet Gemini an deinem Standort nicht an. Falls ein VPN läuft, schalte es aus.', not_granted: 'Claude darf hier nicht lesen.', rate_limited: 'Dein Claude-Kontingent ist gerade aufgebraucht. Versuch es später noch mal.', session_expired: 'Bitte melde dich neu bei Claude an.' };
let ai = null;
const reader = () => Gemini.usable ? (Gemini.key() ? Gemini.read : null) : ai, aiName = Gemini.usable ? 'Gemini' : 'Claude';
const mem = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const VERSION = /v=(\d+)/.exec(document.querySelector('script[src*="app.js"]')?.src)?.[1] || '';
// Das X sitzt auf jeder Seite links oben und bleibt beim Scrollen stehen
const X = id => `<button class="close" id="${id}" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>`;
let store, all = null, q = '', cat = '', draft = mem.get('entwurf'), shown = '', hand = null, busy = false, pos = 0, spot = null, raw = {}, lock;
const ticks = {}, portions = mem.get('portionen') || {};
const html = s => esc(s).replace(Rezept.SPOT, (m, c, t) => `<mark data-n="${c.charCodeAt(0) - 0xE100}">${t}</mark>`);
// „Teig rühren: …“ bekommt eine fette Überschrift
const heading = s => { const t = Rezept.split(s).title; return (t ? `<strong>${html(t)}</strong><br>${html(s.slice(s.indexOf(':') + 1).trim())}` : html(s)).replace(/\n/g, '<br>'); };
const lines = s => String(s || '').split('\n').filter(x => clean(x).trim()), paras = s => String(s || '').split(/\n\s*\n/).filter(x => clean(x).trim());
const count = n => n + (n == 1 ? ' Portion' : ' Portionen');

// ---------- Hinweisleiste mit Rückgängig
let tt, expire, told = 0;
function toast(text, label, fn, late) {
  clearTimeout(tt); expire?.(); expire = late;
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>` + (label ? `<button id="undo">${esc(label)}</button>` : ''); t.className = 'on'; told = label ? Infinity : Date.now();
  const shut = () => { t.className = ''; };
  if (label) $('#undo').onclick = () => { clearTimeout(tt); expire = null; shut(); fn(); };
  tt = setTimeout(() => { shut(); expire?.(); expire = null; }, label ? 8000 : 4500);
}
const fail = (what, e) => { console.error(e); toast(what); };
const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
function pics() { for (const i of $$('img[data-p]')) { i.onerror = () => { i.hidden = true; }; store.url(i.dataset.p).then(u => { i.src = u; }, () => { i.hidden = true; }); } }

// ---------- Liste und Suche
function hits() {
  const w = norm(q).split(/\s+/).filter(Boolean);
  return all.filter(r => !cat || r.cat === cat).map(r => {
    const t = norm(clean(r.title)), ing = lines(clean(r.ingredients)), a = norm(clean([r.title, r.cat, r.ingredients, r.steps].join(' ')));
    return { r, a, inTitle: w.every(k => t.includes(k)), why: w.length ? ing.find(l => w.some(k => norm(l).includes(k) && !t.includes(k))) : '' };
  }).filter(x => w.every(k => x.a.includes(k))).sort((x, y) => (w.length ? y.inTitle - x.inTitle : 0) || clean(x.r.title).localeCompare(clean(y.r.title), 'de'));
}
// Fundstelle hervorheben. ä und a zählen gleich, deshalb Zeichen für Zeichen vergleichen
function lit(text) {
  const w = norm(q).split(/\s+/).filter(Boolean), ch = [...text.normalize('NFC')], n = []; ch.forEach((c, i) => { for (const x of norm(c)) n.push([x, i]); });
  const s = n.map(x => x[0]).join(''), on = new Set();
  for (const k of w) for (let i = s.indexOf(k); i >= 0; i = s.indexOf(k, i + 1)) for (let j = i; j < i + k.length; j++) on.add(n[j][1]);
  return ch.map((c, i) => (on.has(i) && !on.has(i - 1) ? '<mark>' : '') + esc(c) + (on.has(i) && !on.has(i + 1) ? '</mark>' : '')).join('');
}
const info = r => [r.cat, r.time, r.servings && count(r.servings)].filter(Boolean).map(s => esc(s).replace(/ (?!&)/g, '\u00a0')).join(', ');
function items() {
  const h = hits();
  $('#list').innerHTML = (q.trim() && h.length ? `<li class="n">${h.length} ${h.length === 1 ? 'Rezept' : 'Rezepte'}</li>` : '') + h.map(({ r, why }) => `<li><a href="#r-${esc(r.id)}"><h2>${esc(clean(r.title))}</h2><p>${why ? 'mit ' + lit(why) : info(r)}</p></a></li>`).join('')
    || `<li class="n">Kein Rezept gefunden.<br><button class="link" id="reset">Alle Rezepte zeigen</button></li>`;
  if ($('#reset')) $('#reset').onclick = () => { q = cat = ''; home(); };
}
function home() {
  const have = CATS.filter(c => all.some(r => r.cat === c));
  if (cat && !have.includes(cat)) cat = '';
  const cooks = all.filter(r => open(r.id)).sort((a, b) => runs[b.id].at - runs[a.id].at);
  app.innerHTML = `<div class="wrap page"><div class="top"><span></span><button class="link" id="set">Einstellungen</button></div><h1>Meine Rezepte</h1>
  ${job ? '<div class="note"><p>Ein Rezept wird gerade gelesen. Du bekommst Bescheid, wenn es fertig ist.</p><button class="link" id="cont">Ansehen</button> <button class="link" id="drop">Abbrechen</button></div>' : draft ? `<div class="note"><p><b>${esc(clean(draft.title) || 'Neues Rezept')}</b> ist noch nicht gespeichert.</p><button class="link" id="cont">Weiter</button> <button class="link" id="drop">Verwerfen</button></div>` : ''}
  ${cooks.map(r => `<div class="on-now"><button data-k="${esc(r.id)}"><small>Weiterkochen</small><b>${esc(clean(r.title))}</b></button><button class="close" data-end="${esc(r.id)}" aria-label="${esc(clean(r.title))} nicht weiterkochen">${X('').match(/<svg.*svg>/)[0]}</button></div>`).join('')}
  ${all.length ? `<input id="q" type="search" aria-label="Rezepte durchsuchen" placeholder="Name oder Zutat suchen" value="${esc(q)}">${have.length > 1 ? `<div class="cats">${['', ...have].map(c => `<button data-c="${esc(c)}" aria-pressed="${c === cat}">${esc(c || 'Alle')}</button>`).join('')}</div>` : ''}<ul class="list" id="list"></ul>`
    : `<div class="empty"><h2>Fotografiere dein erstes Rezept</h2><ol class="steps"><li><span>Rezept fotografieren</span></li><li><span>Unsichere Stellen kurz prüfen</span></li><li><span>Speichern und loskochen</span></li></ol></div>`}
  <button class="link wide" id="type">Ohne Foto eintippen</button><p class="meta ver">Version ${VERSION}</p></div>
  <div class="bar"><div><button class="main" id="photo">Neues Rezept</button></div></div>`;
  if (all.length) { items(); $('#q').oninput = e => { q = e.target.value; items(); }; }
  for (const b of $$('.cats button')) b.onclick = () => { cat = b.dataset.c; $$('.cats button').forEach(x => x.setAttribute('aria-pressed', x === b)); items(); };
  for (const b of $$('[data-k]')) b.onclick = () => go('k-' + b.dataset.k);
  for (const b of $$('[data-end]')) b.onclick = () => { const id = b.dataset.end, was = runs[id]; runEnd(id); home(); toast('Kochen beendet.', 'Rückgängig', () => { runs[id] = was; mem.set('kochen', runs); if (shown === 'liste') home(); }); };
  // Vor der Fotoauswahl prüfen, sonst wäre das neue Foto verloren
  $('#photo').onclick = () => { if (!draft) return pick(); toast(job ? 'Ein Rezept wird noch gelesen. Danach kannst du das nächste fotografieren.' : 'Speichere oder verwirf zuerst dieses Rezept. Danach kannst du ein neues fotografieren.'); go('bearbeiten'); }; $('#type').onclick = () => begin(); $('#set').onclick = () => go('einstellungen');
  if (draft) { $('#cont').onclick = () => go('bearbeiten'); $('#drop').onclick = job ? cancel : discard; }
}

// ---------- Einstellungen
function settings() {
  app.innerHTML = `<div class="wrap page"><div class="top">${X('b')}</div><h1>Einstellungen</h1><div class="sets">
  ${Gemini.usable ? `<section class="sec"><h2>Handschrift lesen</h2>${Gemini.key() ? '<p>Gemini ist eingerichtet. Handschrift und schlecht lesbare Fotos schickt die App an Google, klar Gedrucktes liest sie selbst.</p><p id="gmsg" role="status"></p><div class="row"><button class="second" id="gtest">Verbindung prüfen</button><button class="second" id="gdel">Schlüssel entfernen</button></div>'
    : '<p>Mit einem eigenen Schlüssel aus <a class="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> liest Gemini handgeschriebene Rezepte. In der Gratisstufe darf Google die Fotos zur Verbesserung seiner Produkte nutzen.</p><label class="f" for="gkey">Gemini-Schlüssel</label><input class="t" id="gkey" type="password" autocomplete="off" spellcheck="false"><p id="gmsg" role="status">Er bleibt in diesem Browser und kommt nicht in die Sicherung.</p><button class="main wide" id="gsave">Prüfen und speichern</button>'}</section>` : ''}
  <section class="sec"><h2>Sicherung</h2><p>${store.shared ? 'Deine Rezepte liegen in dieser Seite und sind auf jedem Gerät da, auf dem du sie öffnest.' : 'Deine Rezepte liegen nur in diesem Browser. Lade ab und zu eine Sicherung herunter, dann gehen sie nicht verloren.'}</p><div class="row">${all.length ? '<button class="second" id="save">Herunterladen</button>' : ''}<button class="second" id="load">Einlesen</button></div></section>
  <section class="sec"><h2>Testmodus</h2><p>Zeigt an Beispielen, wie gut die App Handschrift liest und wo sie unsicher ist.</p><button class="second" id="dev">Testmodus öffnen</button></section></div></div>`;
  $('#dev').onclick = () => go('test');
  $('#b').onclick = () => go(hand && draft ? 'bearbeiten' : 'liste');
  if ($('#gsave')) $('#gsave').onclick = async e => {
    const v = $('#gkey').value.trim(), m = $('#gmsg'); if (!v) return $('#gkey').focus();
    e.target.disabled = true; m.textContent = 'Wird geprüft …';
    try { await Gemini.save(v); toast('Schlüssel gespeichert.'); if (hand && draft) go('bearbeiten'); else settings(); } catch (x) { m.textContent = GERR[x.code] ? why(x) : 'Der Schlüssel ließ sich nicht prüfen.' + (x.detail ? ` (Google meldet: ${x.detail})` : ''); e.target.disabled = false; }
  };
  if ($('#gtest')) $('#gtest').onclick = async e => {
    const b = e.target, m = $('#gmsg'); b.disabled = true; m.textContent = 'Wird geprüft …';
    try { await Gemini.check(); m.textContent = 'Gemini funktioniert.'; } catch (x) { m.textContent = why(x); } b.disabled = false;
  };
  if ($('#gdel')) $('#gdel').onclick = async () => { await Gemini.save(''); settings(); toast('Schlüssel entfernt.'); };
  if ($('#save')) $('#save').onclick = backup; $('#load').onclick = () => $('#restore').click();
}

// ---------- Ein Rezept
const find = id => all.find(x => x.id === id);
function gone() { app.innerHTML = `<div class="wrap load"><p>Dieses Rezept gibt es nicht mehr.</p><button class="main" id="b">Alle Rezepte</button></div>`; $('#b').onclick = () => go('liste'); }
const factor = r => { const base = parseInt(r.servings) || 0; return base && portions[r.id] ? portions[r.id] / base : 1; };
const isHead = s => { const c = clean(s).trim(); return c.length < 45 && /:$/.test(c); };
// Jede Gruppe (Teig, Creme …) wird eine eigene Karte
const groups = (list, fn) => { const out = []; list.forEach((s, i) => { if (!out.length || isHead(s)) out.push([]); out.at(-1).push(fn(s, i)); }); return out.map(g => g.join('')); };
const ingList = (r, tick, f) => groups(lines(r.ingredients), (s, i) => { const c = clean(s).trim(); return isHead(s) ? `<li class="h">${esc(c.slice(0, -1))}</li>` : `<li><label><input type="checkbox" data-i="${i}" ${tick.has(i) ? 'checked' : ''}><span>${f === 1 ? html(s.trim()) : esc(scale(c, f))}</span></label></li>`; }).map(g => `<ul class="ings">${g}</ul>`).join('');
const ticking = tick => { for (const x of $$('.ings input')) x.onchange = () => tick[x.checked ? 'add' : 'delete'](+x.dataset.i); };
function view(id) {
  const r = find(id); if (!r) return gone();
  const base = parseInt(r.servings) || 0, n = portions[id] || base, f = factor(r), tick = ticks[id] ||= new Set(), unsure = spots(r).length, steps = paras(r.steps);
  app.innerHTML = `<div class="wrap page"><div class="top">${X('b')}<button class="link" id="e">Bearbeiten</button></div><h1${clean(r.title).length > 26 ? ' class="long"' : ''}>${esc(clean(r.title))}</h1>${r.cat || r.time ? `<p class="meta">${[r.cat, r.time].filter(Boolean).map(esc).join(', ')}</p>` : ''}
  ${unsure ? `<button class="warn" id="chk">${unsure === 1 ? 'Eine Stelle ist' : unsure + ' Stellen sind'} noch unsicher. Jetzt prüfen</button>` : ''}
  ${lines(r.ingredients).length ? `<section class="sec"><div class="row"><h2>Zutaten</h2>${base ? `<div class="step"><button id="m" aria-label="Eine Portion weniger">−</button><b>${count(n)}</b><button id="p" aria-label="Eine Portion mehr">+</button></div>` : ''}</div>${ingList(r, tick, f)}</section>` : ''}
  ${steps.length ? `<section class="sec"><h2>Zubereitung</h2><ol class="steps">${steps.map(s => `<li><span>${heading(f === 1 ? s : Rezept.rescale(clean(s), f, lines(clean(r.ingredients))))}</span></li>`).join('')}</ol></section>` : ''}
  <section class="acts">${r.photos?.length ? `<details><summary>Originalfoto ansehen</summary><div class="pics">${r.photos.map((p, i) => `<img data-p="${esc(p)}" alt="Foto ${i + 1} vom Originalrezept">`).join('')}</div></details>` : ''}<button id="c">Text kopieren</button><button id="d">Rezept löschen</button></section></div>
  ${steps.length ? `<div class="bar"><div><button class="main" id="cook">${open(id) ? 'Weiterkochen' : 'Kochen starten'}</button></div></div>` : ''}`;
  pics(); ticking(tick);
  $('#b').onclick = () => go('liste'); $('#e').onclick = () => begin(r); if (unsure) $('#chk').onclick = () => begin(r);
  if (steps.length) $('#cook').onclick = () => { go('k-' + id); };
  if (base) { const set = (k, b) => { portions[id] = Math.max(1, Math.min(99, k)); mem.set('portionen', portions); const y = scrollY; view(id); scrollTo(0, y); $(b).focus(); }; $('#m').onclick = () => set(n - 1, '#m'); $('#p').onclick = () => set(n + 1, '#p'); }
  $('#c').onclick = () => navigator.clipboard.writeText([clean(r.title), n ? count(n) : '', lines(r.ingredients).map(s => scale(clean(s), f)).join('\n'), Rezept.rescale(clean(r.steps), f, lines(clean(r.ingredients)))].filter(Boolean).join('\n\n')).then(() => toast('Rezept kopiert.'), () => toast('Kopieren hat nicht geklappt.'));
  $('#d').onclick = async () => {
    try { await store.del(id); } catch (e) { return fail('Löschen hat nicht geklappt. Bitte noch mal versuchen.', e); }
    go('liste');
    toast(`„${clean(r.title)}“ gelöscht.`, 'Rückgängig', () => store.put(r).catch(e => fail('Zurückholen hat nicht geklappt.', e)), () => (r.photos || []).forEach(p => store.delPhoto(p).catch(() => {})));
  };
}

// ---------- Kochmodus: erst bereitlegen, dann Handgriff für Handgriff abhaken. Der Stand überlebt ein Neuladen
// Jedes Rezept hat seinen eigenen Stand. Was zwei Tage liegt, ist vorbei
const old = mem.get('kochen') || {}, runs = old.id ? { [old.id]: old } : old; let run = null;
for (const k in runs) { const x = runs[k]; if (!x || Date.now() - (x.at || Date.now()) > 1728e5) { delete runs[k]; continue; } x.at ||= Date.now(); x.tools ||= []; x.done ||= []; ticks[k] = new Set(x.have || []); if (x.n) portions[k] = x.n; }
const open = id => runs[id] && (runs[id].begun || runs[id].done.length);
const runEnd = id => { delete runs[id]; if (run?.id === id) run = null; mem.set('kochen', runs); };
const span = min => min < 60 || min % 60 ? min + (min === 1 ? ' Minute' : ' Minuten') : min / 60 + (min === 60 ? ' Stunde' : ' Stunden');
const TICK = '<i class="tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>';
const runKeep = () => { if (run) { runs[run.id] = run; run.at = Date.now(); run.have = [...(ticks[run.id] || [])]; if (portions[run.id]) run.n = portions[run.id]; else delete run.n; } mem.set('kochen', runs); };
function cook(id) {
  const r = find(id); if (!r) return gone(); if (!paras(r.steps).length) return go('r-' + id);
  run = runs[id] || { id, begun: false, done: [], tools: [] }; ticks[id] ||= new Set(run.have || []); if (runs[id]) runKeep(); run.begun ? cooking(r) : ready(r); awake(); Clock.show();
}
function ready(r) {
  const id = r.id, tick = ticks[id], f = factor(r), n = portions[id] || parseInt(r.servings) || 0, tools = Rezept.tools(r.steps), going = run.done.length;
  app.innerHTML = `<div class="wrap page"><div class="top">${X('b')}<span>${n ? 'Für ' + count(n) : ''}</span></div><h1>Das brauchst du</h1><p class="meta">${esc(clean(r.title))}</p>
  ${ingList(r, tick, f)}${tools.length ? `<ul class="ings" id="tools"><li class="h">Geräte</li>${tools.map(t => `<li><label><input type="checkbox" data-t="${esc(t)}" ${run.tools.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label></li>`).join('')}</ul>` : ''}</div>
  <div class="bar"><div><button class="main" id="start">${going ? 'Weiterkochen' : 'Los geht’s'}</button></div></div>`;
  for (const x of $$('.ings input')) x.onchange = () => { if (x.dataset.t) run.tools = x.checked ? [...run.tools, x.dataset.t] : run.tools.filter(t => t !== x.dataset.t); else tick[x.checked ? 'add' : 'delete'](+x.dataset.i); runKeep(); };
  $('#b').onclick = () => go('r-' + id); $('#start').onclick = () => { run.begun = true; runKeep(); cooking(r); scrollTo(0, 0); focusNow(); };
}
const focusNow = () => { const n = $('.task.now'); if (!n) return; n.focus({ preventScroll: true }); const b = n.getBoundingClientRect(); if (b.top < 130 || b.bottom > innerHeight - 130) scrollBy({ top: b.top - 190, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
function cooking(r) {
  const id = r.id, f = factor(r), ing = lines(clean(r.ingredients)), parts = Rezept.tasks(paras(r.steps), ing); let n = 0;
  for (const p of parts) p.tasks = p.tasks.map(t => ({ ...t, n: n++ }));
  const done = new Set(run.done.filter(k => k < n)), list = parts.flatMap(p => p.tasks), now = list.find(t => !done.has(t.n)), cards = parts.length > 1 && n > 6, name = (p, i) => html(p.title) || 'Schritt ' + (i + 1);
  // Wenige Handgriffe stehen als schlichte Liste da, bei mehr bekommt jeder Schritt eine Karte
  const task = t => {
    let text = f === 1 ? t.text : Rezept.rescale(clean(t.text), f, ing); const below = []; for (const k of t.use) { const l = scale(ing[k].trim(), f), w = Rezept.weave(text, l); if (w) text = w; else below.push(l); }
    const min = Rezept.minutes(clean(t.text)), on = done.has(t.n), cur = t === now;
    return `<button class="task${on ? ' on' : ''}${cur ? ' now' : ''}" data-n="${t.n}" role="checkbox" aria-checked="${on}">${TICK}<span>${html(text).replace(/\uE002/g, '<b class="amt">').replace(/\uE003/g, '</b>')}${below.length ? `<span class="chips">${below.map(l => `<b class="amt">${esc(l)}</b>`).join('')}</span>` : ''}</span></button>${cur && min ? `<button class="second wide" id="go">Wecker: ${span(min)}</button>` : ''}`;
  };
  app.innerHTML = `<div class="wrap page cook"><div class="top">${X('b')}<span>${done.size} von ${n} erledigt</span><button class="link" id="list2">Zutaten</button></div><div class="meter" aria-hidden="true"><i style="width:${n ? done.size / n * 100 : 0}%"></i></div>
  ${parts.map((p, i) => { const all = p.tasks.every(t => done.has(t.n)), cur = p.tasks.includes(now);
    if (!cards) return `${p.title || parts.length > 1 ? `<h2>${name(p, i)}</h2>` : ''}${p.tasks.map(task).join('')}`;
    return all && run.peek !== i ? `<button class="card shut" data-peek="${i}">${TICK}<h2>${name(p, i)}</h2></button>` : `<section class="card${cur ? ' open' : ''}"><h2>${name(p, i)}</h2>${p.tasks.map(task).join('')}</section>`; }).join('')}</div>
  <div class="bar"><div><button class="main" id="next">${now ? 'Erledigt' : 'Fertig'}</button></div></div>`;
  const again = () => { run.done = [...done]; runKeep(); const y = scrollY; cooking(r); scrollTo(0, y); focusNow(); };
  for (const b of $$('.task')) b.onclick = () => { const k = +b.dataset.n; done.has(k) ? done.delete(k) : done.add(k); again(); };
  for (const b of $$('[data-peek]')) b.onclick = () => { run.peek = +b.dataset.peek; const y = scrollY; cooking(r); scrollTo(0, y); };
  $('#next').onclick = () => { if (now) { done.add(now.n); delete run.peek; return again(); } runEnd(id); ticks[id] = new Set(); go('r-' + id); toast('Guten Appetit!'); };
  $('#b').onclick = () => go('r-' + id); $('#list2').onclick = () => { run.begun = false; runKeep(); ready(r); scrollTo(0, 0); };
  if ($('#go')) $('#go').onclick = () => Clock.start(Rezept.minutes(clean(now.text)), clean(r.title)); Clock.show();
}
async function awake() { try { const l = await navigator.wakeLock?.request('screen'); if (!l) return; if (!shown.startsWith('k-')) return l.release(); lock?.release(); lock = l; } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (shown.startsWith('k-')) awake(); Clock.tick(); } });

// ---------- Wecker: Endzeit wird gemerkt, läuft über Seitenwechsel und Neuladen weiter
const Clock = (() => {
  let t = mem.get('wecker'), ac, bell;
  const ring = () => { if (!ac) return; for (let k = 0; k < 3; k++) { const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + k * .35; o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.5, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + .28); o.start(s); o.stop(s + .3); } };
  function stop() { t = null; mem.set('wecker', null); clearInterval(bell); bell = null; show(); }
  const free = on => { const g = $('#go'); if (!g) return; g.dataset.t ||= g.textContent; g.disabled = on; g.textContent = on ? 'Ein Wecker läuft schon' : g.dataset.t; };
  function show() {
    const b = $('#alarm'); if (!t) { b.className = ''; b.innerHTML = ''; free(false); return; }
    const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000)), h = Math.floor(left / 3600), m = Math.floor(left / 60) % 60, two = v => String(v).padStart(2, '0');
    const text = left ? (h ? h + ':' + two(m) : m) + ':' + two(left % 60) : 'Zeit ist um';
    if (b.className !== (left ? 'on' : 'on ring')) { b.className = left ? 'on' : 'on ring'; b.innerHTML = `<div><span></span><button></button></div>`; b.querySelector('button').onclick = stop; }
    b.querySelector('span').textContent = left ? 'Wecker ' + text : text + ': ' + t.name; b.querySelector('button').textContent = left ? 'Abbrechen' : 'Ausschalten';
    free(true);
  }
  function tick() { if (!t) return; show(); if (Date.now() >= t.end && !bell) { ring(); navigator.vibrate?.([400, 200, 400]); bell = setInterval(() => { ring(); navigator.vibrate?.(400); }, 2500); } }
  setInterval(tick, 500);
  return { show, tick, start(min, name) { try { ac ||= new (window.AudioContext || webkitAudioContext)(); ac.resume(); } catch {} t = { end: Date.now() + min * 60000, name }; mem.set('wecker', t); show(); } };
})();

// ---------- Prüfen und Bearbeiten: das fertige Rezept, jede Zeile lässt sich antippen
const keep = () => mem.set('entwurf', draft);
const blank = () => ({ id: uid(), isNew: true, title: '', cat: '', servings: '', time: '', ingredients: '', steps: '', photos: [], was: [], unsure: {} });
function begin(r) {
  if (draft && (r ? draft.id !== r.id : true)) { if (job) toast('Ein Rezept wird noch gelesen.'); else if (r) toast(`Erst „${clean(draft.title) || 'Neues Rezept'}“ speichern oder verwerfen.`); return go('bearbeiten'); }
  if (!draft) { draft = r ? { ...structuredClone(r), photos: [...(r.photos || [])], was: [...(r.photos || [])], unsure: { ...(r.unsure || {}) } } : blank(); hand = spot = null; raw = {}; keep(); }
  go('bearbeiten');
}
const drop = list => list.forEach(p => store.delPhoto(p).catch(() => {}));
const fresh = d => d.photos.filter(p => !d.was.includes(p));
function discard() {
  const d = draft; draft = hand = spot = null; keep(); go(d.isNew ? 'liste' : 'r-' + d.id);
  toast(d.isNew ? 'Rezept verworfen.' : 'Änderungen verworfen.', 'Rückgängig', () => { if (draft) drop(fresh(d)); else { draft = d; keep(); go('bearbeiten'); } }, () => drop(fresh(d)));
}
// X beim Bearbeiten: Angefangenes bleibt als Entwurf liegen, Unverändertes wird einfach geschlossen
function leave() {
  const d = draft, o = find(d.id), to = d.isNew ? 'liste' : 'r-' + d.id, same = o && ['title', 'ingredients', 'steps', 'servings', 'time', 'cat'].every(k => (o[k] || '') === (d[k] || '')) && String(o.photos || []) === String(d.photos);
  if (same || (d.isNew && !d.photos.length && !(d.title + d.ingredients + d.steps).trim())) { draft = hand = spot = null; raw = {}; keep(); return go(to); }
  pos = 0; go(to); toast('Entwurf gemerkt.', 'Öffnen', () => go('bearbeiten'));
}
const block = (k, label, hint, split) => {
  const list = split(draft[k]); if (!list.length) raw[k] = true;
  return `<section class="sec"><div class="row"><h2>${label}</h2>${list.length ? `<button class="link" data-raw="${k}">${raw[k] ? 'Fertig' : 'Als Text bearbeiten'}</button>` : ''}</div>${raw[k] ? `<textarea id="t-${k}" data-k="${k}" rows="${k === 'steps' ? 8 : 6}" aria-label="${label}" placeholder="${hint}">${esc(clean(draft[k]))}</textarea>`
    : `<div class="lines ${k}">${(k === 'steps' ? (l, fn) => l.map(fn) : groups)(list, (s, i) => `<button data-line="${k}" data-i="${i}"${k === 'ingredients' && isHead(s) ? ' class="h"' : ''}>${k === 'steps' ? `<b>${i + 1}</b>` : ''}<span>${k === 'steps' ? heading(s) : html(isHead(s) ? s.trim().replace(/:(\uE001?)$/, '$1') : s)}</span></button>`).map(g => `<div>${g}</div>`).join('')}</div>`}</section>`;
};
function edit(keepScroll) {
  if (!draft) return go('liste');
  if (job) return waiting();
  const d = draft, y = scrollY, list = spots(d); d.unsure ||= {};
  if (!list.some(s => s.n === spot)) spot = list[0]?.n ?? null;
  const bare = hand && !clean(d.title + d.ingredients + d.steps).trim(); // erst lesen oder abtippen, dann das Formular
  const cur = list.find(s => s.n === spot), box = cur && d.unsure[cur.n];
  app.innerHTML = `<div class="wrap page"><div class="top">${X('close')}<button class="link" id="x">Verwerfen</button></div>
  ${hand ? panel() : ''}
  ${cur ? `<section class="check" aria-label="Unsichere Stelle prüfen"><h2>${list.length === 1 ? '1 Stelle prüfen' : list.length + ' Stellen prüfen'}</h2>${box?.w ? `<p class="why">${esc(reason(box.w))}</p>` : ''}<div id="look" hidden><div><img alt="Foto vom Rezept an dieser Stelle"><i hidden></i></div></div><p id="looktip" hidden>${box?.x ? '' : 'Ungefähr hier. '}Zum Suchen schieben, zum Vergrößern tippen.</p>
    <label for="fix">${cur.before || cur.after ? `${esc(cur.before.slice(-60))}<mark>${esc(cur.text)}</mark>${esc(cur.after.slice(0, 60))}` : 'Richtig gelesen?'}</label>
    <div class="fix"><input class="t" id="fix" value="${esc(cur.text)}" autocomplete="off" autocapitalize="off" enterkeyhint="done"><button class="second" id="yes">Stimmt</button></div></section>` : ''}
  ${bare ? '' : `<label class="f" for="title">Name</label><input class="t name" id="title" value="${esc(clean(d.title))}" autocomplete="off" enterkeyhint="done">
  ${block('ingredients', 'Zutaten', 'Eine Zutat pro Zeile', lines)}${block('steps', 'Zubereitung', 'Leerzeile zwischen den Schritten', paras)}
  <section class="sec"><h2>Angaben</h2><div class="panel"><div class="pair"><div><label class="f" for="servings">Portionen</label><input class="t" id="servings" data-k="servings" inputmode="numeric" value="${esc(d.servings)}"></div><div><label class="f" for="time">Dauer</label><input class="t" id="time" data-k="time" value="${esc(d.time)}" placeholder="45 Minuten"></div></div>
  <p class="f" id="cl">Kategorie</p><div class="cats all" role="group" aria-labelledby="cl">${CATS.map(c => `<button data-c="${esc(c)}" aria-pressed="${c === d.cat}">${esc(c)}</button>`).join('')}</div></div></section>
  <section class="sec"><h2>Originalfoto</h2><div class="panel">${d.photos.length ? `<div class="pics">${d.photos.map((p, i) => `<div><img data-p="${esc(p)}" alt="Foto ${i + 1}"><button class="link" data-rm="${i}">Foto entfernen</button></div>`).join('')}</div>` : ''}<button class="link" id="more">${d.photos.length ? 'Weitere Seite hinzufügen' : 'Foto hinzufügen'}</button>${d.photos.length && reader() && !hand ? `<br><button class="link" id="again">Foto mit ${aiName} neu lesen</button>` : ''}</div></section>`}</div>
  <div class="bar"${hand ? ' hidden' : ''}><div><button class="main" id="ok">Speichern</button></div></div>`;
  pics(); if (keepScroll) scrollTo(0, y);
  if (cur) {
    if (box && d.photos.includes(box.p)) look(box);
    const inp = $('#fix'), yes = $('#yes'); inp.oninput = () => { yes.textContent = inp.value.trim() === cur.text ? 'Stimmt' : 'Ändern'; };
    const done = () => {
      const old = { title: d.title, ingredients: d.ingredients, steps: d.steps }, n = cur.n; settle(d, n, inp.value.trim()); spot = list[list.findIndex(s => s.n === n) + 1]?.n ?? null; keep(); edit(true);
      toast(list.length === 1 ? 'Alles geprüft.' : 'Übernommen.', 'Rückgängig', () => { if (draft !== d) return; Object.assign(d, old); spot = n; keep(); edit(true); });
    };
    yes.onclick = done; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); done(); } };
  }
  for (const m of $$('.lines mark')) m.onclick = e => { e.stopPropagation(); spot = +m.dataset.n; edit(true); $('.check').scrollIntoView({ block: 'start' }); };
  if (!bare) $('#title').oninput = e => { d.title = e.target.value; keep(); };
  for (const i of $$('[data-k]')) { const was = d[i.dataset.k]; i.oninput = () => { d[i.dataset.k] = i.matches('textarea') ? remark(was, i.value) : i.value; keep(); }; }
  for (const b of $$('[data-raw]')) b.onclick = () => { raw[b.dataset.raw] = !raw[b.dataset.raw]; edit(true); };
  for (const b of $$('[data-line]')) b.onclick = () => lineEdit(b);
  for (const b of $$('.cats.all button')) b.onclick = () => { d.cat = d.cat === b.dataset.c ? '' : b.dataset.c; keep(); $$('.cats.all button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === d.cat)); };
  $('#close').onclick = leave; $('#x').onclick = discard; if (!bare) $('#more').onclick = pick; if ($('#again')) $('#again').onclick = () => reread();
  for (const b of $$('[data-rm]')) b.onclick = () => {
    const i = +b.dataset.rm, p = d.photos[i]; d.photos.splice(i, 1); if (hand === p) hand = null; keep(); edit(true);
    toast('Foto entfernt.', 'Rückgängig', () => { if (draft === d) { d.photos.splice(i, 0, p); keep(); edit(true); } }, () => { if (!d.was.includes(p)) drop([p]); });
  };
  if (hand) bindPanel();
  $('#ok').onclick = save;
}
// Zeilen, die beim Bearbeiten als Text gleich bleiben, behalten ihre unsicheren Stellen
function remark(was, text) {
  const left = was.split('\n').filter(l => clean(l) !== l);
  return text.split('\n').map(l => { const i = left.findIndex(o => clean(o).trim() === l.trim()); return i < 0 ? l : left.splice(i, 1)[0]; }).join('\n');
}
function lineEdit(b) {
  const k = b.dataset.line, i = +b.dataset.i, split = k === 'steps' ? paras : lines, join = k === 'steps' ? '\n\n' : '\n', list = split(draft[k]), old = clean(list[i]), t = document.createElement('textarea');
  t.value = old; t.rows = 1; t.className = 'line'; t.setAttribute('aria-label', k === 'steps' ? 'Schritt ' + (i + 1) : 'Zutat'); b.replaceWith(t);
  const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; }; fit(); t.focus(); t.setSelectionRange(old.length, old.length);
  const put = () => { if (t.value !== old) { const l = [...list]; l[i] = t.value.trim(); draft[k] = l.filter(Boolean).join(join); keep(); } };
  t.oninput = () => { fit(); put(); }; t.onkeydown = e => { if (e.key === 'Enter' && k !== 'steps') { e.preventDefault(); t.blur(); } };
  // erst nach dem laufenden Tipp neu zeichnen, sonst geht der Druck auf einen Knopf verloren
  t.onblur = () => { put(); setTimeout(() => { if (shown === 'bearbeiten' && draft && !busy && !document.activeElement?.matches?.('textarea,input')) edit(true); }, 250); };
}
// Das Foto zur Stelle. Die Texterkennung im Browser kennt den Ort genau (x), eine KI schätzt ihn nur. Dann zeigen wir
// einen großen, verschiebbaren Ausschnitt und markieren nichts, statt auf eine falsche Stelle zu zeigen
async function look(box) {
  const w = $('#look'), im = w.querySelector('img'), hit = w.querySelector('i'), [t, l, b, r] = box.b || [0, 0, 0, 1];
  try { im.src = await store.url(box.p); await im.decode(); } catch (e) { console.error(e); return; }
  if (!w.isConnected) return; w.hidden = false; $('#looktip').hidden = false;
  let near = box.x ? 2.2 : 1.5, now = near;
  const show = (z, cx, cy) => { now = z; w.firstElementChild.style.width = z * 100 + '%'; w.scrollLeft = cx * w.scrollWidth - w.clientWidth / 2; w.scrollTop = cy * w.scrollHeight - w.clientHeight / 2; };
  if (box.x && box.b) { hit.hidden = false; Object.assign(hit.style, { top: t * 100 + '%', left: l * 100 + '%', height: (b - t) * 100 + '%', width: (r - l) * 100 + '%' }); }
  show(near, (l + r) / 2, (t + b) / 2);
  w.onclick = e => { const R = w.firstElementChild.getBoundingClientRect(), cx = (e.clientX - R.left) / R.width, cy = (e.clientY - R.top) / R.height; show(now === 1 ? 2.5 : 1, cx, cy); };
}
// Nach dem Speichern bleibt vom Kochstand alles, was noch stimmt
function settled(o, r) {
  const other = k => !o || clean(o[k]) !== clean(r[k]), x = runs[r.id];
  if (other('ingredients')) { delete ticks[r.id]; if (x) x.have = []; }
  if (other('servings')) { delete portions[r.id]; if (x) delete x.n; mem.set('portionen', portions); }
  if (other('steps')) runEnd(r.id); else mem.set('kochen', runs);
}
async function save(e) {
  const d = draft; if (!clean(d.title).trim()) { toast('Gib dem Rezept noch einen Namen.'); return $('#title').focus(); }
  if (busy) return; busy = true; e.target.textContent = 'Wird gespeichert …';
  const { was, isNew, ...r } = d; r.title = r.title.trim(); r.updated = new Date().toISOString(); r.created ||= r.updated;
  const left = spots(r).map(s => s.n); r.unsure = Object.fromEntries(Object.entries(r.unsure || {}).filter(([n, b]) => b && left.includes(+n)));
  const o = find(r.id);
  try {
    await store.put(r); drop(was.filter(p => !r.photos.includes(p)));
    all = find(r.id) ? all.map(x => x.id === r.id ? r : x) : [...all, r];
    draft = hand = spot = null; raw = {}; keep(); settled(o, r);
    go('r-' + r.id); toast('Rezept gespeichert.');
  } catch (err) { e.target.textContent = 'Speichern'; fail('Speichern hat nicht geklappt. Deine Eingaben sind noch da.', err); }
  busy = false;
}
// Erkanntes übernehmen; bei einer weiteren Seite wird angehängt
const nextSpot = () => Math.max(0, ...Object.keys(draft.unsure ||= {}).map(Number), ...spots(draft).map(s => s.n)) + 1;
// „5 kg“: Grund. Vorn steht, was die KI auf dem Blatt gelesen hat
const reason = w => { const m = /^[„"“”»«]([^„"“”»«]+)[“"”»«]\s*[:.,–-]?\s*(.*)$/.exec(w); return m ? `Auf dem Blatt steht wohl „${m[1]}“. ${m[2]}`.trim() : w; };
function fill(p, boxes, photo, notes = {}, exact) {
  for (const k of ['title', 'servings', 'time']) if (!draft[k] && p[k]) draft[k] = p[k];
  if (p.ingredients) draft.ingredients = [draft.ingredients.trim(), p.ingredients].filter(Boolean).join('\n');
  if (p.steps) draft.steps = [draft.steps.trim(), p.steps].filter(Boolean).join('\n\n');
  for (const n in boxes) draft.unsure[n] = photo ? { p: photo, ...(boxes[n] ? { b: boxes[n] } : {}), ...(exact ? { x: 1 } : {}), ...(notes[n] ? { w: notes[n] } : {}) } : null;
  draft.cat ||= Rezept.guess(clean(draft.title)); raw = {}; spot = null; keep();
}
const verdict = () => { const n = spots(draft).length; return n ? '' : 'Alles gelesen. Wirf noch kurz einen Blick darüber.'; };

// ---------- Handschrift, wenn keine KI eingerichtet ist oder sie nicht antwortet
let handMsg = '';
const panel = () => `<section class="hand"><h2>Das sieht nach Handschrift aus</h2><img data-p="${esc(hand)}" alt="Foto vom Rezept">${handMsg ? `<p role="status">${esc(handMsg)}</p>` : ''}
  ${reader() ? `<button class="main" id="ask">Mit ${aiName} lesen</button>` : Gemini.usable ? '<p>Handschrift liest Gemini für dich. Dafür brauchst du einmal einen Schlüssel.</p><button class="main" id="setup">Gemini einrichten</button>' : ''}
  <details><summary>Mit ChatGPT oder einer anderen KI lesen</summary><ol><li><button class="second" id="copy">Auftrag kopieren</button></li><li>Auftrag und Foto bei der KI einfügen und abschicken.</li><li>Die Antwort hier einfügen.</li></ol><textarea id="raw" rows="5" aria-label="Antwort der KI"></textarea><button class="second" id="split">Übernehmen</button></details>
  <button class="link" id="nohand">Selbst abtippen</button></section>`;
function bindPanel() {
  if ($('#ask')) $('#ask').onclick = () => reread(hand); if ($('#setup')) $('#setup').onclick = () => go('einstellungen');
  $('#copy').onclick = () => navigator.clipboard.writeText(TASK).then(() => toast('Auftrag kopiert.'), () => { $('#raw').value = TASK; $('#raw').select(); toast('Bitte den Auftrag aus dem Feld kopieren.'); });
  $('#split').onclick = () => { const t = $('#raw').value.trim(); if (!t || t === TASK) { $('#raw').focus(); return toast('Füge zuerst die Antwort ein.'); } const { p, boxes, notes } = Rezept.answer(t, nextSpot()); fill(p, boxes, hand, notes); hand = null; edit(); scrollTo(0, 0); toast(verdict() || 'Übernommen.'); };
  $('#nohand').onclick = () => { hand = null; edit(); $('#title').focus(); };
}
async function askAI(id, signal) {
  const img = await (await fetch(await store.url(id))).blob();
  const { text } = await reader()(TASK + PLACES, { images: img.type.startsWith('image/') ? img : new Blob([img], { type: 'image/jpeg' }), signal });
  const a = Rezept.answer(text, nextSpot()); if (!a.p.ingredients && !a.p.steps) throw Object.assign(new Error('leer'), { code: 'empty' }); return a;
}
const why = e => e.code === 'empty' ? 'Auf dem Foto war kein Rezept lesbar. Versuch ein schärferes Foto.' : (GERR[e.code] || 'Das Lesen hat nicht geklappt. Versuch es noch mal.') + (e.detail ? ` (Google meldet: ${e.detail})` : '');
// ---------- Lesen läuft im Hintergrund: man kann stöbern, kochen oder abbrechen. job ist immer nur der aktuelle Lesevorgang
let job = null;
function begun(text, isNew) { handMsg = ''; job = { text, isNew, ctl: new AbortController() }; return job; }
function say(j, text, p) {
  Object.assign(j, { text, p }); if (job !== j || shown !== 'bearbeiten') return;
  const h = $('.wait h2'), b = $('#bar'); if (h && h.textContent !== text) h.textContent = text; if (b) p == null ? b.removeAttribute('value') : b.value = p;
}
function waiting() {
  app.innerHTML = `<div class="wrap"><div class="top">${X('close')}</div><div class="wait"><h2 role="status">${esc(job.text)}</h2><progress id="bar" aria-label="Fortschritt"></progress><button class="second wide" id="away">Solange weiterstöbern</button><button class="link" id="stop">Abbrechen</button></div></div>`;
  if (job.p != null) $('#bar').value = job.p; $('#away').onclick = $('#close').onclick = () => { pos = 0; go('liste'); }; $('#stop').onclick = cancel;
}
function cancel() {
  const j = job; if (!j) return; job = null; j.ctl.abort();
  if (j.isNew) { const photo = draft.photos.at(-1); discard(); hand = photo || null; } else { hand = null; if (shown === 'bearbeiten') edit(); else home(); toast('Lesen abgebrochen.'); }
}
function ended(j, msg, label, fn) {
  job = null; keep();
  if (shown === 'bearbeiten') { edit(); scrollTo(0, 0); if (msg) toast(msg, label, fn); return; }
  if (shown === 'liste' && document.activeElement?.id !== 'q') { const y = scrollY; home(); scrollTo(0, y); }
  toast(hand ? 'Das Rezept ließ sich nicht lesen.' : 'Das Rezept ist fertig gelesen.', 'Ansehen', () => go('bearbeiten'));
}
// Ein Foto noch einmal mit KI lesen. Ohne Angabe ersetzt das den bisherigen Text
async function reread(one) {
  if (busy || job) return; const d = draft, old = structuredClone(d), list = one ? [one] : [...d.photos], j = begun(`${aiName} liest das Rezept …`, false);
  edit(); scrollTo(0, 0);
  try {
    const got = []; for (const p of list) { got.push([p, await askAI(p, j.ctl.signal)]); if (job !== j) return; }
    if (!one) Object.assign(d, { title: '', ingredients: '', steps: '', servings: '', time: '', unsure: {} });
    for (const [p, a] of got) { // Nummern neu vergeben, damit mehrere Seiten sich nicht überschneiden
      const base = nextSpot(), boxes = {}, notes = {}; let k = 0; const map = {};
      for (const f of ['title', 'ingredients', 'steps']) a.p[f] = a.p[f].replace(Rezept.SPOT, (m, c, t) => { const n = c.charCodeAt(0) - 0xE100; map[n] ??= base + k++; boxes[map[n]] = a.boxes[n]; notes[map[n]] = a.notes[n]; return '\uE000' + String.fromCharCode(0xE100 + map[n]) + t + '\uE001'; });
      fill(a.p, boxes, p, notes);
    }
    hand = null; if (one) ended(j, verdict()); else ended(j, 'Neu gelesen.', 'Rückgängig', () => { if (draft === d) { Object.assign(d, old); keep(); edit(); } });
  } catch (e) { if (job !== j) return; console.error(e); handMsg = why(e); if (!one) hand = null; else hand = one; ended(j, one ? '' : handMsg); }
}

// ---------- Foto: Rahmen vorschlagen, dann liest die App von selbst
let shot, box;
const pick = () => { $('#pick').value = ''; $('#pick').click(); };
$('#pick').onchange = e => incoming(e.target.files[0]);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); incoming([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
addEventListener('paste', e => incoming([...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'))));
async function incoming(f) {
  if (!f || busy || !all) return;
  if (job) { toast('Das letzte Rezept wird noch gelesen.'); return go('bearbeiten'); }
  if (draft && shown !== 'bearbeiten') { toast(`Erst „${clean(draft.title) || 'Neues Rezept'}“ speichern oder verwerfen.`); return go('bearbeiten'); }
  try { shot = await Scan.load(f); } catch (err) { return fail('Dieses Bild lässt sich nicht öffnen.', err); }
  box = Scan.paper(shot); Scan.start().catch(() => {}); go('foto');
}
function photo() {
  if (!shot) return go(draft ? 'bearbeiten' : 'liste');
  app.innerHTML = `<div class="shoot"><div class="top">${X('x')}<button class="link" id="rot">Drehen</button></div>
  <div class="crop"><div class="clip"><div></div></div><div class="box"><i data-c="nw"></i><i data-c="ne"></i><i data-c="sw"></i><i data-c="se"></i></div></div>
  <h2>Ist das Rezept ganz im Rahmen?</h2></div><div class="bar night"><div><button class="main" id="take">Übernehmen</button></div></div>`;
  const b = $('.box'), shade = $('.clip div'); $('.crop').prepend(shot);
  const draw = () => { for (const el of [b, shade]) Object.assign(el.style, { left: box.x * 100 + '%', top: box.y * 100 + '%', width: box.w * 100 + '%', height: box.h * 100 + '%' }); };
  draw();
  b.onpointerdown = e => {
    e.preventDefault(); b.setPointerCapture(e.pointerId);
    const c = e.target.dataset.c || '', s = { ...box }, X = e.clientX, Y = e.clientY, R = shot.getBoundingClientRect(), lim = (v, a, z) => Math.max(a, Math.min(z, v)), M = .08;
    b.onpointermove = v => {
      const dx = (v.clientX - X) / R.width, dy = (v.clientY - Y) / R.height; let l = s.x, t = s.y, r = s.x + s.w, u = s.y + s.h;
      if (!c) { l = lim(l + dx, 0, 1 - s.w); t = lim(t + dy, 0, 1 - s.h); r = l + s.w; u = t + s.h; }
      if (c.includes('w')) l = lim(l + dx, 0, r - M); if (c.includes('e')) r = lim(r + dx, l + M, 1);
      if (c.includes('n')) t = lim(t + dy, 0, u - M); if (c.includes('s')) u = lim(u + dy, t + M, 1);
      box = { x: l, y: t, w: r - l, h: u - t }; draw();
    };
    b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; };
  };
  $('#x').onclick = () => { shot = null; go(draft ? 'bearbeiten' : 'liste'); };
  $('#rot').onclick = () => { shot = Scan.rotate(shot); box = Scan.paper(shot); photo(); };
  $('#take').onclick = take;
}
// Sauberer Druck liegt über 90. Darunter liest eine KI besser, ohne KI nehmen wir auch mittelmäßigen Text an und markieren Unsicheres
const sureFrom = () => reader() ? 85 : 62;
async function take() {
  if (busy || job) return; const cut = Scan.crop(shot, box), isNew = !draft, d = draft ||= blank(), j = begun('Das Rezept wird gelesen …', isNew); shot = null;
  d.unsure ||= {}; hand = spot = null; history.replaceState(null, '', '#bearbeiten'); route();
  let id, msg = '', o = null;
  try { id = await store.addPhoto(await Scan.jpeg(cut)); if (job !== j) return drop([id]); d.photos.push(id); keep(); } catch (e) { if (job !== j) return; console.error(e); msg = 'Das Foto konnte nicht gespeichert werden.'; }
  try { o = await Scan.read(cut, p => say(j, j.text, p)); } catch (e) { console.error(e); }
  if (job !== j) return;
  const p = o && o.words > 5 ? Rezept.parse(o.rows) : null;
  if (p && o.sure >= sureFrom() && (p.ingredients || p.steps)) { const boxes = Rezept.place(p, o.list, nextSpot()); fill(p, boxes, id, {}, true); msg ||= verdict(); }
  else if (id) {
    hand = id;
    if (reader()) { say(j, `${aiName} liest das Rezept …`);
      try { const a = await askAI(id, j.ctl.signal); if (job !== j) return; fill(a.p, a.boxes, id, a.notes); hand = null; msg ||= verdict(); } catch (e) { if (job !== j) return; console.error(e); handMsg = why(e); } }
  }
  ended(j, msg);
}

// ---------- Sicherung
const b64 = async id => { const b = await (await fetch(await store.url(id))).blob(); return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); };
async function backup() {
  toast('Sicherung wird erstellt …');
  try {
    const out = []; let lost = 0;
    for (const r of all) { const ph = []; for (const p of r.photos || []) try { ph.push(await b64(p)); } catch { ph.push(''); lost++; } out.push({ ...r, photos: ph, photoIds: r.photos }); }
    const d = new Date(), name = `rezepte-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}.json`, blob = new Blob([JSON.stringify({ kuechenapp: 1, recipes: out })], { type: 'application/json' });
    if (window.claude?.use) { const dl = await claude.use('downloads'); if (!dl) throw new Error('downloads fehlt'); await dl.save({ filename: name, data: blob }); }
    else { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    toast(lost ? `Gesichert, aber ${lost === 1 ? 'ein Foto fehlt' : lost + ' Fotos fehlen'} darin.` : 'Sicherung erstellt.');
  } catch (e) { fail('Die Sicherung wurde nicht gespeichert.', e); }
}
$('#restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (!d.kuechenapp || !Array.isArray(d.recipes)) throw new Error('falsche Datei');
    let n = 0; const S = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    for (const r of d.recipes) {
      if (!S(r.title) || find(r.id)) continue;
      const photos = [], ids = {}, unsure = {};
      for (const [i, u] of (r.photos || []).entries()) { const m = /^data:image\/jpeg;base64,([\w+/=]+)$/.exec(u); if (m) { const id = await store.addPhoto(new Blob([Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))], { type: 'image/jpeg' })); photos.push(id); if (r.photoIds?.[i]) ids[r.photoIds[i]] = id; } }
      for (const k in r.unsure || {}) { const u = r.unsure[k]; if (/^\d{1,3}$/.test(k) && ids[u?.p] && (u.b == null || Array.isArray(u.b) && u.b.length === 4 && u.b.every(Number.isFinite))) unsure[k] = { p: ids[u.p], ...(u.b ? { b: u.b } : {}), ...(u.x ? { x: 1 } : {}), ...(typeof u.w === 'string' ? { w: u.w.slice(0, 200) } : {}) }; }
      await store.put({ id: /^[a-z0-9]{6,40}$/.test(r.id) ? r.id : uid(), title: S(r.title), cat: CATS.includes(r.cat) ? r.cat : '', servings: S(r.servings), time: S(r.time), ingredients: S(r.ingredients), steps: S(r.steps), photos, unsure, created: S(r.created), updated: S(r.updated) }); n++;
    }
    toast(n ? `${n} ${n === 1 ? 'Rezept' : 'Rezepte'} eingelesen.` : 'Alle Rezepte aus der Sicherung sind schon da.');
  } catch (err) { fail('Diese Datei ist keine lesbare Sicherung.', err); }
};

// ---------- Start
function route() {
  const h = location.hash.slice(1), was = shown; if (busy && h !== 'bearbeiten') return;
  if (was === 'liste') pos = scrollY;
  if (was !== h && Date.now() - told > 700) $('#toast').className = '';
  shown = /^[rk]-/.test(h) || ['bearbeiten', 'foto', 'einstellungen', 'test'].includes(h) ? h : 'liste';
  document.body.className = shown === 'foto' ? 'dark' : '';
  if (!h.startsWith('k-')) { lock?.release?.(); lock = null; }
  if (h.startsWith('r-')) view(h.slice(2)); else if (h.startsWith('k-')) cook(h.slice(2)); else if (h === 'bearbeiten') edit(); else if (h === 'foto') photo(); else if (h === 'einstellungen') settings(); else if (h === 'test') Dev.show(app, { sureFrom, TASK, PLACES, reader, aiName, why, esc, html, go, toast, X }); else home();
  if (was !== shown) scrollTo(0, shown === 'liste' ? pos : 0);
}
function problem(e) {
  console.error(e); if (all) return toast('Die Verbindung zum Speicher ist unterbrochen.');
  app.innerHTML = '<div class="wrap load"><h2>Rezepte nicht erreichbar</h2><p>Der Speicher antwortet gerade nicht. Deine Rezepte sind nicht gelöscht. Lade die Seite neu.</p></div>';
}
if (window.claude?.use) claude.use('sample').then(async f => { if (f && (await f.limits()).images) { ai = f; if (hand && shown === 'bearbeiten' && !busy) edit(true); } }).catch(() => {});
(async () => {
  try {
    store = await Store.open();
    await store.watch(list => {
      const first = !all; all = list.filter(r => r && r.title).map(r => ({ ...r, ingredients: r.ingredients || '', steps: r.steps || '' }));
      // Wurde die App beim Lesen geschlossen, liegt das Foto noch ungelesen im Entwurf
      if (first && draft?.photos?.length && !clean(draft.title + draft.ingredients + draft.steps).trim()) { hand = draft.photos.at(-1); handMsg = 'Das Lesen wurde unterbrochen. Das Foto ist noch da.'; }
      if (first) { addEventListener('hashchange', route); return route(); }
      if (shown === 'liste') document.activeElement?.id === 'q' ? items() : home();
      else if (shown === 'einstellungen' && !$('#gkey')?.value) settings();
      else if (shown.startsWith('r-')) { const y = scrollY; view(shown.slice(2)); scrollTo(0, y); }
    }, problem);
  } catch (e) { problem(e); }
})();
}
