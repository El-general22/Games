// طبقة صغيرة فوق Firebase Realtime Database.
// ?local=1 في اللينك بيشغّل نسخة محلية (localStorage) للتجربة على كذا تاب في نفس المتصفح.
export const INC = n => ({ __inc: n });
export const NOW = { __now: true };

const firebaseConfig = {
  apiKey: "AIzaSyCd_wharEJVZBRbHPdqambTbb3_yu1Dpio",
  authDomain: "games-72033.firebaseapp.com",
  databaseURL: "https://games-72033-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "games-72033",
  storageBucket: "games-72033.firebasestorage.app",
  messagingSenderId: "420820270471",
  appId: "1:420820270471:web:6ee4b6ddbfca4aa60b6722"
};
const V = "10.12.2";

async function firebaseDb() {
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
  const D = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-database.js`);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = D.getDatabase(app);
  const uid = await new Promise((res, rej) => {
    const off = A.onAuthStateChanged(auth, u => { if (u) { off(); res(u.uid); } });
    A.signInAnonymously(auth).catch(rej);
  });
  let offset = 0;
  D.onValue(D.ref(db, ".info/serverTimeOffset"), s => { offset = s.val() || 0; });
  const conv = v => v && v.__inc !== undefined ? D.increment(v.__inc) : v === NOW ? D.serverTimestamp() : v;
  return {
    uid,
    now: () => Date.now() + offset,
    get: async p => (await D.get(D.ref(db, p))).val(),
    watch: (p, cb) => D.onValue(D.ref(db, p), s => cb(s.val()), e => console.error(e)),
    update: (p, changes) => D.update(D.ref(db, p), Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, conv(v)]))),
    key: () => D.push(D.ref(db, "_k")).key,
    onLeave: (p, v) => D.onDisconnect(D.ref(db, p)).set(v),
  };
}

function localDb() {
  const K = "bk-local-db";
  let uid = sessionStorage.getItem("bk-uid");
  if (!uid) { uid = "u" + Math.random().toString(36).slice(2, 9); sessionStorage.setItem("bk-uid", uid); }
  const read = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const at = (o, p) => p.split("/").filter(Boolean).reduce((a, k) => (a == null ? a : a[k]), o);
  const subs = new Set();
  const fire = () => { const d = read(); subs.forEach(s => s.cb(at(d, s.p) ?? null)); };
  addEventListener("storage", e => { if (e.key === K) fire(); });
  const prune = o => { if (o && typeof o === "object") { for (const k of Object.keys(o)) { o[k] = prune(o[k]); if (o[k] == null) delete o[k]; } return Object.keys(o).length ? o : null; } return o; };
  return {
    uid,
    now: () => Date.now(),
    get: async p => at(read(), p) ?? null,
    watch: (p, cb) => { const s = { p, cb }; subs.add(s); cb(at(read(), p) ?? null); return () => subs.delete(s); },
    update: async (p, changes) => {
      const d = read();
      for (const [k, v] of Object.entries(changes)) {
        const parts = (p + "/" + k).split("/").filter(Boolean); let o = d;
        for (const q of parts.slice(0, -1)) o = o[q] = (o[q] && typeof o[q] === "object") ? o[q] : {};
        const last = parts.at(-1);
        o[last] = v && v.__inc !== undefined ? (o[last] || 0) + v.__inc : v === NOW ? Date.now() : v;
      }
      localStorage.setItem(K, JSON.stringify(prune(d) || {})); fire();
    },
    key: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    onLeave: () => {},
  };
}

export const connect = () => new URLSearchParams(location.search).has("local") ? Promise.resolve(localDb()) : firebaseDb();
