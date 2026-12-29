// Saves every record in this browser (IndexedDB). Nothing is sent anywhere.
const Store = (() => {
  const mem = { records: new Map(), photos: new Map() }, subs = [];
  const chan = 'BroadcastChannel' in self ? new BroadcastChannel('money') : null;
  const copy = x => JSON.parse(JSON.stringify(x));
  const merge = (a, b) => { for (const k in b) if (a[k] && b[k] && typeof a[k] === 'object' && typeof b[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; return a; };
  let db;
  const openDb = () => new Promise((ok, no) => { const r = indexedDB.open('money-tracker', 1); r.onupgradeneeded = () => { r.result.createObjectStore('records'); r.result.createObjectStore('photos'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = (names, work) => new Promise((ok, no) => { const t = db.transaction(names, 'readwrite'); work(t); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
  const load = name => new Promise((ok, no) => { const m = new Map(), r = db.transaction(name).objectStore(name).openCursor(); r.onsuccess = () => { const c = r.result; if (c) { m.set(c.key, c.value); c.continue(); } else ok(m); }; r.onerror = () => no(r.error); });
  const snap = (id, d) => ({ id, exists: !!d, data: () => d });
  const fire = () => subs.forEach(f => f({ docs: [...mem.records].map(([id, d]) => snap(id, d)), metadata: { fromCache: false } }));
  const collection = name => ({
    doc: id => {
      const write = async d => { await tx([name], t => d ? t.objectStore(name).put(d, id) : t.objectStore(name).delete(id)); if (d) mem[name].set(id, d); else mem[name].delete(id); if (name === 'records') { fire(); chan?.postMessage(1); } };
      return { get: async () => snap(id, mem[name].get(id)), set: d => write(copy(d)), update: d => write(merge(copy(mem[name].get(id) || {}), copy(d))), delete: () => write(null) };
    },
    onSnapshot: f => { subs.push(f); fire(); }
  });
  const reload = async () => { mem.records = await load('records'); mem.photos = await load('photos'); };
  if (chan) chan.onmessage = async () => { await reload(); fire(); };
  return {
    async open() { db = await openDb(); await reload(); navigator.storage?.persist?.().catch(() => {}); return { records: collection('records'), photos: collection('photos') }; },
    backup: () => ({ app: 'weekly-money-tracker', version: 1, saved: new Date().toISOString(), records: Object.fromEntries(mem.records), photos: Object.fromEntries(mem.photos) }),
    valid: b => !!b && b.app === 'weekly-money-tracker' && !!b.records && typeof b.records === 'object' && b.records.settings?.k === 'settings' && Object.values(b.records).every(r => r && typeof r === 'object'),
    async restore(b) {
      await tx(['records', 'photos'], t => { for (const n of ['records', 'photos']) { const s = t.objectStore(n); s.clear(); for (const [k, v] of Object.entries(b[n] || {})) s.put(v, k); } });
      await reload(); fire(); chan?.postMessage(1);
    }
  };
})();
