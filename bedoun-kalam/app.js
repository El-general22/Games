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
const pointLabel = n => n === 1 ? "نقطة" : n === 2 ? "نقطتين" : n >= 3 && n <= 10 ? `${n} نقط` : `${n} نقطة`;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const LOCAL = new URLSearchParams(location.search).has("local");
const KEY = k => (LOCAL ? "bkl-" : "bk-") + k;
const MAX_PLAYERS = 20;
// team colours come from the four strips on the physical card
const TEAMS = [["الأزرق", "var(--blue)", "#fff"], ["الأحمر", "var(--rred)", "#fff"], ["الأخضر", "var(--green)", "#fff"], ["البرتقالي", "var(--orange)", "#2a1a00"]];
const teamTag = i => `<span class="tag" style="background:${TEAMS[i][1]};color:${TEAMS[i][2]}">فريق ${TEAMS[i][0]}</span>`;

// ---------- state ----------
let db, me;
let code = null, pub = null, mySecret = null, err = "", unsub = [];
const app = document.getElementById("app");
const top = document.getElementById("top");

const S = () => pub?.settings || {};
const isTeams = () => S().mode === "teams";
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const hostOnline = () => pub?.players?.[pub.host]?.online !== false;
const isBoss = () => pub && (pub.host === me || !hostOnline());
const nameOf = id => pub?.players?.[id]?.name || "؟";
const left = () => pub?.endsAt ? Math.max(0, Math.ceil((pub.endsAt - db.now()) / 1000)) : (S().turnSec || 60);
const R = p => `rooms/${code}/${p}`;

// Teams as stored, minus people who left, plus newcomers on the smallest team.
// Every phone computes the same result, so late joiners land in the same team everywhere.
function fixTeams(raw, n) {
  const ids = players().map(p => p.id), stored = toArr(raw), seen = new Set();
  const teams = Array.from({ length: n }, (_, i) => ({ members: toArr(stored[i]?.members).filter(id => ids.includes(id) && !seen.has(id) && seen.add(id)), score: stored[i]?.score || 0 }));
  ids.filter(id => !seen.has(id)).forEach(id => teams.reduce((a, b) => b.members.length < a.members.length ? b : a).members.push(id));
  return teams;
}
const teamsNow = () => fixTeams(pub?.teams, S().teamCount || 2);
const randomTeams = n => { const t = Array.from({ length: n }, () => ({ members: [], score: 0 })); shuffle(players().map(p => p.id)).forEach((id, i) => t[i % n].members.push(id)); return t; };
const teamOf = id => teamsNow().findIndex(t => t.members.includes(id));
const total = () => isTeams() ? (S().teamCount || 2) * (S().teamTurns || 5) : players().length * (S().rounds || 1);
function actorFor(t, teams = teamsNow()) {
  if (!isTeams()) { const ps = players(); return { uid: ps[(t - 1) % ps.length]?.id, team: null }; }
  const ti = (t - 1) % teams.length, m = teams[ti].members;
  return { uid: m[Math.floor((t - 1) / teams.length) % Math.max(1, m.length)] ?? players()[0]?.id, team: ti };
}

// ---------- rendering ----------
const stars = side => `<div class="stars ${side}" aria-hidden="true">${"<span>★</span>".repeat(5)}</div>`;
const logo = sub => `<div class="logo">بدون كلام${sub ? `<small>${sub}</small>` : ""}</div>`;
const shell = inner => `<div class="card"><div class="ticket">${stars("r")}${stars("l")}${inner}</div></div>`;
const wordBoxes = n => `<div class="words">${Array.from({ length: n }, (_, i) => `<span>${i + 1}</span>`).join("")}</div>`;
const strip = (inner, n) => `<div class="strip"><span>${CLAP}</span><div class="bar movie" style="background:var(--blue)">${inner}${n ? wordBoxes(n) : ""}</div></div>`;
const turnSub = extra => `الدور ${pub.turnNo} من ${total()}${isTeams() && pub.actorTeam != null ? ` · ${teamTag(pub.actorTeam)}` : ""}${extra ? " · " + extra : ""}`;

function ring() {
  const sec = S().turnSec || 60, l = left(), r = 36, c = 2 * Math.PI * r, col = l <= 10 ? "var(--rred)" : "var(--blue)";
  return `<div class="timer" data-timer><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="${r}" fill="none" stroke="#eee5d8" stroke-width="8"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - l / sec)}" transform="rotate(-90 43 43)"/></svg><b>${l}</b></div>`;
}
const playing = () => pub.status !== "lobby" && pub.status !== "over";
function board(title) {
  if (isTeams()) return teamBoard(title);
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name, "ar"));
  const max = Math.max(1, ...ps.map(p => p.score || 0));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ps.map((p, k) => `<li><span class="rk">${k + 1}</span><div><div class="nm">${esc(p.name)}${p.id === me ? " (إنت)" : ""}${p.id === pub.actorUid && playing() ? " 🎬" : ""}</div><div class="sub">${p.score ? `عرف ${filmLabel(p.score)}` : "لسه ماعرفش أفلام"}${p.got ? ` · وصّل ${filmLabel(p.got)} وهو بيمثّل` : ""}</div><div class="meter"><i style="width:${(p.score || 0) / max * 100}%"></i></div></div><span class="pt">${p.score || 0}</span></li>`).join("")}</ol></section>`;
}
function teamBoard(title) {
  const ts = teamsNow().map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score || a.i - b.i), mine = teamOf(me);
  const max = Math.max(1, ...ts.map(t => t.score));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ts.map((t, k) => `<li style="border-inline-start:8px solid ${TEAMS[t.i][1]}"><span class="rk">${k + 1}</span><div><div class="nm">فريق ${TEAMS[t.i][0]}${t.i === mine ? " (فريقك)" : ""}</div>
    <div class="sub">${t.members.map(id => esc(nameOf(id)) + (id === pub.actorUid && playing() ? " 🎬" : "")).join("، ")}</div><div class="meter"><i style="width:${t.score / max * 100}%;background:${TEAMS[t.i][1]}"></i></div></div><span class="pt">${t.score}</span></li>`).join("")}</ol></section>`;
}
function teamList() {
  return `<div class="teams">${teamsNow().map((t, i) => `<div class="team"><div class="bar" style="background:${TEAMS[i][1]};color:${TEAMS[i][2]}"><span>فريق ${TEAMS[i][0]}</span><span>${t.members.length}</span></div>
    <div class="mem">${t.members.map(id => `<span class="${id === me ? "me" : ""}">${esc(nameOf(id))}</span>`).join("") || '<span class="sub">لسه فاضي</span>'}</div></div>`).join("")}</div>`;
}
function log() {
  const l = Object.values(pub?.log || {}).sort((a, b) => (b.t || 0) - (a.t || 0));
  return `<ul class="log">${l.map(x => `<li><span class="skip">${esc(x.m)}</span><span>اتفوّت</span></li>`).join("")}</ul>`;
}
const opt = (id, label, vals, cur, fmt = v => v) => `<div><label for="${id}">${label}</label><select id="${id}" data-a="set">${vals.map(v => `<option value="${v}" ${v === cur ? "selected" : ""}>${fmt(v)}</option>`).join("")}</select></div>`;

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
    const ps = players(), s = S(), teams = isTeams(), n = s.teamCount || 2;
    const shareUrl = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
    const need = teams ? n * 2 : 2, canStart = ps.length >= need;
    const summary = teams ? `${n} فرق · ${s.teamTurns} أدوار لكل فريق · ${s.turnSec} ثانية للدور` : `كل واحد هيمثّل ${s.rounds} ${s.rounds === 1 ? "مرة" : "مرات"} · ${s.turnSec} ثانية للدور`;
    return `<div class="stage two">${shell(`${logo("مستنيين الشلة")}
    <label>كود الأوضة، ابعته لأصحابك</label><div class="code" dir="ltr">${code}</div>
    <p class="hint" dir="ltr" style="overflow-wrap:anywhere">${esc(shareUrl)}</p>
    <label>اللي دخلوا (${ps.length} من ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${isBoss() && p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="شيل ${esc(p.name)}">×</button>` : ""}</span>`).join("")}</div>
    ${isBoss() ? `<label>طريقة اللعب</label><div class="persp" role="group"><button data-a="mode" data-id="solo" aria-pressed="${!teams}">كل واحد لنفسه</button><button data-a="mode" data-id="teams" aria-pressed="${teams}">فرق</button></div>` : ""}
    ${teams ? `${teamList()}${isBoss() ? `<button class="btn ghost" data-a="shuffle" style="width:100%">🔀 قسّم الفرق تاني</button>` : ""}` : ""}
    ${isBoss() ? `<div class="row">${opt("ts", "وقت الدور", [45, 60, 90, 120], s.turnSec, v => `${v} ثانية`)}
      ${teams ? `${opt("tc", "عدد الفرق", [2, 3, 4], n)}${opt("tt", "أدوار لكل فريق", [3, 5, 8, 10], s.teamTurns)}` : opt("rs", "عدد اللفات", [1, 2, 3, 4], s.rounds)}</div>
    <button class="btn green" data-a="start" style="width:100%;margin-top:16px" ${canStart ? "" : "disabled"}>يلا نبدأ</button>
    <p class="hint">${canStart ? summary : teams ? `محتاجين ${need} لاعبين على الأقل عشان ${n} فرق` : "محتاجين لاعبين اتنين على الأقل"}</p>`
    : `<p class="hint" style="margin-top:14px">${esc(nameOf(pub.host))} هو اللي هيبدأ اللعب · ${teams ? "فرق · " : ""}${summary}</p>`}`)}
    <section class="panel"><h3>إزاي بنلعب؟</h3><ol style="margin:0;padding-inline-start:20px;display:grid;gap:6px">
    <li>كل دور واحد بيمثّل، واسم الفيلم بيظهر على موبايله هو بس.</li>
    <li>يمثّل بإيده من غير ولا كلمة: عدد الكلمات، كل كلمة بمقاطعها، ومن غير ما يشاور على حاجة مكتوبة.</li>
    ${teams ? `<li>الفرق بتلعب بالدور. واحد من الفريق يمثّل، وفريقه بس اللي يخمّن. الباقي يتفرّجوا وممنوع يجاوبوا.</li>
    <li>لو فريقه عرف، الممثل يدوس "فريقي عرفها" والفريق ياخد نقطة، والدور يخلص على طول.</li>`
    : `<li>الباقي يقولوا بصوت عالي. أول واحد يقول الاسم صح، الممثل يدوس على اسمه وياخد نقطة، والدور يخلص على طول.</li>`}
    <li>لو الفيلم صعب، الممثل يفوّته وياخد غيره. لو الوقت خلص ومحدش عرف، الدور بيخلص من غير نقط.</li>
    <li>بعد كل دور يظهر الترتيب وييجي الدور على اللي بعده.</li>
    <li>${teams ? "الفريق اللي يعرف أكتر أفلام في الآخر يكسب." : "اللي يعرف أكتر أفلام في الآخر يكسب."}</li></ol></section></div>`;
  },

  ready: () => {
    const actor = pub.actorUid, mine = actor === me, off = pub.players?.[actor]?.online === false;
    const tm = isTeams() ? pub.actorTeam : null, myTeamUp = tm != null && teamOf(me) === tm;
    return `<div class="stage two">${shell(`${logo(turnSub())}
    <div class="wait">${mine
      ? `<div class="big">دورك تمثّل${tm != null ? " لفريقك" : ""}!</div><p>أول ما تدوس، اسم الفيلم هيظهر لك والوقت هيبدأ. خلّي الشاشة بعيد عن عيونهم.</p><button class="btn blue" data-a="begin" style="width:100%">ورّيني الفيلم وابدأ الوقت</button>`
      : `<div class="big">${esc(nameOf(actor))} هيمثّل</div><p>${tm == null ? "استعدوا... أول ما يبدأ الوقت هيشتغل هنا." : myTeamUp ? "ده فريقك! استعدوا تخمّنوا." : `دور ${teamTag(tm)}، إنتوا هتتفرّجوا بس.`}</p>${off && isBoss() ? `<button class="btn ghost" data-a="next" style="width:100%">${esc(nameOf(actor))} مش موجود، عدّي دوره</button>` : ""}`}
    </div>`)}${board("الترتيب")}</div>`;
  },

  turn: () => {
    const mine = pub.actorUid === me, n = pub.curWords || 1, teams = isTeams(), tm = pub.actorTeam;
    const title = mine && mySecret != null ? MOVIES[mySecret] : null;
    const award = teams
      ? `<button class="btn green big" data-a="award" data-id="team" style="margin-top:6px">فريقي عرفها ✓</button>`
      : `<div class="who">مين عرفها؟ دوس على اسمه</div><div class="chips">${players().filter(p => p.id !== me).map(p => `<button class="chip" data-a="award" data-id="${p.id}">${esc(p.name)}</button>`).join("")}</div>`;
    const myTeamUp = teams && teamOf(me) === tm;
    const card = mine
      ? shell(`${logo(turnSub("إنت بتمثّل"))}
        ${strip(title ? esc(title) : "...", title ? words(title) : 0)}
        <p class="hint">${title ? wordLabel(words(title)) + " · فيلم" : ""}</p>${ring()}${award}
        <div class="row" style="margin-top:12px"><button class="btn orange" data-a="skip">فوّت الفيلم ده</button></div>`)
      : shell(`${logo(turnSub())}
        <div class="wait"><div class="big">${esc(nameOf(pub.actorUid))} بيمثّل دلوقتي</div>
        <p>${!teams ? "بص عليه وقول اسم الفيلم بصوت عالي" : myTeamUp ? "<b>ده فريقك!</b> قول اسم الفيلم بصوت عالي" : `دور ${teamTag(tm)}. اتفرّج بس، ممنوع تجاوب 🤐`}</p>
        ${strip('<span aria-label="مخفي">؟ ؟ ؟</span>', n)}<p class="hint">${wordLabel(n)}</p>${ring()}
        <p class="hint">${teams ? ((sc => sc ? `فريقك معاه ${pointLabel(sc)}` : "فريقك لسه معاهوش نقط")(teamsNow()[teamOf(me)]?.score || 0)) : `نقطك لحد دلوقتي: <b>${pub.players?.[me]?.score || 0}</b>`}</p></div>`);
    return `<div class="stage two">${card}<div style="display:grid;gap:20px">${board("الترتيب")}${pub.log ? `<section class="panel"><h3>اتفوّت في الدور ده</h3>${log()}</section>` : ""}</div></div>`;
  },

  board: () => {
    const r = pub.result || {}, skipped = Object.values(pub.log || {}).filter(l => !l.by).length;
    const last = pub.turnNo >= total(), nx = last ? null : actorFor(pub.turnNo + 1);
    const canNext = isBoss() || nx?.uid === me;
    const won = r.team != null ? `${teamTag(r.team)} عرف الفيلم 🎉` : r.by ? `${esc(nameOf(r.by))} عرف الفيلم 🎉` : "محدش عرف الفيلم";
    return `<div class="stage two">${shell(`${logo(r.by || r.team != null ? "عرفوها!" : "الوقت خلص!")}
    <div class="wait"><div class="big">${won}</div>
    ${r.m ? `${strip(esc(r.m), 0)}<p class="hint">${r.by || r.team != null ? `${esc(nameOf(pub.actorUid))} وصّله` : "ده كان الفيلم"}</p>` : ""}
    ${skipped ? `<details style="text-align:start"><summary class="hint">اتفوّت ${filmLabel(skipped)} في الدور ده</summary>${log()}</details>` : ""}
    ${last ? `<p style="margin-top:18px">ده كان آخر دور!</p>` : `<p style="margin-top:18px">الدور الجاي على <b>${esc(nameOf(nx.uid))}</b>${nx.uid === me ? " (إنت)" : ""}${nx.team != null ? ` من ${teamTag(nx.team)}` : ""}</p>`}
    ${canNext ? `<button class="btn green" data-a="next" style="width:100%">${last ? "شوف مين كسب" : "الدور الجاي"}</button>` : `<p class="hint">مستنيين ${esc(nameOf(pub.host))} أو ${esc(nameOf(nx?.uid))} يكمّلوا</p>`}</div>`)}
    ${board(`الترتيب بعد الدور ${pub.turnNo}`)}</div>`;
  },

  over: () => {
    let head;
    if (isTeams()) {
      const ts = teamsNow().map((t, i) => ({ ...t, i })), best = Math.max(...ts.map(t => t.score)), w = ts.filter(t => t.score === best);
      head = w.length > 1 ? `<div class="big">تعادل!</div><p>${w.map(t => teamTag(t.i)).join(" ")} كل فريق معاه ${pointLabel(best)}</p>`
        : `<div class="big">${teamTag(w[0].i)} كسب!</div><p>${w[0].members.map(id => esc(nameOf(id))).join("، ")}</p><p>عرفوا ${filmLabel(best)}</p>`;
    } else {
      const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0)), best = ps[0]?.score || 0, w = ps.filter(p => (p.score || 0) === best);
      head = `<div class="big">${w.map(p => esc(p.name)).join(" و")} ${w.length > 1 ? "كسبوا!" : "كسب!"}</div><p>عرف ${filmLabel(best)}</p>`;
    }
    return `<div class="stage two">${shell(`${logo("خلصت اللعبة")}<div class="wait"><div class="crown">🏆</div>${head}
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
  // the actor ends the turn (and reveals the title); others take over after a grace period
  if (db.now() >= pub.endsAt + (pub.actorUid === me ? 0 : 4000)) endTurn();
}

// ---------- actions ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");

function pickMovie(extraUsed = []) {
  const used = new Set([...Object.keys(pub.used || {}).map(Number), ...extraUsed]);
  let pool = MOVIES.map((_, i) => i).filter(i => !used.has(i));
  const reset = !pool.length;
  if (reset) pool = MOVIES.map((_, i) => i).filter(i => !extraUsed.includes(i));
  return { i: pool[Math.floor(Math.random() * pool.length)], reset };
}

async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`rooms/${c}/pub`);
  if (!room) { err = "مفيش أوضة بالكود ده. اتأكد منه."; render(); return; }
  const mineBefore = room.players?.[me];
  if (!mineBefore && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = `الأوضة مليانة، الحد ${MAX_PLAYERS} لاعب.`; render(); return; }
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
const val = id => { const el = document.getElementById(id); return el ? +el.value : undefined; };

const A = {
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    let c = newCode();
    while (await db.get(`rooms/${c}/pub/host`)) c = newCode();
    await db.update(`rooms/${c}/pub`, { host: me, createdAt: NOW, status: "lobby", turnNo: 0, settings: { turnSec: 60, rounds: 2, mode: "solo", teamCount: 2, teamTurns: 5 } });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    if (!c) { err = "اكتب كود الأوضة، أو اعمل أوضة جديدة"; render(); return; }
    await enter(c, name);
  },
  set() {
    const s = { ...S(), turnSec: val("ts") ?? S().turnSec, rounds: val("rs") ?? S().rounds, teamCount: val("tc") ?? S().teamCount, teamTurns: val("tt") ?? S().teamTurns };
    const ch = { settings: s };
    if (isTeams() && s.teamCount !== S().teamCount) ch.teams = randomTeams(s.teamCount);
    db.update(R("pub"), ch);
  },
  mode(m) {
    const ch = { "settings/mode": m };
    if (m === "teams" && !isTeams()) ch.teams = randomTeams(S().teamCount || 2);
    db.update(R("pub"), ch);
  },
  shuffle() { db.update(R("pub"), { teams: randomTeams(S().teamCount || 2) }); },
  kick(id) { db.update(R("pub/players"), { [id]: null }); },
  start() {
    const ch = { status: "ready", turnNo: 1, log: null, result: null, endsAt: null, curWords: null };
    players().forEach(p => { ch[`players/${p.id}/score`] = 0; ch[`players/${p.id}/got`] = 0; });
    let teams;
    if (isTeams()) { teams = fixTeams(pub.teams, S().teamCount || 2).map(t => ({ members: t.members, score: 0 })); ch.teams = teams; }
    const a = actorFor(1, teams);
    ch.actorUid = a.uid; ch.actorTeam = a.team;
    db.update(R("pub"), ch);
  },
  begin() {
    if (pub.actorUid !== me || pub.status !== "ready") return;
    const { i, reset } = pickMovie();
    db.update(`rooms/${code}`, { [`secret/${me}`]: { i }, "pub/status": "turn", "pub/endsAt": db.now() + (S().turnSec || 60) * 1000, "pub/curWords": words(MOVIES[i]), ...(reset ? { "pub/used": null } : {}) });
  },
  award(id) { resolve(id); },
  skip() { resolve(null); },
  next() {
    if (pub.status === "board" && pub.turnNo >= total()) { db.update(R("pub"), { status: "over" }); return; }
    const t = pub.turnNo + 1, a = actorFor(t);
    db.update(R("pub"), { status: "ready", turnNo: t, actorUid: a.uid, actorTeam: a.team, log: null, result: null, endsAt: null, curWords: null });
  },
  again() { db.update(R("pub"), { status: "lobby", turnNo: 0, log: null, result: null, endsAt: null, curWords: null, actorUid: null, actorTeam: null }); },
  leave() { leave(); },
};

function resolve(by) {
  if (pub.actorUid !== me || pub.status !== "turn" || mySecret == null || db.now() >= pub.endsAt) return;
  const cur = mySecret;
  if (by === "team") {
    const tm = pub.actorTeam;
    db.update(`rooms/${code}`, { [`pub/used/${cur}`]: true, "pub/status": "board", "pub/result": { m: MOVIES[cur], team: tm },
      [`pub/teams/${tm}/score`]: INC(1), [`pub/players/${me}/got`]: INC(1) });
    return;
  }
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
  if (pub.actorUid === me && mySecret != null) ch.result = { m: MOVIES[mySecret] };
  db.update(R("pub"), ch).finally(() => setTimeout(() => { ending = false; }, 1500));
}
function buzz() {
  try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(300); } catch {}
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
