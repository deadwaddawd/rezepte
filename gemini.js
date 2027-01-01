// Freiwillig: Handschrift mit dem eigenen Gemini-Schlüssel lesen. Der Schlüssel bleibt in diesem Browser
// und steht weder im Code noch in der Sicherung. Auf der Claude-Seite sind fremde Aufrufe gesperrt, dort entfällt das.
const Gemini = (() => {
  const API = 'https://generativelanguage.googleapis.com/v1beta/models', MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], K = 'gemini-schluessel';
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
  async function read(task, { images }) {
    const body = JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: await b64(images) } }, { text: task }] }] });
    let last;
    for (const m of MODELS) try {
      const d = await call(`${API}/${m}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json' }, body });
      const text = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      if (!text.trim()) throw bad('other', 'leere Antwort');
      return { text, model: m };
    } catch (e) { last = e; if (e.code !== 'quota' && e.code !== 'busy') break; }
    throw last;
  }
  return { usable: !window.claude?.use, key, save, read };
})();
