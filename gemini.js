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
    const c = new AbortController(), t = setTimeout(() => c.abort(), 60000), { signal, ...o } = opt, off = () => c.abort(); signal?.addEventListener('abort', off);
    let r, body; try { r = await fetch(url, { ...o, signal: c.signal }); body = await r.json().catch(() => null); }
    catch (e) { throw signal?.aborted ? bad('stop') : e.name === 'AbortError' ? bad('busy', e.message, 'keine Antwort nach 60 Sekunden') : bad('net', e.message); }
    finally { clearTimeout(t); signal?.removeEventListener('abort', off); }
    if (!r.ok) throw bad(sort(r.status, body), body?.error?.message, `${r.status} ${body?.error?.status || ''}${limit(body)}`.trim());
    return body;
  }
  // Google ist öfter kurz überlastet (5xx). Ein zweiter Versuch hilft dann meist
  const call = (url, opt) => once(url, opt).catch(async e => { if (!/^5/.test(e.detail)) throw e; await pause(1500); if (opt.signal?.aborted) throw bad('stop'); return once(url, opt); });
  async function save(k) {
    k = k.replace(/[\s\u200b-\u200d\u2060\ufeff]/g, '');
    if (/[^\x21-\x7e]/.test(k)) throw bad('key');
    if (k) await call(API + '?pageSize=1', { headers: { 'x-goog-api-key': k } });
    if (k) localStorage.setItem(K, k); else localStorage.removeItem(K);
  }
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  async function ask(m, parts, signal) {
    const d = await call(`${API}/${m}:generateContent`, { signal, method: 'POST', headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }] }) });
    const text = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    if (!text.trim()) throw bad('other', 'leere Antwort');
    return { text, model: m };
  }
  // Ein Foto, eine Anfrage, immer die schnelle KI. Die bessere liest nur im Testmodus zum Vergleich (best)
  async function read(task, { images, best, signal }) {
    const parts = [{ inline_data: { mime_type: 'image/jpeg', data: await b64(images) } }, { text: task }];
    if (!best) return ask(LITE, parts, signal);
    const miss = []; let last;
    for (const [name, m] of BEST) try { return await ask(m, parts); } catch (e) { if (['key', 'net', 'place'].includes(e.code)) throw e; last = e; miss.push(`${name} ${e.detail || e.code}`); }
    throw bad(last.code, last.message, miss.join('; '));
  }
  // Kleine Probe, damit man sieht, woran es liegt
  const check = () => ask(LITE, [{ text: 'Antworte nur mit: ok' }]);
  return { check, usable: !window.claude?.use, key, save, read };
})();
