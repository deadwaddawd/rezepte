// Freiwillig: Handschrift mit dem eigenen Gemini-Schlüssel lesen. Der Schlüssel bleibt in diesem Browser
// und steht weder im Code noch in der Sicherung. Auf der Claude-Seite sind fremde Aufrufe gesperrt, dort entfällt das.
const Gemini = (() => {
  const API = 'https://generativelanguage.googleapis.com/v1beta/models', LITE = 'gemini-3.5-flash-lite', BEST = 'gemini-3.8-flash', K = 'gemini-schluessel';
  const key = () => { try { return localStorage.getItem(K) || ''; } catch { return ''; } };
  const bad = (code, message) => Object.assign(new Error(message || code), { code });
  const sort = (status, body) => {
    const s = JSON.stringify(body?.error || '');
    if (/API_KEY|API key/i.test(s) || status === 401 || status === 403) return 'key';
    return status === 429 ? 'quota' : status === 404 || status >= 500 ? 'busy' : 'other';
  };
  async function call(url, opt) {
    let r; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(90000) }); } catch (e) { throw bad('net', e.message); }
    const body = await r.json().catch(() => null);
    if (!r.ok) throw bad(sort(r.status, body), body?.error?.message);
    return body;
  }
  async function save(k) {
    k = k.trim();
    if (k) await call(API + '?pageSize=1', { headers: { 'x-goog-api-key': k } });
    if (k) localStorage.setItem(K, k); else localStorage.removeItem(K);
  }
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  async function ask(m, parts) {
    const d = await call(`${API}/${m}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }] }) });
    const text = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    if (!text.trim()) throw bad('other', 'leere Antwort');
    return { text, model: m };
  }
  // Schwierig heißt: kein Rezept gefunden oder viele Stellen, bei denen die schnelle KI selbst unsicher ist
  const none = text => { const { p } = Rezept.answer(text, 1); return !p.ingredients && !p.steps; };
  function hard(text) {
    const t = text.split(/^\s*Stellen:/m)[0], n = s => (s.match(/[\p{L}\p{N}]+/gu) || []).length, marks = t.match(/\(\([^()]*\)\)/g) || [];
    return none(text) || marks.length > 3 || marks.length > 1 && n(marks.join(' ')) / n(t) >= .15;
  }
  // Die schnelle KI hat viel Gratis-Kontingent, die bessere nur rund 20 Anfragen am Tag. Darum liest die bessere nur schwierige Rezepte
  // oder wenn jemand ausdrücklich neu lesen lässt (best). Antwortet sie nicht, gilt das Ergebnis der schnellen.
  async function read(task, { images, best, onHard }) {
    const parts = [{ inline_data: { mime_type: 'image/jpeg', data: await b64(images) } }, { text: task }], stop = e => e.code === 'key' || e.code === 'net';
    if (best) try { return await ask(BEST, parts); } catch (e) { if (stop(e)) throw e; return ask(LITE, parts); }
    let lite; try { lite = await ask(LITE, parts); } catch (e) { if (stop(e)) throw e; }
    if (lite && !hard(lite.text)) return lite;
    onHard?.();
    try { const r = await ask(BEST, parts); return lite && none(r.text) && !none(lite.text) ? lite : { ...r, lite }; }
    catch (e) { if (lite) return { ...lite, missed: e.code }; throw e; }
  }
  return { usable: !window.claude?.use, key, save, read };
})();
