// Freiwillig: Handschrift mit dem eigenen Gemini-Schlüssel lesen. Der Schlüssel bleibt in diesem Browser
// und steht weder im Code noch in der Sicherung. Auf der Claude-Seite sind fremde Aufrufe gesperrt, dort entfällt das.
const Gemini = (() => {
  const API = 'https://generativelanguage.googleapis.com/v1beta/models', LITE = 'gemini-3.5-flash-lite', BEST = [['3.8 Flash', 'gemini-3.8-flash'], ['3.6 Flash', 'gemini-3.6-flash']], K = 'gemini-schluessel';
  const key = () => { try { return localStorage.getItem(K) || ''; } catch { return ''; } };
  const bad = (code, message, detail) => Object.assign(new Error(message || code), { code, detail });
  const sort = (status, body) => {
    const s = JSON.stringify(body?.error || '');
    if (/API_KEY|API key/i.test(s) || status === 401) return 'key';
    if (/location is not supported/i.test(s)) return 'place';
    return status === 403 ? 'denied' : status === 429 ? 'quota' : status === 404 || status >= 500 ? 'busy' : 'other';
  };
  const limit = body => { const s = JSON.stringify(body?.error || ''); return /PerDay/.test(s) ? ', Tageslimit' : /PerMinute/.test(s) ? ', Minutenlimit' : ''; };
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  async function once(url, opt) {
    let r; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(60000) }); }
    catch (e) { throw /Timeout|Abort/.test(e.name) ? bad('busy', e.message, 'keine Antwort nach 60 Sekunden') : bad('net', e.message); }
    const body = await r.json().catch(() => null);
    if (!r.ok) throw bad(sort(r.status, body), body?.error?.message, `${r.status} ${body?.error?.status || ''}${limit(body)}`.trim());
    return body;
  }
  // Google ist öfter kurz überlastet (5xx). Ein zweiter Versuch hilft dann meist
  const call = (url, opt) => once(url, opt).catch(async e => { if (!/^5/.test(e.detail)) throw e; await pause(1500); return once(url, opt); });
  async function save(k) {
    k = k.replace(/[\s\u200b-\u200d\u2060\ufeff]/g, '');
    if (/[^\x21-\x7e]/.test(k)) throw bad('key');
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
  async function read(task, { images, best, strict, onHard }) {
    const parts = [{ inline_data: { mime_type: 'image/jpeg', data: await b64(images) } }, { text: task }], stop = e => ['key', 'net', 'place'].includes(e.code);
    // 3.8 Flash ist in der Gratisstufe öfter überlastet, dann hilft das Modell davor
    const better = async () => {
      const miss = []; let last;
      for (const [name, m] of BEST) try { return await ask(m, parts); } catch (e) { if (stop(e)) throw e; last = e; miss.push(`${name} ${e.detail || e.code}`); }
      throw bad(last.code, last.message, miss.join('; '));
    };
    if (best) try { return await better(); } catch (e) { if (strict || stop(e)) throw e; return ask(LITE, parts); }
    let lite; try { lite = await ask(LITE, parts); } catch (e) { if (stop(e)) throw e; }
    if (lite && !hard(lite.text)) return lite;
    onHard?.();
    try { const r = await better(); return lite && none(r.text) && !none(lite.text) ? lite : { ...r, lite }; }
    catch (e) { if (lite) return { ...lite, missed: e.detail || e.code }; throw e; }
  }
  // Kleine Probe für beide Modelle, damit man sieht, woran es liegt
  const check = () => Promise.all([['Flash-Lite', LITE], ...BEST].map(async ([name, m]) => { try { await ask(m, [{ text: 'Antworte nur mit: ok' }]); return { name }; } catch (e) { return { name, error: e }; } }));
  return { check, usable: !window.claude?.use, key, save, read };
})();
