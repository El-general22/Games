import { connect, INC, NOW } from "./db.js";
import { MOVIES } from "./movies.js";

// ---------- icons & helpers ----------
const CLAP = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><rect x="4" y="12" width="24" height="16" rx="2"/><path d="M4 12l2-6 22-2 1 6z"/><path d="M10 6l3 5M17 5l3 5M23 4l3 5"/><path d="M13 17v7l6-3.5z" fill="#222"/></svg>';
const MASK = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><path d="M5 6c6 2 10 2 16 0v9c0 6-4 10-8 10s-8-4-8-10z"/><circle cx="10" cy="12" r="1.5" fill="#222"/><circle cx="16" cy="12" r="1.5" fill="#222"/><path d="M10 18c2 2 4 2 6 0"/></svg>';
const NOTE = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><path d="M12 24V8l14-3v15"/><circle cx="9" cy="24" r="3"/><circle cx="23" cy="21" r="3"/></svg>';
const TV = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><rect x="3" y="9" width="26" height="17" rx="2"/><path d="M11 3l5 6 5-6"/><rect x="6" y="12" width="15" height="11"/></svg>';
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const words = m => m.trim().split(/\s+/).length;
const wordLabel = n => n === 1 ? "كلمة واحدة" : n === 2 ? "كلمتين" : `${n} كلمات`;
const filmLabel = n => !n ? "ولا فيلم" : n === 1 ? "فيلم" : n === 2 ? "فيلمين" : n <= 10 ? `${n} أفلام` : `${n} فيلم`;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const LOCAL = new URLSearchParams(location.search).has("local");
const KEY = k => (LOCAL ? "bkl-" : "bk-") + k;

// ---------- state ----------
let db, me;
let code = null, pub = null, mySecret = null, err = "", unsub = [];
const app = document.getElementById("app");
const top = document.getElementById("top");

const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const total = () => players().length * (pub?.settings?.rounds || 1);
const hostOnline = () => pub?.players?.[pub.host]?.online !== false;
const isBoss = () => pub && (pub.host === me || !hostOnline());
const nameOf = id => pub?.players?.[id]?.name || "؟";
const left = () => pub?.endsAt ? Math.max(0, Math.ceil((pub.endsAt - db.now()) / 1000)) : (pub?.settings?.turnSec || 60);
const R = p => `rooms/${code}/${p}`;

// ---------- rendering ----------
const stars = side => `<div class="stars ${side}" aria-hidden="true">${"<span>★</span>".repeat(5)}</div>`;
const logo = sub => `<div class="logo">بدون كلام${sub ? `<small>${sub}</small>` : ""}</div>`;
const shell = inner => `<div class="card"><div class="ticket">${stars("r")}${stars("l")}${inner}</div></div>`;
const wordBoxes = n => `<div class="words">${Array.from({ length: n }, (_, i) => `<span>${i + 1}</span>`).join("")}</div>`;
const strip = (inner, n) => `<div class="strip"><span>${CLAP}</span><div class="bar movie" style="background:var(--blue)">${inner}${n ? wordBoxes(n) : ""}</div></div>`;

function ring() {
  const sec = pub?.settings?.turnSec || 60, l = left(), r = 36, c = 2 * Math.PI * r, col = l <= 10 ? "var(--rred)" : "var(--blue)";
  return `<div class="timer" data-timer><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="${r}" fill="none" stroke="#eee5d8" stroke-width="8"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - l / sec)}" transform="rotate(-90 43 43)"/></svg><b>${l}</b></div>`;
}
function board(title) {
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name, "ar"));
  const max = Math.max(1, ...ps.map(p => p.score || 0));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ps.map((p, k) => `<li><span class="rk">${k + 1}</span><div><div class="nm">${esc(p.name)}${p.id === me ? " (إنت)" : ""}${p.id === pub.actorUid && pub.status !== "lobby" && pub.status !== "over" ? " 🎬" : ""}</div><div class="sub">${p.score ? `عرف ${filmLabel(p.score)}` : "لسه ماعرفش أفلام"}${p.got ? ` · وصّل ${filmLabel(p.got)} وهو بيمثّل` : ""}</div><div class="meter"><i style="width:${(p.score || 0) / max * 100}%"></i></div></div><span class="pt">${p.score || 0}</span></li>`).join("")}</ol></section>`;
}
function log() {
  const l = Object.values(pub?.log || {}).sort((a, b) => (b.t || 0) - (a.t || 0));
  return `<ul class="log">${l.length ? l.map(x => `<li><span class="${x.by ? "" : "skip"}">${esc(x.m)}</span><span>${x.by ? esc(nameOf(x.by)) + " ✓" : "اتفوّت"}</span></li>`).join("") : "<li>لسه مفيش</li>"}</ul>`;
}

const V = {
  join: () => `<div class="stage" style="max-width:520px;margin:0 auto">${shell(`${logo("أفلام مصري بالإشارة")}
    <div class="strip"><span>${CLAP}</span><div class="bar" style="background:var(--blue)">أفلام</div></div>
    <div class="strip" style="opacity:.35"><span>${MASK}</span><div class="bar" style="background:var(--rred)">مسرحيات</div></div>
    <div class="strip" style="opacity:.35"><span>${NOTE}</span><div class="bar" style="background:var(--green)">أغاني</div></div>
    <div class="strip" style="opacity:.35"><span>${TV}</span><div class="bar" style="background:var(--orange)">مسلسلات</div></div>
    <form id="jf"><label for="nm">اسمك</label><input id="nm" value="${esc(store.get(KEY("name")) || "")}" maxlength="16" autocomplete="nickname" required>
    <label for="cd">كود الأوضة (لو هتدخل أوضة صاحبك)</label><input id="cd" value="${esc(new URLSearchParams(location.search).get("room") || "")}" placeholder="مثلاً KFRT7" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;direction:ltr;text-align:center">
    <div class="row" style="margin-top:14px"><button class="btn" type="submit" data-a="join">ادخل الأوضة</button><button class="btn blue" type="button" data-a="create">اعمل أوضة جديدة</button></div>
    ${err ? `<div class="err">${esc(err)}</div>` : ""}</form>`)}</div>`,

  lobby: () => {
    const ps = players(), s = pub.settings || {};
    const shareUrl = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
    return `<div class="stage two">${shell(`${logo("مستنيين الشلة")}
    <label>كود الأوضة، ابعته لأصحابك</label><div class="code" dir="ltr">${code}</div>
    <p class="hint" dir="ltr" style="overflow-wrap:anywhere">${esc(shareUrl)}</p>
    <label>اللي دخلوا (${ps.length})</label><div class="players">${ps.map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${isBoss() && p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="شيل ${esc(p.name)}">×</button>` : ""}</span>`).join("")}</div>
    ${isBoss() ? `<div class="row"><div><label for="ts">وقت الدور</label><select id="ts" data-a="set">${[45, 60, 90, 120].map(v => `<option value="${v}" ${v === s.turnSec ? "selected" : ""}>${v} ثانية</option>`).join("")}</select></div>
    <div><label for="rs">عدد اللفات</label><select id="rs" data-a="set">${[1, 2, 3, 4].map(v => `<option value="${v}" ${v === s.rounds ? "selected" : ""}>${v}</option>`).join("")}</select></div></div>
    <button class="btn green" data-a="start" style="width:100%;margin-top:16px" ${ps.length < 2 ? "disabled" : ""}>يلا نبدأ</button>
    <p class="hint">${ps.length < 2 ? "محتاجين لاعبين اتنين على الأقل" : `كل واحد هيمثّل ${s.rounds} ${s.rounds === 1 ? "مرة" : "مرات"} · ${s.turnSec} ثانية للدور`}</p>`
    : `<p class="hint" style="margin-top:14px">${esc(nameOf(pub.host))} هو اللي هيبدأ اللعب · ${s.turnSec} ثانية للدور · ${s.rounds} ${s.rounds === 1 ? "لفة" : "لفات"}</p>`}`)}
    <section class="panel"><h3>إزاي بنلعب؟</h3><ol style="margin:0;padding-inline-start:20px;display:grid;gap:6px">
    <li>كل دور واحد بيمثّل، واسم الفيلم بيظهر على موبايله هو بس.</li>
    <li>يمثّل بإيده من غير ولا كلمة: عدد الكلمات، كل كلمة بمقاطعها، ومن غير ما يشاور على حاجة مكتوبة.</li>
    <li>الباقي يقولوا بصوت عالي. أول واحد يقول الاسم صح، الممثل يدوس على اسمه وياخد نقطة، والدور يخلص على طول.</li>
    <li>لو الفيلم صعب، الممثل يفوّته وياخد غيره. لو الوقت خلص ومحدش عرف، الدور بيخلص من غير نقط.</li>
    <li>بعد كل دور يظهر الترتيب وييجي الدور على اللي بعده.</li>
    <li>اللي يعرف أكتر أفلام في الآخر يكسب.</li></ol></section></div>`;
  },

  ready: () => {
    const actor = pub.actorUid, mine = actor === me, off = pub.players?.[actor]?.online === false;
    return `<div class="stage two">${shell(`${logo(`الدور ${pub.turnNo} من ${total()}`)}
    <div class="wait">${mine
      ? `<div class="big">دورك تمثّل!</div><p>أول ما تدوس، اسم الفيلم هيظهر لك والوقت هيبدأ. خلّي الشاشة بعيد عن عيونهم.</p><button class="btn blue" data-a="begin" style="width:100%">ورّيني الفيلم وابدأ الوقت</button>`
      : `<div class="big">${esc(nameOf(actor))} هيمثّل</div><p>استعدوا... أول ما يبدأ الوقت هيشتغل هنا.</p>${off && isBoss() ? `<button class="btn ghost" data-a="next" style="width:100%">${esc(nameOf(actor))} مش موجود، عدّي دوره</button>` : ""}`}
    </div>`)}${board("الترتيب")}</div>`;
  },

  turn: () => {
    const mine = pub.actorUid === me, n = pub.curWords || 1;
    const title = mine && mySecret != null ? MOVIES[mySecret] : null;
    const card = mine
      ? shell(`${logo(`الدور ${pub.turnNo} من ${total()} · إنت بتمثّل`)}
        ${strip(title ? esc(title) : "...", title ? words(title) : 0)}
        <p class="hint">${title ? wordLabel(words(title)) + " · فيلم" : ""}</p>${ring()}
        <div class="who">مين عرفها؟ دوس على اسمه</div><div class="chips">${players().filter(p => p.id !== me).map(p => `<button class="chip" data-a="award" data-id="${p.id}">${esc(p.name)}</button>`).join("")}</div>
        <div class="row" style="margin-top:12px"><button class="btn orange" data-a="skip">فوّت الفيلم ده</button></div>`)
      : shell(`${logo(`الدور ${pub.turnNo} من ${total()}`)}
        <div class="wait"><div class="big">${esc(nameOf(pub.actorUid))} بيمثّل دلوقتي</div><p>بص عليه وقول اسم الفيلم بصوت عالي</p>
        ${strip('<span aria-label="مخفي">؟ ؟ ؟</span>', n)}<p class="hint">${wordLabel(n)}</p>${ring()}
        <p class="hint">نقطك لحد دلوقتي: <b>${pub.players?.[me]?.score || 0}</b></p></div>`);
    return `<div class="stage two">${card}<div style="display:grid;gap:20px">${board("الترتيب")}${pub.log ? `<section class="panel"><h3>اتفوّت في الدور ده</h3>${log()}</section>` : ""}</div></div>`;
  },

  board: () => {
    const r = pub.result || {}, skipped = Object.values(pub.log || {}).filter(l => !l.by).length;
    const ps = players(), last = pub.turnNo >= total();
    const nx = ps.length ? ps[pub.turnNo % ps.length] : null;
    const canNext = isBoss() || nx?.id === me;
    return `<div class="stage two">${shell(`${logo(r.by ? "عرفوها!" : "الوقت خلص!")}
    <div class="wait"><div class="big">${r.by ? `${esc(nameOf(r.by))} عرف الفيلم 🎉` : "محدش عرف الفيلم"}</div>
    ${r.m ? `${strip(esc(r.m), 0)}<p class="hint">${r.by ? `${esc(nameOf(pub.actorUid))} وصّله` : "ده كان الفيلم"}</p>` : ""}
    ${skipped ? `<details style="text-align:start"><summary class="hint">اتفوّت ${filmLabel(skipped)} في الدور ده</summary>${log()}</details>` : ""}
    ${last ? `<p style="margin-top:18px">ده كان آخر دور!</p>` : `<p style="margin-top:18px">الدور الجاي على <b>${esc(nx?.name)}</b>${nx?.id === me ? " (إنت)" : ""}</p>`}
    ${canNext ? `<button class="btn green" data-a="next" style="width:100%">${last ? "شوف مين كسب" : "الدور الجاي"}</button>` : `<p class="hint">مستنيين ${esc(nameOf(pub.host))} أو ${esc(nx?.name)} يكمّلوا</p>`}</div>`)}
    ${board(`الترتيب بعد الدور ${pub.turnNo}`)}</div>`;
  },

  over: () => {
    const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0));
    const best = ps[0]?.score || 0, winners = ps.filter(p => (p.score || 0) === best);
    return `<div class="stage two">${shell(`${logo("خلصت اللعبة")}<div class="wait"><div class="crown">🏆</div>
    <div class="big">${winners.map(w => esc(w.name)).join(" و")} ${winners.length > 1 ? "كسبوا!" : "كسب!"}</div><p>عرف ${filmLabel(best)}</p>
    ${isBoss() ? `<button class="btn" data-a="again" style="width:100%">نلعب تاني</button>` : `<p class="hint">${esc(nameOf(pub.host))} يقدر يبدأ لعبة جديدة</p>`}</div>`)}${board("الترتيب النهائي")}</div>`;
  },
};

function render() {
  const view = !code || !pub || !pub.players?.[me] ? "join" : pub.status;
  top.innerHTML = view === "join" ? "" : `<span>أوضة <b dir="ltr">${code}</b> · ${esc(nameOf(me))}</span><button data-a="leave">اخرج</button>`;
  const html = (V[view] || V.join)();
  if (app.dataset.html === html) return;
  app.dataset.html = html;
  app.innerHTML = html;
}
function tickTimers() {
  if (!pub || pub.status !== "turn") return;
  document.querySelectorAll("[data-timer]").forEach(t => { t.outerHTML = ring(); });
  if (db.now() >= pub.endsAt + (pub.actorUid === me ? 0 : 4000)) endTurn();
}

// ---------- actions ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");

function pickMovie(extraUsed = []) {
  const used = new Set([...Object.keys(pub.used || {}).map(Number), ...extraUsed]);
  let pool = MOVIES.map((_, i) => i).filter(i => !used.has(i));
  if (!pool.length) pool = MOVIES.map((_, i) => i).filter(i => !extraUsed.includes(i));
  return { i: pool[Math.floor(Math.random() * pool.length)], reset: pool.length && used.size >= MOVIES.length };
}

async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`rooms/${c}/pub`);
  if (!room) { err = "مفيش أوضة بالكود ده. اتأكد منه."; render(); return; }
  const mineBefore = room.players?.[me];
  await db.update(`rooms/${c}/pub/players/${me}`, mineBefore ? { name, online: true } : { name, score: 0, got: 0, online: true, joinedAt: NOW });
  db.onLeave(`rooms/${c}/pub/players/${me}/online`, false);
  listen(c);
}
function listen(c) {
  unsub.forEach(u => u && u()); unsub = [];
  code = c; err = ""; store.set(KEY("room"), c);
  history.replaceState(null, "", location.pathname + (LOCAL ? "?local=1" : ""));
  unsub.push(db.watch(`rooms/${c}/pub`, v => {
    const prev = pub; pub = v;
    if (!v) { leave("الأوضة اتقفلت."); return; }
    if (prev && !v.players?.[me]) { leave("اتشلت من الأوضة."); return; }
    if (v.players?.[me]?.online === false) db.update(`rooms/${c}/pub/players/${me}`, { online: true });
    if (prev?.status === "turn" && v.status === "board") buzz();
    render();
  }));
  unsub.push(db.watch(`rooms/${c}/secret/${me}`, v => { mySecret = v?.i ?? null; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me]) db.update(R("pub/players"), { [me]: null });
  else if (code && pub?.players?.[me]) db.update(R(`pub/players/${me}`), { online: false });
  code = null; pub = null; mySecret = null; err = msg; store.set(KEY("room"), null); render();
}

const A = {
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    let c = newCode();
    while (await db.get(`rooms/${c}/pub/host`)) c = newCode();
    await db.update(`rooms/${c}/pub`, { host: me, createdAt: NOW, status: "lobby", turnNo: 0, settings: { turnSec: 60, rounds: 2 } });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    if (!c) { err = "اكتب كود الأوضة، أو اعمل أوضة جديدة"; render(); return; }
    await enter(c, name);
  },
  set() { db.update(R("pub/settings"), { turnSec: +document.getElementById("ts").value, rounds: +document.getElementById("rs").value }); },
  kick(id) { db.update(R("pub/players"), { [id]: null }); },
  start() {
    const ps = players(), ch = { status: "ready", turnNo: 1, actorUid: ps[0].id, log: null, result: null, endsAt: null, curWords: null };
    ps.forEach(p => { ch[`players/${p.id}/score`] = 0; ch[`players/${p.id}/got`] = 0; });
    db.update(R("pub"), ch);
  },
  begin() {
    if (pub.actorUid !== me || pub.status !== "ready") return;
    const { i, reset } = pickMovie();
    db.update(`rooms/${code}`, { [`secret/${me}`]: { i }, "pub/status": "turn", "pub/endsAt": db.now() + (pub.settings.turnSec || 60) * 1000, "pub/curWords": words(MOVIES[i]), ...(reset ? { "pub/used": null } : {}) });
  },
  award(id) { resolve(id); },
  skip() { resolve(null); },
  next() {
    if (pub.status === "board" && pub.turnNo >= total()) { db.update(R("pub"), { status: "over" }); return; }
    const ps = players(), t = pub.turnNo + 1;
    db.update(R("pub"), { status: "ready", turnNo: t, actorUid: ps[(t - 1) % ps.length].id, log: null, result: null, endsAt: null, curWords: null });
  },
  again() { db.update(R("pub"), { status: "lobby", turnNo: 0, log: null, result: null, endsAt: null, curWords: null, actorUid: null }); },
  leave() { leave(); },
};

function resolve(by) {
  if (pub.actorUid !== me || pub.status !== "turn" || mySecret == null || db.now() >= pub.endsAt) return;
  const cur = mySecret;
  if (by) {
    db.update(`rooms/${code}`, { [`pub/used/${cur}`]: true, "pub/status": "board", "pub/result": { m: MOVIES[cur], by },
      [`pub/players/${by}/score`]: INC(1), [`pub/players/${me}/got`]: INC(1) });
    return;
  }
  const { i, reset } = pickMovie([cur]);
  const ch = { [`pub/log/${db.key()}`]: { m: MOVIES[cur], by: null, t: NOW }, [`pub/used/${cur}`]: true, "pub/curWords": words(MOVIES[i]), [`secret/${me}`]: { i } };
  if (reset) ch["pub/used"] = { [cur]: true };
  mySecret = i;
  db.update(`rooms/${code}`, ch);
  app.querySelector(".movie")?.classList.add("flash");
}
let ending = false;
function endTurn() {
  if (ending || pub.status !== "turn") return;
  ending = true;
  const ch = { status: "board" };
  if (pub.actorUid === me && mySecret != null) ch.result = { m: MOVIES[mySecret], by: null };
  db.update(R("pub"), ch).finally(() => setTimeout(() => { ending = false; }, 1500));
}
function buzz() {
  try { navigator.vibrate?.(300); } catch {}
  try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 440; g.gain.value = .15; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .4); } catch {}
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.tagName === "SELECT" || (b.type === "submit" && b.form)) return;
  e.preventDefault();
  A[b.dataset.a]?.(b.dataset.id);
});
document.addEventListener("change", e => { if (e.target.dataset.a === "set") A.set(); });
document.addEventListener("submit", e => { e.preventDefault(); A.join(); });

// ---------- boot ----------
(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = shell(`${logo("مش قادرين نوصل للسيرفر")}<p class="hint">اتأكد من النت وجرّب تاني.</p>`); return; }
  const saved = store.get(KEY("room"));
  if (saved && !new URLSearchParams(location.search).get("room")) {
    const room = await db.get(`rooms/${saved}/pub`);
    if (room?.players?.[me]) { await db.update(`rooms/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`rooms/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  }
  render();
  setInterval(tickTimers, 250);
})();
