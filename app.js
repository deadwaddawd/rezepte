{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const CATS = ['Hauptgericht', 'Suppe & Salat', 'Beilage', 'Backen', 'Nachtisch', 'Frühstück', 'Getränk', 'Sonstiges'];
const snap = matchMedia('(pointer:coarse)').matches ? 'Rezept fotografieren' : 'Rezeptfoto auswählen';
const TASK = `Lies das handgeschriebene Rezept auf dem Foto und schreibe es ab. Antworte nur mit dem Rezept als einfachem Text in genau dieser Form, ohne Einleitung und ohne Formatierung:

Name des Rezepts
Für 4 Portionen
Dauer: 45 Minuten
Zutaten:
250 g Mehl
1 TL Salz
Zubereitung:
1. Erster Schritt.
2. Zweiter Schritt.

Lass Portionen oder Dauer weg, wenn sie nicht auf dem Foto stehen. Eine Zutat pro Zeile. Erfinde nichts dazu. Schreibe [?] hinter jedes Wort und jede Menge, bei der du dir nicht sicher bist.`;
let ai = null;
const reader = () => Gemini.usable ? (Gemini.key() ? Gemini.read : null) : ai, aiName = Gemini.usable ? 'Gemini' : 'Claude';
const mem = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let store, all = null, q = '', cat = '', draft = mem.get('entwurf'), shown = '', hand = null, busy = false, pos = 0;
const ticks = {}, portions = {};

// ---------- Hinweisleiste mit Rückgängig
let tt, expire;
function toast(text, label, fn, late) {
  clearTimeout(tt); expire?.(); expire = late;
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>` + (label ? `<button id="undo">${esc(label)}</button>` : ''); t.className = 'on';
  const shut = () => { t.className = ''; };
  if (label) $('#undo').onclick = () => { clearTimeout(tt); expire = null; shut(); fn(); };
  tt = setTimeout(() => { shut(); expire?.(); expire = null; }, label ? 8000 : 4500);
}
const fail = (what, e) => { console.error(e); toast(what); };
const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
async function pics(root = app) { for (const i of root.querySelectorAll('img[data-p]')) { const id = i.dataset.p; i.onerror = () => { i.hidden = true; }; store.url(id).then(u => { i.src = u; }, () => { i.hidden = true; }); } }

// ---------- Liste
function hits() {
  const w = norm(q).split(/\s+/).filter(Boolean);
  return all.filter(r => !cat || r.cat === cat)
    .map(r => ({ r, t: norm(r.title), a: norm([r.title, r.cat, r.ingredients, r.steps].join(' ')) }))
    .filter(x => w.every(k => x.a.includes(k)))
    .sort((x, y) => (w.length ? w.every(k => y.t.includes(k)) - w.every(k => x.t.includes(k)) : 0) || x.r.title.localeCompare(y.r.title, 'de')).map(x => x.r);
}
const line = r => [r.cat, r.time, r.servings && r.servings + (r.servings == 1 ? ' Portion' : ' Portionen')].filter(Boolean).map(esc).join(', ');
function items() {
  const h = hits();
  $('#list').innerHTML = h.map(r => `<li><a href="#r-${esc(r.id)}"><div><h2>${esc(r.title)}</h2><p>${line(r)}</p></div>${r.photos?.[0] ? `<img data-p="${esc(r.photos[0])}" alt="" loading="lazy">` : ''}</a></li>`).join('')
    || `<li><p class="load">Kein Rezept gefunden.<br><button class="link" id="reset">Alle Rezepte zeigen</button></p></li>`;
  if ($('#reset')) $('#reset').onclick = () => { q = cat = ''; home(); };
  pics($('#list'));
}
function home() {
  const have = CATS.filter(c => all.some(r => r.cat === c));
  if (cat && !have.includes(cat)) cat = '';
  app.innerHTML = `<header class="cloth"><div class="wrap"><h1>Meine Rezepte</h1>${all.length ? `<input id="q" type="search" aria-label="Rezepte durchsuchen" placeholder="Suchen, auch nach Zutaten" value="${esc(q)}">` : ''}</div></header>
  <div class="wrap">${draft ? `<div class="note"><p><b>${esc(draft.title || 'Neues Rezept')}</b> ist noch nicht gespeichert.</p><button class="link" id="cont">Weiter bearbeiten</button> <button class="link" id="drop">Verwerfen</button></div>` : ''}
  ${all.length ? `${have.length > 1 ? `<div class="cats">${['', ...have].map(c => `<button data-c="${esc(c)}" aria-pressed="${c === cat}">${esc(c || 'Alle')}</button>`).join('')}</div>` : ''}<ul class="list" id="list"></ul>`
    : `<div class="empty"><div class="sheet" aria-hidden="true">Omas Rezepte<i></i><i style="width:70%"></i><i style="width:85%"></i></div><h2>Fotografiere dein erstes Rezept</h2><p>Der Text wird erkannt, du prüfst ihn kurz, und das Rezept ist gespeichert.</p></div>`}
  <div style="margin:-90px 0 110px">${Gemini.usable ? `<details id="gem"><summary>Gemini einrichten</summary>${Gemini.key() ? '<p>Der Schlüssel ist gespeichert. Handschrift liest jetzt Gemini.</p><button class="second" id="gdel">Schlüssel entfernen</button>' : '<p>Mit einem eigenen Schlüssel aus <a class="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> liest die App Handschrift direkt. Er bleibt in diesem Browser und kommt nicht in die Sicherung.</p><label class="f" for="gkey">Gemini-Schlüssel</label><input class="t" id="gkey" type="password" autocomplete="off" spellcheck="false"><p id="gmsg" role="status"></p><button class="second" id="gsave">Prüfen und speichern</button>'}</details>` : ''}<details><summary>Sicherung und Speicherort</summary><p>${store.shared ? 'Deine Rezepte liegen in dieser Seite und sind auf jedem Gerät da, auf dem du sie öffnest.' : 'Deine Rezepte liegen nur in diesem Browser auf diesem Gerät. Lade ab und zu eine Sicherung herunter.'}</p>${all.length ? '<button class="second" id="save">Sicherung herunterladen</button> ' : ''}<button class="second" id="load">Sicherung einlesen</button></details></div></div>
  <div class="bar"><div><button class="main" id="photo">${snap}</button><button class="second" id="type">Eintippen</button></div></div>`;
  if (all.length) { items(); $('#q').oninput = e => { q = e.target.value; items(); }; }
  app.querySelectorAll('.cats button').forEach(b => b.onclick = () => { cat = b.dataset.c; app.querySelectorAll('.cats button').forEach(x => x.setAttribute('aria-pressed', x === b)); items(); });
  $('#photo').onclick = () => pick(); $('#type').onclick = () => begin();
  if (draft) { $('#cont').onclick = () => go('bearbeiten'); $('#drop').onclick = () => discard(); }
  if ($('#gsave')) $('#gsave').onclick = async e => {
    const v = $('#gkey').value.trim(), m = $('#gmsg'); if (!v) return $('#gkey').focus();
    e.target.disabled = true; m.textContent = 'Wird geprüft …';
    try { await Gemini.save(v); home(); $('#gem').open = true; toast('Schlüssel gespeichert.'); } catch (x) { m.textContent = GERR[x.code] || 'Der Schlüssel ließ sich nicht prüfen.'; e.target.disabled = false; }
  };
  if ($('#gdel')) $('#gdel').onclick = async () => { await Gemini.save(''); home(); $('#gem').open = true; toast('Schlüssel entfernt.'); };
  if ($('#save')) $('#save').onclick = backup; $('#load').onclick = () => $('#restore').click();
}

// ---------- Ein Rezept
function view(id) {
  const r = all.find(x => x.id === id);
  if (!r) { app.innerHTML = `<div class="wrap load"><p>Dieses Rezept gibt es nicht mehr.</p><button class="main" id="b">Alle Rezepte</button></div>`; $('#b').onclick = () => go('liste'); return; }
  const base = parseInt(r.servings) || 0, n = portions[id] || base, f = base ? n / base : 1, tick = ticks[id] ||= new Set();
  const ing = r.ingredients.split('\n').filter(s => s.trim()), steps = r.steps.split(/\n\s*\n/).filter(s => s.trim());
  const sub = s => s.length < 45 && /:$/.test(s.trim());
  app.innerHTML = `<header class="cloth" style="padding-top:4px"><div class="wrap"><div class="top"><button class="link" id="b">Alle Rezepte</button><button class="link" id="e">Bearbeiten</button></div><h1 style="margin:8px 0 0;overflow-wrap:anywhere">${esc(r.title)}</h1><p class="meta">${[r.cat, r.time].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('')}</p></div></header>
  <div class="wrap">${ing.length ? `<section class="sec"><div class="row"><h2>Zutaten</h2>${base ? `<div class="step"><button id="m" aria-label="Eine Portion weniger">−</button><b>${n} ${n === 1 ? 'Portion' : 'Portionen'}</b><button id="p" aria-label="Eine Portion mehr">+</button></div>` : ''}</div><ul class="ings">${ing.map((s, i) => sub(s) ? `<li class="h">${esc(s)}</li>` : `<li><label><input type="checkbox" data-i="${i}" ${tick.has(i) ? 'checked' : ''}><span>${esc(Rezept.scale(s.trim(), f))}</span></label></li>`).join('')}</ul></section>` : ''}
  ${steps.length ? `<section class="sec"><h2>Zubereitung</h2><ol class="steps">${steps.map(s => `<li><span>${esc(s).replace(/\n/g, '<br>')}</span></li>`).join('')}</ol></section>` : ''}
  ${r.photos?.length ? `<section class="sec"><h2>Originalfoto</h2><div class="pics">${r.photos.map((p, i) => `<img data-p="${esc(p)}" alt="Foto ${i + 1} vom Originalrezept">`).join('')}</div></section>` : ''}
  <div class="end"><button class="second" id="c">Text kopieren</button><button class="link" id="d">Rezept löschen</button></div></div>`;
  pics();
  $('#b').onclick = () => go('liste'); $('#e').onclick = () => begin(r);
  app.querySelectorAll('.ings input').forEach(x => x.onchange = () => tick[x.checked ? 'add' : 'delete'](+x.dataset.i));
  if (base) { const set = (k, b) => { portions[id] = Math.max(1, Math.min(99, k)); const y = scrollY; view(id); scrollTo(0, y); $(b).focus(); }; $('#m').onclick = () => set(n - 1, '#m'); $('#p').onclick = () => set(n + 1, '#p'); }
  $('#c').onclick = () => navigator.clipboard.writeText([r.title, n ? n + (n === 1 ? ' Portion' : ' Portionen') : '', ing.map(s => Rezept.scale(s, f)).join('\n'), r.steps].filter(Boolean).join('\n\n')).then(() => toast('Rezept kopiert.'), () => toast('Kopieren hat nicht geklappt.'));
  $('#d').onclick = async () => {
    try { await store.del(id); } catch (e) { return fail('Löschen hat nicht geklappt. Bitte noch mal versuchen.', e); }
    go('liste');
    toast(`„${r.title}“ gelöscht.`, 'Rückgängig', () => store.put(r).catch(e => fail('Zurückholen hat nicht geklappt.', e)), () => (r.photos || []).forEach(p => store.delPhoto(p).catch(() => {})));
  };
  try { navigator.wakeLock?.request('screen').then(l => { lock?.release(); lock = l; }).catch(() => {}); } catch {}
}
let lock;

// ---------- Bearbeiten
const keep = () => mem.set('entwurf', draft);
function begin(r) {
  const fresh = () => { draft = r ? { ...r, photos: [...(r.photos || [])], was: [...(r.photos || [])] } : { id: uid(), isNew: true, title: '', cat: '', servings: '', time: '', ingredients: '', steps: '', photos: [], was: [] }; hand = null; keep(); };
  if (draft && draft.id !== r?.id) { if (r) { toast(`Erst „${draft.title || 'Neues Rezept'}“ speichern oder verwerfen.`); return go('bearbeiten'); } }
  else if (!draft) fresh();
  go('bearbeiten');
}
function drop(list) { list.forEach(p => store.delPhoto(p).catch(() => {})); }
function discard() {
  const d = draft; draft = null; hand = null; keep(); go('liste');
  toast('Änderungen verworfen.', 'Rückgängig', () => { if (draft) drop(d.photos.filter(p => !d.was.includes(p))); else { draft = d; keep(); go('bearbeiten'); } }, () => drop(d.photos.filter(p => !d.was.includes(p))));
}
function edit() {
  if (!draft) return go('liste');
  const d = draft;
  app.innerHTML = `<div class="wrap form"><div class="top"><button class="link" id="x">Verwerfen</button></div><h1>${d.isNew ? 'Neues Rezept' : 'Rezept bearbeiten'}</h1>
  ${hand ? `<section class="hand"><h2>Handschrift übernehmen</h2>
    <img data-p="${esc(hand)}" alt="Foto vom handgeschriebenen Rezept">
    ${reader() ? `<div class="end" style="padding:14px 0 4px"><button class="main" id="ask">Handschrift mit ${aiName} lesen</button></div><p id="aimsg" role="status">${Gemini.usable ? 'Das Foto geht dafür an Google. In der Gratisstufe darf Google es zur Verbesserung seiner Produkte nutzen.' : 'Das Foto geht dafür an Claude und zählt zu deinem normalen Claude-Kontingent.'}</p>` : Gemini.usable ? '<p style="margin:14px 0 4px">Mit einem eigenen Gemini-Schlüssel liest die App Handschrift direkt. Du trägst ihn in der Liste unter „Gemini einrichten“ ein.</p>' : ''}
    <details ${reader() ? '' : 'open'}><summary>Mit ChatGPT oder einer anderen KI lesen</summary>
    <ol><li><button class="second" id="ask2">Auftrag kopieren</button></li><li>Auftrag und Foto bei der KI einfügen und abschicken.</li><li>Die Antwort hier einfügen.</li></ol>
    <label class="f" for="raw">Antwort der KI</label><textarea id="raw" rows="6"></textarea>
    <div class="end" style="padding:12px 0 0"><button class="second" id="split">Auf die Felder verteilen</button></div></details>
    <button class="link" id="nohand">Selbst abtippen</button></section>` : ''}
  <label class="f" for="title">Name</label><input class="t" id="title" data-k="title" value="${esc(d.title)}" autocomplete="off" enterkeyhint="next">
  <label class="f" for="cat">Kategorie</label><select id="cat" data-k="cat"><option value="">Keine</option>${CATS.map(c => `<option ${c === d.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
  <div class="two"><div><label class="f" for="servings">Portionen</label><input class="t" id="servings" data-k="servings" inputmode="numeric" value="${esc(d.servings)}"></div><div><label class="f" for="time">Dauer</label><input class="t" id="time" data-k="time" value="${esc(d.time)}"></div></div>
  <label class="f" for="ingredients">Zutaten <small>eine pro Zeile</small></label><textarea id="ingredients" data-k="ingredients" rows="9">${esc(d.ingredients)}</textarea>
  <label class="f" for="steps">Zubereitung <small>Leerzeile trennt Schritte</small></label><textarea id="steps" data-k="steps" rows="11">${esc(d.steps)}</textarea>
  <h2 style="margin-top:28px">Originalfoto</h2><div class="pics">${d.photos.map((p, i) => `<div><img data-p="${esc(p)}" alt="Foto ${i + 1}"><button class="link" data-rm="${i}">Foto entfernen</button></div>`).join('')}</div>
  <button class="second" id="more">${d.photos.length ? 'Weitere Seite hinzufügen' : 'Foto hinzufügen'}</button></div>
  <div class="bar"><div><button class="main" id="ok">Rezept speichern</button></div></div>`;
  pics();
  app.querySelectorAll('[data-k]').forEach(i => i.oninput = () => { d[i.dataset.k] = i.value; keep(); });
  $('#x').onclick = discard; $('#more').onclick = () => pick();
  app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    const i = +b.dataset.rm, p = d.photos[i]; d.photos.splice(i, 1); if (hand === p) hand = null; keep(); const y = scrollY; edit(); scrollTo(0, y);
    toast('Foto entfernt.', 'Rückgängig', () => { if (draft === d) { d.photos.splice(i, 0, p); keep(); edit(); } }, () => { if (!d.was.includes(p)) drop([p]); });
  });
  if (hand) {
    if (reader()) $('#ask').onclick = askAI;
    $('#ask2').onclick = () => navigator.clipboard.writeText(TASK).then(() => toast('Auftrag kopiert.'), () => { $('#raw').value = TASK; $('#raw').select(); toast('Bitte den Auftrag aus dem Feld unten kopieren.'); });
    $('#split').onclick = () => { const t = $('#raw').value.trim(); if (!t || t === TASK.trim()) { $('#raw').focus(); return toast('Füge zuerst die Antwort ein.'); } fill(Rezept.parse(t)); hand = null; edit(); scrollTo(0, 0); toast('Verteilt. Bitte kurz mit dem Foto vergleichen.'); };
    $('#nohand').onclick = () => { hand = null; edit(); $('#title').focus(); };
  }
  $('#ok').onclick = async e => {
    if (!d.title.trim()) { toast('Gib dem Rezept noch einen Namen.'); return $('#title').focus(); }
    if (busy) return; busy = true; e.target.textContent = 'Wird gespeichert …';
    const { was, isNew, ...r } = d; r.title = r.title.trim(); r.updated = new Date().toISOString(); r.created ||= r.updated;
    try {
      await store.put(r);
      drop(was.filter(p => !r.photos.includes(p)));
      if (!all.some(x => x.id === r.id)) all = [...all, r]; else all = all.map(x => x.id === r.id ? r : x);
      draft = null; hand = null; keep(); delete ticks[r.id]; delete portions[r.id];
      go('r-' + r.id); toast('Rezept gespeichert.');
    } catch (err) { e.target.textContent = 'Rezept speichern'; fail('Speichern hat nicht geklappt. Deine Eingaben sind noch da.', err); }
    busy = false;
  };
}
const GERR = { key: 'Google nimmt den Schlüssel nicht an. Bitte prüfe ihn.', quota: 'Das Gratis-Kontingent bei Google ist gerade aufgebraucht. Versuch es später noch mal.', busy: 'Gemini ist gerade nicht erreichbar. Versuch es später noch mal.', net: 'Keine Verbindung zu Google.' };
async function askAI() {
  if (busy) return; const d = draft, id = hand, b = $('#ask'), m = $('#aimsg'); busy = true; b.disabled = true; b.textContent = 'Wird gelesen …'; $('#ok').disabled = $('#x').disabled = true;
  let err = '';
  try {
    const img = await (await fetch(await store.url(id))).blob();
    const { text } = await reader()(TASK, { images: img.type.startsWith('image/') ? img : new Blob([img], { type: 'image/jpeg' }), onText: () => { m.textContent = 'Das Rezept wird abgeschrieben …'; } });
    const p = Rezept.parse(text);
    if (!p.ingredients && !p.steps) err = 'Auf dem Foto war kein Rezept lesbar. Versuch ein schärferes Foto.';
    else if (draft === d) { fill(p); hand = null; const open = (text.match(/\[\?\]/g) || []).length; busy = false; if (shown === 'bearbeiten') { edit(); scrollTo(0, 0); } return toast(open ? `Übernommen. Unsichere Stellen sind mit [?] markiert: ${open}.` : 'Übernommen. Bitte kurz mit dem Foto vergleichen.'); }
  } catch (e) {
    console.error(e);
    err = { not_granted: 'Claude darf hier nicht lesen. Du kannst unten eine andere KI nutzen.', rate_limited: 'Dein Claude-Kontingent ist gerade aufgebraucht. Versuch es später noch mal.', session_expired: 'Bitte melde dich neu bei Claude an.', ...GERR }[e.code] || 'Das Lesen hat nicht geklappt. Versuch es noch mal.';
  }
  busy = false; if (!b.isConnected) return; b.disabled = $('#ok').disabled = $('#x').disabled = false; b.textContent = 'Noch mal versuchen'; m.textContent = err;
}
function fill(p) {
  for (const k of ['title', 'servings', 'time']) if (!draft[k] && p[k]) draft[k] = p[k];
  if (p.ingredients) draft.ingredients = [draft.ingredients.trim(), p.ingredients].filter(Boolean).join('\n');
  if (p.steps) draft.steps = [draft.steps.trim(), p.steps].filter(Boolean).join('\n\n');
  keep();
}

// ---------- Foto: zuschneiden, dann lesen
let shot, box;
const pick = () => { $('#pick').value = ''; $('#pick').click(); };
$('#pick').onchange = e => take1(e.target.files[0]);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); take1([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
addEventListener('paste', e => take1([...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'))));
async function take1(f) {
  if (!f || busy || !all) return;
  try { shot = await Scan.load(f); } catch (err) { return fail('Dieses Bild lässt sich nicht öffnen.', err); }
  box = { x: .04, y: .04, w: .92, h: .92 }; Scan.start().catch(() => {}); go('foto');
}
function photo() {
  if (!shot) return go(draft ? 'bearbeiten' : 'liste');
  app.innerHTML = `<div class="wrap"><div class="top"><button class="link" id="x">Abbrechen</button><button class="link" id="rot">Drehen</button></div><h2>Rahmen um das Rezept ziehen</h2>
  <div class="crop"><div class="clip"></div><div class="box"><i data-c="nw"></i><i data-c="ne"></i><i data-c="sw"></i><i data-c="se"></i></div></div>
  <div class="choice"><button class="main" id="print">Gedruckten Text lesen</button><button class="second" id="hw">Es ist Handschrift</button><button class="link" id="only">Nur das Foto übernehmen</button></div></div>`;
  const holder = $('.crop'), b = $('.box'), clip = $('.clip'); holder.prepend(shot);
  b.style.boxShadow = 'none'; const shade = document.createElement('div'); shade.style.cssText = 'position:absolute;box-shadow:0 0 0 9999px #0b122899'; clip.append(shade);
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
  $('#rot').onclick = () => { shot = Scan.rotate(shot); box = { x: .04, y: .04, w: .92, h: .92 }; photo(); };
  $('#print').onclick = () => take('print'); $('#hw').onclick = () => take('hand'); $('#only').onclick = () => take('only');
}
async function take(how) {
  if (busy) return; busy = true;
  const mine = shot, cut = Scan.crop(shot, box), c = $('.choice');
  c.innerHTML = `<p style="margin:0">${how === 'print' ? 'Text wird gelesen …' : 'Foto wird gespeichert …'}</p><progress id="bar"></progress>${how === 'print' ? '<small>Beim ersten Mal dauert es etwas länger.</small>' : ''}`;
  $('#x').hidden = $('#rot').hidden = true;
  if (!draft) { draft = { id: uid(), isNew: true, title: '', cat: '', servings: '', time: '', ingredients: '', steps: '', photos: [], was: [] }; }
  let id, msg = '';
  try { id = await store.addPhoto(await Scan.jpeg(cut)); draft.photos.push(id); keep(); } catch (e) { console.error(e); msg = 'Das Foto konnte nicht gespeichert werden.'; }
  if (how === 'print') {
    try {
      const o = await Scan.read(cut, p => { const b = $('#bar'); if (b) b.value = p; });
      const empty = o.text.replace(/\W/g, '').length < 12;
      if (empty || o.confidence < 50) { if (id) hand = id; msg ||= 'Kaum lesbar. Versuch es als Handschrift.'; }
      else { fill(Rezept.parse(o.rows)); msg ||= 'Text erkannt. Bitte kurz mit dem Foto vergleichen.'; }
    } catch (e) { console.error(e); if (id) hand = id; msg ||= 'Die Texterkennung ist hier nicht gestartet. So geht es trotzdem:'; }
  } else if (how === 'hand' && id) hand = id;
  busy = false; if (shot === mine) shot = null; keep();
  history.replaceState(null, '', '#bearbeiten'); route(); if (msg) toast(msg);
}

// ---------- Sicherung
const b64 = async id => { const b = await (await fetch(await store.url(id))).blob(); return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); };
async function backup() {
  toast('Sicherung wird erstellt …');
  try {
    const out = []; let lost = 0;
    for (const r of all) { const ph = []; for (const p of r.photos || []) try { ph.push(await b64(p)); } catch { lost++; } out.push({ ...r, photos: ph }); }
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
      if (!S(r.title) || all.some(x => x.id === r.id)) continue;
      const photos = [];
      for (const u of r.photos || []) { const m = /^data:image\/jpeg;base64,([\w+/=]+)$/.exec(u); if (m) photos.push(await store.addPhoto(new Blob([Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))], { type: 'image/jpeg' }))); }
      await store.put({ id: /^[a-z0-9]{6,40}$/.test(r.id) ? r.id : uid(), title: S(r.title), cat: CATS.includes(r.cat) ? r.cat : '', servings: S(r.servings), time: S(r.time), ingredients: S(r.ingredients), steps: S(r.steps), photos, created: S(r.created), updated: S(r.updated) }); n++;
    }
    toast(n ? `${n} ${n === 1 ? 'Rezept' : 'Rezepte'} eingelesen.` : 'Alle Rezepte aus der Sicherung sind schon da.');
  } catch (err) { fail('Diese Datei ist keine lesbare Sicherung.', err); }
};

// ---------- Start
function route() {
  const h = location.hash.slice(1);
  if (shown === 'liste') pos = scrollY;
  const was = shown; shown = h.startsWith('r-') ? h : h === 'bearbeiten' || h === 'foto' ? h : 'liste';
  if (!h.startsWith('r-')) { lock?.release?.(); lock = null; }
  if (h.startsWith('r-')) view(h.slice(2)); else if (h === 'bearbeiten') edit(); else if (h === 'foto') photo(); else home();
  if (was !== shown) scrollTo(0, shown === 'liste' ? pos : 0);
}
function problem(e) {
  console.error(e); if (all) return toast('Die Verbindung zum Speicher ist unterbrochen.');
  app.innerHTML = '<div class="wrap load"><h2>Rezepte nicht erreichbar</h2><p>Der Speicher antwortet gerade nicht. Deine Rezepte sind nicht gelöscht. Lade die Seite neu.</p></div>';
}
if (window.claude?.use) claude.use('sample').then(async f => { if (f && (await f.limits()).images) { ai = f; if (hand && shown === 'bearbeiten' && !$('#raw')?.value) edit(); } }).catch(() => {});
(async () => {
  try {
    store = await Store.open();
    await store.watch(list => {
      const first = !all; all = list.filter(r => r && r.title).map(r => ({ ...r, ingredients: r.ingredients || '', steps: r.steps || '' }));
      if (first) { addEventListener('hashchange', route); return route(); }
      if (shown === 'liste') document.activeElement?.id === 'q' ? items() : home();
      else if (shown.startsWith('r-')) { const y = scrollY; view(shown.slice(2)); scrollTo(0, y); }
    }, problem);
  } catch (e) { problem(e); }
})();
}
