// Speicher: im eigenen Web IndexedDB (bleibt auf dem Gerät), als Claude-Seite deren Datenbank.
const Store = (() => {
  const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Zeit abgelaufen')), ms))]);
  async function open() {
    if (window.claude?.use) {
      const [db, assets] = await wait(Promise.all([claude.use('db'), claude.use('assets')]), 20000);
      if (!db || !assets) throw new Error('Kein Zugriff auf den Speicher');
      return cloud(db, assets);
    }
    return local();
  }
  function cloud(db, assets) {
    const col = db.collection('recipes');
    return {
      shared: true,
      watch: (cb, bad) => col.onSnapshot(s => cb(s.docs.map(d => ({ ...d.data(), id: d.id }))), bad),
      put: r => db.doc('recipes/' + r.id).set(r),
      del: id => db.doc('recipes/' + id).delete(),
      addPhoto: async b => (await assets.upload(b)).id,
      delPhoto: id => assets.delete(id),
      url: async id => '/_blob/' + id,
    };
  }
  async function local() {
    const rq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const o = indexedDB.open('kuechenapp', 1);
    o.onupgradeneeded = () => { o.result.createObjectStore('recipes', { keyPath: 'id' }); o.result.createObjectStore('photos'); };
    const db = await rq(o);
    navigator.storage?.persist?.().catch(() => {});
    const run = (s, m, f) => new Promise((ok, no) => { const t = db.transaction(s, m), r = f(t.objectStore(s)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
    const urls = {}; let tell = () => {};
    const all = () => run('recipes', 'readonly', s => s.getAll()).then(r => tell(r));
    return {
      shared: false,
      watch: (cb) => { tell = cb; return all(); },
      put: r => run('recipes', 'readwrite', s => s.put(r)).then(all),
      del: id => run('recipes', 'readwrite', s => s.delete(id)).then(all),
      // ArrayBuffer statt Blob, weil Safari Blobs hier früher verloren hat
      addPhoto: async b => { const id = 'p' + uid(), buf = await b.arrayBuffer(); await run('photos', 'readwrite', s => s.put(buf, id)); return id; },
      delPhoto: id => run('photos', 'readwrite', s => s.delete(id)),
      url: async id => urls[id] ||= URL.createObjectURL(new Blob([await run('photos', 'readonly', s => s.get(id))], { type: 'image/jpeg' })),
    };
  }
  return { open };
})();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
