import { connect, INC, NOW } from "./db.js";
import { MOVIES } from "./movies.js";
import { PLAYS } from "./plays.js";
import { SONGS } from "./songs.js";
import { SERIES } from "./series.js";
import qrcode from "./qrcode.js";

// ---------- icons & helpers ----------
const CLAP = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><rect x="4" y="12" width="24" height="16" rx="2"/><path d="M4 12l2-6 22-2 1 6z"/><path d="M10 6l3 5M17 5l3 5M23 4l3 5"/><path d="M13 17v7l6-3.5z" fill="#222"/></svg>';
const MASK = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><path d="M5 6c6 2 10 2 16 0v9c0 6-4 10-8 10s-8-4-8-10z"/><circle cx="10" cy="12" r="1.5" fill="#222"/><circle cx="16" cy="12" r="1.5" fill="#222"/><path d="M10 18c2 2 4 2 6 0"/></svg>';
const NOTE = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><path d="M12 24V8l14-3v15"/><circle cx="9" cy="24" r="3"/><circle cx="23" cy="21" r="3"/></svg>';
const TV = '<svg viewBox="0 0 32 32" fill="none" stroke="#222" stroke-width="2"><rect x="3" y="9" width="26" height="17" rx="2"/><path d="M11 3l5 6 5-6"/><rect x="6" y="12" width="15" height="11"/></svg>';

// The four strips of the physical card. forms = [one, two, many]
const CATS = [
  { id: "film", name: "فيلم", plural: "أفلام", forms: ["فيلم", "فيلمين", "أفلام"], color: "var(--blue)", ink: "#fff", icon: CLAP, items: MOVIES },
  { id: "play", name: "مسرحية", plural: "مسرحيات", forms: ["مسرحية", "مسرحيتين", "مسرحيات"], color: "var(--rred)", ink: "#fff", icon: MASK, items: PLAYS },
  { id: "song", name: "أغنية", plural: "أغاني", forms: ["أغنية", "أغنيتين", "أغاني"], color: "var(--green)", ink: "#fff", icon: NOTE, items: SONGS },
  { id: "series", name: "مسلسل", plural: "مسلسلات", forms: ["مسلسل", "مسلسلين", "مسلسلات"], color: "var(--orange)", ink: "#2a1a00", icon: TV, items: SERIES },
];
const GENERIC = ["حاجة", "حاجتين", "حاجات"];
const CAT = id => CATS.find(c => c.id === id) || CATS[0];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const words = m => m.trim().split(/\s+/).length;
const wordLabel = n => n === 1 ? "كلمة واحدة" : n === 2 ? "كلمتين" : `${n} كلمات`;
const pointLabel = n => n === 1 ? "نقطة" : n === 2 ? "نقطتين" : n >= 3 && n <= 10 ? `${n} نقط` : `${n} نقطة`;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const SCREEN = (QS.get("screen") || "").trim().toUpperCase() || null;
const KEY = k => (LOCAL ? "bkl-" : "bk-") + k;
const MAX_PLAYERS = 20;
const TEAMS = [["الأزرق", "var(--blue)", "#fff"], ["الأحمر", "var(--rred)", "#fff"], ["الأخضر", "var(--green)", "#fff"], ["البرتقالي", "var(--orange)", "#2a1a00"]];
const teamTag = i => `<span class="tag" style="background:${TEAMS[i][1]};color:${TEAMS[i][2]}">فريق ${TEAMS[i][0]}</span>`;
const catTag = id => { const c = CAT(id); return `<span class="tag" style="background:${c.color};color:${c.ink}">${c.name}</span>`; };

// ---------- state ----------
let db, me;
let code = null, pub = null, mySecret = null, err = "", unsub = [];
const app = document.getElementById("app");
const top = document.getElementById("top");

const S = () => pub?.settings || {};
const isTeams = () => S().mode === "teams";
const enabledCats = () => { const on = CATS.filter(c => S().cats?.[c.id] !== false); return on.length ? on : [CATS[0]]; };
const forms = () => { const e = enabledCats(); return e.length === 1 ? e[0].forms : GENERIC; };
const countLabel = (n, f = forms()) => !n ? `ولا ${f[0]}` : n === 1 ? f[0] : n === 2 ? f[1] : n <= 10 ? `${n} ${f[2]}` : `${n} ${f[0]}`;
const noneYet = () => `لسه ماعرفش ${forms() === GENERIC ? "حاجة" : forms()[2]}`;
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const hostOnline = () => pub?.players?.[pub.host]?.online !== false;
const isBoss = () => !SCREEN && pub && (pub.host === me || !hostOnline());
const nameOf = id => pub?.players?.[id]?.name || "؟";
const left = () => pub?.endsAt ? Math.max(0, Math.ceil((pub.endsAt - db.now()) / 1000)) : (S().turnSec || 60);
const R = p => `rooms/${code}/${p}`;
const itemOf = s => s ? CAT(s.c).items[s.i] : null;
const joinUrl = () => location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
const screenUrl = () => location.pathname + "?" + (LOCAL ? "local=1&" : "") + "screen=" + code;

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

// ---------- rendering pieces ----------
const stars = side => `<div class="stars ${side}" aria-hidden="true">${"<span>★</span>".repeat(5)}</div>`;
const logo = sub => `<div class="logo"><bdi dir="ltr">U-Act-It</bdi>${sub ? `<small>${sub}</small>` : ""}</div>`;
const shell = inner => `<div class="card"><div class="ticket">${stars("r")}${stars("l")}${inner}</div></div>`;
const wordBoxes = n => `<div class="words">${Array.from({ length: n }, (_, i) => `<span>${i + 1}</span>`).join("")}</div>`;
const strip = (inner, n, cat) => { const c = CAT(cat); return `<div class="strip"><span>${c.icon}</span><div class="bar movie" style="background:${c.color};color:${c.ink}">${inner}${n ? wordBoxes(n) : ""}</div></div>`; };
const turnSub = extra => `الدور ${pub.turnNo} من ${total()}${isTeams() && pub.actorTeam != null ? ` · ${teamTag(pub.actorTeam)}` : ""}${extra ? " · " + extra : ""}`;
const playing = () => pub.status !== "lobby" && pub.status !== "over";

function ring(big) {
  const sec = S().turnSec || 60, l = left(), r = 36, c = 2 * Math.PI * r, col = l <= 10 ? "var(--rred)" : "var(--blue)";
  return `<div class="timer${big ? " big" : ""}" data-timer="${big ? "big" : ""}"><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="${r}" fill="none" stroke="#eee5d8" stroke-width="8"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - l / sec)}" transform="rotate(-90 43 43)"/></svg><b>${l}</b></div>`;
}
function board(title) {
  if (isTeams()) return teamBoard(title);
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name, "ar"));
  const max = Math.max(1, ...ps.map(p => p.score || 0));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ps.map((p, k) => `<li><span class="rk">${k + 1}</span><div><div class="nm">${esc(p.name)}${p.id === me && !SCREEN ? " (إنت)" : ""}${p.id === pub.actorUid && playing() ? " 🎬" : ""}</div><div class="sub">${p.score ? `عرف ${countLabel(p.score)}` : noneYet()}${p.got ? ` · وصّل ${countLabel(p.got)} وهو بيمثّل` : ""}</div><div class="meter"><i style="width:${(p.score || 0) / max * 100}%"></i></div></div><span class="pt">${p.score || 0}</span></li>`).join("")}</ol></section>`;
}
function teamBoard(title) {
  const ts = teamsNow().map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score || a.i - b.i), mine = SCREEN ? -1 : teamOf(me);
  const max = Math.max(1, ...ts.map(t => t.score));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ts.map((t, k) => `<li style="border-inline-start:8px solid ${TEAMS[t.i][1]}"><span class="rk">${k + 1}</span><div><div class="nm">فريق ${TEAMS[t.i][0]}${t.i === mine ? " (فريقك)" : ""}</div>
    <div class="sub">${t.members.map(id => esc(nameOf(id)) + (id === pub.actorUid && playing() ? " 🎬" : "")).join("، ")}</div><div class="meter"><i style="width:${t.score / max * 100}%;background:${TEAMS[t.i][1]}"></i></div></div><span class="pt">${t.score}</span></li>`).join("")}</ol></section>`;
}
function teamList() {
  return `<div class="teams">${teamsNow().map((t, i) => `<div class="team"><div class="bar" style="background:${TEAMS[i][1]};color:${TEAMS[i][2]}"><span>فريق ${TEAMS[i][0]}</span><span>${t.members.length}</span></div>
    <div class="mem">${t.members.map(id => `<span class="${id === me && !SCREEN ? "me" : ""}">${esc(nameOf(id))}</span>`).join("") || '<span class="sub">لسه فاضي</span>'}</div></div>`).join("")}</div>`;
}
function log() {
  const l = Object.values(pub?.log || {}).sort((a, b) => (b.t || 0) - (a.t || 0));
  return `<ul class="log">${l.map(x => `<li><span class="skip">${esc(x.m)}</span><span>${catTag(x.c)} اتفوّت</span></li>`).join("")}</ul>`;
}
function feed(limit = 8) {
  const h = Object.values(pub?.history || {}).sort((a, b) => (b.n || 0) - (a.n || 0)).slice(0, limit);
  if (!h.length) return "";
  return `<section class="panel"><h3>اللي حصل</h3><ul class="feed">${h.map(x => {
    const who = x.team != null ? teamTag(x.team) : x.by ? `<b>${esc(nameOf(x.by))}</b>` : null;
    return `<li><span class="n">${x.n}</span><span>${x.m ? `${catTag(x.c)} «${esc(x.m)}» · ` : ""}${who ? `${who} عرفها` : "محدش عرفها"}<span class="sub"> · مثّلها ${esc(nameOf(x.a))}</span></span></li>`;
  }).join("")}</ul></section>`;
}
const opt = (id, label, vals, cur, fmt = v => v) => `<div><label for="${id}">${label}</label><select id="${id}" data-a="set">${vals.map(v => `<option value="${v}" ${v === cur ? "selected" : ""}>${fmt(v)}</option>`).join("")}</select></div>`;
const catToggles = () => `<div class="cats">${CATS.map(c => { const on = enabledCats().includes(c);
  return isBoss() ? `<button class="catbtn" data-a="cat" data-id="${c.id}" aria-pressed="${on}" style="--c:${c.color};--k:${c.ink}"><span>${c.icon}</span><b>${c.plural}</b><i>${on ? "✓" : ""}</i></button>`
    : on ? `<span class="catbtn" aria-pressed="true" style="--c:${c.color};--k:${c.ink}"><span>${c.icon}</span><b>${c.plural}</b></span>` : ""; }).join("")}</div>`;
const progress = () => `<div class="progress"><span>الدور ${pub.turnNo} من ${total()}</span><div class="pbar"><i style="width:${Math.min(100, (pub.turnNo - (pub.status === "board" ? 0 : 1)) / Math.max(1, total()) * 100)}%"></i></div></div>`;

// ---------- phone screens ----------
const V = {
  join: () => `<div class="stage" style="max-width:520px;margin:0 auto">${shell(`${logo("أفلام ومسرحيات وأغاني ومسلسلات بالإشارة")}
    ${CATS.map(c => `<div class="strip"><span>${c.icon}</span><div class="bar" style="background:${c.color};color:${c.ink}">${c.plural}</div></div>`).join("")}
    <form id="jf"><label for="nm">اسمك</label><input id="nm" value="${esc(store.get(KEY("name")) || "")}" maxlength="16" autocomplete="nickname" required>
    <label for="cd">كود الأوضة (لو هتدخل أوضة صاحبك)</label><input id="cd" value="${esc(QS.get("room") || "")}" placeholder="مثلاً KFRT7" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;direction:ltr;text-align:center">
    <div class="row" style="margin-top:14px"><button class="btn" type="submit" data-a="join">ادخل الأوضة</button><button class="btn blue" type="button" data-a="create">اعمل أوضة جديدة</button></div>
    ${err ? `<div class="err">${esc(err)}</div>` : ""}</form>`)}</div>`,

  lobby: () => {
    const ps = players(), s = S(), teams = isTeams(), n = s.teamCount || 2;
    const need = teams ? n * 2 : 2, canStart = ps.length >= need;
    const summary = teams ? `${n} فرق · ${s.teamTurns} أدوار لكل فريق · ${s.turnSec} ثانية للدور` : `كل واحد هيمثّل ${s.rounds} ${s.rounds === 1 ? "مرة" : "مرات"} · ${s.turnSec} ثانية للدور`;
    return `<div class="stage two">${shell(`${logo("مستنيين الشلة")}
    <label>كود الأوضة، ابعته لأصحابك</label><div class="code" dir="ltr">${code}</div>
    <p class="hint" dir="ltr" style="overflow-wrap:anywhere">${esc(joinUrl())}</p>
    <label>اللي دخلوا (${ps.length} من ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${isBoss() && p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="شيل ${esc(p.name)}">×</button>` : ""}</span>`).join("")}</div>
    <label>${isBoss() ? "هنمثّل إيه؟ (اختار واحدة أو أكتر)" : "هنمثّل"}</label>${catToggles()}
    ${isBoss() ? `<label>طريقة اللعب</label><div class="persp" role="group"><button data-a="mode" data-id="solo" aria-pressed="${!teams}">كل واحد لنفسه</button><button data-a="mode" data-id="teams" aria-pressed="${teams}">فرق</button></div>` : ""}
    ${teams ? `${teamList()}${isBoss() ? `<button class="btn ghost" data-a="shuffle" style="width:100%">🔀 قسّم الفرق تاني</button>` : ""}` : ""}
    ${isBoss() ? `<div class="row">${opt("ts", "وقت الدور", [45, 60, 90, 120], s.turnSec, v => `${v} ثانية`)}
      ${teams ? `${opt("tc", "عدد الفرق", [2, 3, 4], n)}${opt("tt", "أدوار لكل فريق", [3, 5, 8, 10], s.teamTurns)}` : opt("rs", "عدد اللفات", [1, 2, 3, 4], s.rounds)}</div>
    <button class="btn green" data-a="start" style="width:100%;margin-top:16px" ${canStart ? "" : "disabled"}>يلا نبدأ</button>
    <p class="hint">${canStart ? summary : teams ? `محتاجين ${need} لاعبين على الأقل عشان ${n} فرق` : "محتاجين لاعبين اتنين على الأقل"}</p>`
    : `<p class="hint" style="margin-top:14px">${esc(nameOf(pub.host))} هو اللي هيبدأ اللعب · ${teams ? "فرق · " : ""}${summary}</p>`}
    <a class="btn ghost" href="${esc(screenUrl())}" target="_blank" rel="noopener" style="width:100%;margin-top:10px;text-decoration:none">📺 افتح الشاشة الكبيرة</a>
    <p class="hint">افتحها على لابتوب أو تليفزيون، بتعرض الكود والترتيب والوقت للكل</p>`)}
    <section class="panel"><h3>إزاي بنلعب؟</h3><ol style="margin:0;padding-inline-start:20px;display:grid;gap:6px">
    <li>كل دور واحد بيمثّل، والاسم بيظهر على موبايله هو بس. الكل بيشوف النوع (فيلم، مسرحية، أغنية، مسلسل) وعدد الكلمات.</li>
    <li>يمثّل بإيده من غير ولا كلمة: عدد الكلمات، كل كلمة بمقاطعها، ومن غير ما يشاور على حاجة مكتوبة.</li>
    ${teams ? `<li>الفرق بتلعب بالدور. واحد من الفريق يمثّل، وفريقه بس اللي يخمّن. الباقي يتفرّجوا وممنوع يجاوبوا.</li>
    <li>لو فريقه عرف، الممثل يدوس "فريقي عرفها" والفريق ياخد نقطة، والدور يخلص على طول.</li>`
    : `<li>الباقي يقولوا بصوت عالي. أول واحد يقول الاسم صح، الممثل يدوس على اسمه وياخد نقطة، والدور يخلص على طول.</li>`}
    <li>لو صعبة، الممثل يفوّتها وياخد غيرها. لو الوقت خلص ومحدش عرف، الدور بيخلص من غير نقط.</li>
    <li>بعد كل دور يظهر الترتيب وييجي الدور على اللي بعده.</li>
    <li>${teams ? "الفريق اللي يعرف أكتر في الآخر يكسب." : "اللي يعرف أكتر في الآخر يكسب."}</li></ol></section></div>`;
  },

  ready: () => {
    const actor = pub.actorUid, mine = actor === me, off = pub.players?.[actor]?.online === false;
    const tm = isTeams() ? pub.actorTeam : null, myTeamUp = tm != null && teamOf(me) === tm;
    return `<div class="stage two">${shell(`${logo(turnSub())}
    <div class="wait">${mine
      ? `<div class="big">دورك تمثّل${tm != null ? " لفريقك" : ""}!</div><p>أول ما تدوس، الاسم هيظهر لك والوقت هيبدأ. خلّي الشاشة بعيد عن عيونهم.</p><button class="btn blue" data-a="begin" style="width:100%">ورّيني وابدأ الوقت</button>`
      : `<div class="big">${esc(nameOf(actor))} هيمثّل</div><p>${tm == null ? "استعدوا... أول ما يبدأ الوقت هيشتغل هنا." : myTeamUp ? "ده فريقك! استعدوا تخمّنوا." : `دور ${teamTag(tm)}، إنتوا هتتفرّجوا بس.`}</p>${off && isBoss() ? `<button class="btn ghost" data-a="next" style="width:100%">${esc(nameOf(actor))} مش موجود، عدّي دوره</button>` : ""}`}
    </div>`)}${board("الترتيب")}</div>`;
  },

  turn: () => {
    const mine = pub.actorUid === me, n = pub.curWords || 1, teams = isTeams(), tm = pub.actorTeam;
    const title = mine ? itemOf(mySecret) : null, cat = mine && mySecret ? mySecret.c : pub.curCat;
    const award = teams
      ? `<button class="btn green big" data-a="award" data-id="team" style="margin-top:6px">فريقي عرفها ✓</button>`
      : `<div class="who">مين عرفها؟ دوس على اسمه</div><div class="chips">${players().filter(p => p.id !== me).map(p => `<button class="chip" data-a="award" data-id="${p.id}">${esc(p.name)}</button>`).join("")}</div>`;
    const myTeamUp = teams && teamOf(me) === tm;
    const card = mine
      ? shell(`${logo(turnSub("إنت بتمثّل"))}
        ${strip(title ? esc(title) : "...", title ? words(title) : 0, cat)}
        <p class="hint">${title ? `${wordLabel(words(title))} · ${CAT(cat).name}` : ""}</p>${ring()}${award}
        <div class="row" style="margin-top:12px"><button class="btn orange" data-a="skip">فوّتها وهات غيرها</button></div>`)
      : shell(`${logo(turnSub())}
        <div class="wait"><div class="big">${esc(nameOf(pub.actorUid))} بيمثّل دلوقتي</div>
        <p>${!teams ? "بص عليه وقول الاسم بصوت عالي" : myTeamUp ? "<b>ده فريقك!</b> قول الاسم بصوت عالي" : `دور ${teamTag(tm)}. اتفرّج بس، ممنوع تجاوب 🤐`}</p>
        ${strip('<span aria-label="مخفي">؟ ؟ ؟</span>', n, cat)}<p class="hint">${CAT(cat).name} · ${wordLabel(n)}</p>${ring()}
        <p class="hint">${teams ? ((sc => sc ? `فريقك معاه ${pointLabel(sc)}` : "فريقك لسه معاهوش نقط")(teamsNow()[teamOf(me)]?.score || 0)) : `نقطك لحد دلوقتي: <b>${pub.players?.[me]?.score || 0}</b>`}</p></div>`);
    return `<div class="stage two">${card}<div style="display:grid;gap:20px">${board("الترتيب")}${pub.log ? `<section class="panel"><h3>اتفوّت في الدور ده</h3>${log()}</section>` : ""}</div></div>`;
  },

  board: () => {
    const r = pub.result || {}, skipped = Object.values(pub.log || {}).length;
    const last = pub.turnNo >= total(), nx = last ? null : actorFor(pub.turnNo + 1);
    const canNext = isBoss() || nx?.uid === me;
    return `<div class="stage two">${shell(`${logo(r.by || r.team != null ? "عرفوها!" : "الوقت خلص!")}
    <div class="wait"><div class="big">${resultLine(r)}</div>
    ${r.m ? `${strip(esc(r.m), 0, r.c)}<p class="hint">${CAT(r.c).name} · ${r.by || r.team != null ? `${esc(nameOf(pub.actorUid))} وصّلها` : "دي كانت الإجابة"}</p>` : ""}
    ${skipped ? `<details style="text-align:start"><summary class="hint">اتفوّت ${skipped === 1 ? "واحدة" : skipped === 2 ? "اتنين" : skipped} في الدور ده</summary>${log()}</details>` : ""}
    ${last ? `<p style="margin-top:18px">ده كان آخر دور!</p>` : `<p style="margin-top:18px">الدور الجاي على <b>${esc(nameOf(nx.uid))}</b>${nx.uid === me ? " (إنت)" : ""}${nx.team != null ? ` من ${teamTag(nx.team)}` : ""}</p>`}
    ${canNext ? `<button class="btn green" data-a="next" style="width:100%">${last ? "شوف مين كسب" : "الدور الجاي"}</button>` : `<p class="hint">مستنيين ${esc(nameOf(pub.host))} أو ${esc(nameOf(nx?.uid))} يكمّلوا</p>`}</div>`)}
    ${board(`الترتيب بعد الدور ${pub.turnNo}`)}</div>`;
  },

  over: () => `<div class="stage two">${shell(`${logo("خلصت اللعبة")}<div class="wait"><div class="crown">🏆</div>${winnerHead()}
    ${isBoss() ? `<button class="btn" data-a="again" style="width:100%">نلعب تاني</button>` : `<p class="hint">${esc(nameOf(pub.host))} يقدر يبدأ لعبة جديدة</p>`}</div>`)}${board("الترتيب النهائي")}</div>`,
};
const resultLine = r => r.team != null ? `${teamTag(r.team)} عرف 🎉` : r.by ? `${esc(nameOf(r.by))} عرف 🎉` : "محدش عرف";
function winnerHead() {
  if (isTeams()) {
    const ts = teamsNow().map((t, i) => ({ ...t, i })), best = Math.max(...ts.map(t => t.score)), w = ts.filter(t => t.score === best);
    return w.length > 1 ? `<div class="big">تعادل!</div><p>${w.map(t => teamTag(t.i)).join(" ")} كل فريق معاه ${pointLabel(best)}</p>`
      : `<div class="big">${teamTag(w[0].i)} كسب!</div><p>${w[0].members.map(id => esc(nameOf(id))).join("، ")}</p><p>عرفوا ${countLabel(best)}</p>`;
  }
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0)), best = ps[0]?.score || 0, w = ps.filter(p => (p.score || 0) === best);
  return `<div class="big">${w.map(p => esc(p.name)).join(" و")} ${w.length > 1 ? "كسبوا!" : "كسب!"}</div><p>عرف ${countLabel(best)}</p>`;
}

// ---------- big screen (TV / laptop), view only ----------
const tvSub = () => isTeams() && pub.actorTeam != null ? `دور ${teamTag(pub.actorTeam)}` : "";
const tvSide = title => `<div class="tvside">${board(title)}${feed()}</div>`;
const TVV = {
  none: () => `<div class="tvcenter">${shell(`${logo("الشاشة الكبيرة")}<div class="wait"><div class="big">مفيش أوضة بالكود ${esc(SCREEN)}</div><p>اتأكد من الكود، أو اعمل أوضة من الموبايل الأول.</p></div>`)}</div>`,
  lobby: () => { const ps = players();
    return `<div class="tvgrid">${shell(`${logo("ادخلوا من موبايلاتكم")}
      <div class="join"><div id="qr" class="qr" aria-label="QR"></div><div><div class="code" dir="ltr">${code}</div><p class="url" dir="ltr">${esc(joinUrl().replace(/^https?:\/\//, ""))}</p></div></div>
      <p class="lead tvcats">هنمثّل: ${enabledCats().map(c => catTag(c.id)).join(" ")}</p>`)}
      <div class="tvside"><section class="panel"><h3>اللي دخلوا (${ps.length} من ${MAX_PLAYERS})</h3>
      ${isTeams() ? teamList() : `<div class="players">${ps.map(p => `<span class="${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}</span>`).join("")}</div>`}
      <p class="hint">${esc(nameOf(pub.host))} هيبدأ أول ما الكل يدخل</p></section></div></div>`; },
  ready: () => `<div class="tvgrid">${shell(`${logo(tvSub())}${progress()}
      <div class="wait"><div class="huge">${esc(nameOf(pub.actorUid))}</div><p class="lead">${isTeams() ? `هيمثّل لـ${teamTag(pub.actorTeam)}` : "هيمثّل الدور ده"}</p><p class="hint">مستنيينه يبدأ الوقت من موبايله</p></div>`)}${tvSide("الترتيب")}</div>`,
  turn: () => { const n = pub.curWords || 1, cat = pub.curCat, sk = Object.values(pub.log || {}).length;
    return `<div class="tvgrid">${shell(`${logo(tvSub())}${progress()}
      <div class="wait"><p class="lead"><b>${esc(nameOf(pub.actorUid))}</b> بيمثّل ${isTeams() ? `· يخمّن ${teamTag(pub.actorTeam)} بس` : "· الكل يخمّن"}</p>
      ${strip('<span aria-label="مخفي">؟ ؟ ؟</span>', n, cat)}<p class="lead">${CAT(cat).name} · ${wordLabel(n)}</p>${ring(true)}
      ${sk ? `<p class="hint">اتفوّت ${sk === 1 ? "واحدة" : sk === 2 ? "اتنين" : sk} في الدور ده</p>` : ""}</div>`)}${tvSide("الترتيب")}</div>`; },
  board: () => { const r = pub.result || {}, last = pub.turnNo >= total(), nx = last ? null : actorFor(pub.turnNo + 1);
    return `<div class="tvgrid">${shell(`${logo(r.by || r.team != null ? "عرفوها!" : "الوقت خلص!")}${progress()}
      <div class="wait"><div class="huge">${resultLine(r)}</div>${r.m ? `${strip(esc(r.m), 0, r.c)}<p class="lead">${CAT(r.c).name} · مثّلها ${esc(nameOf(pub.actorUid))}</p>` : ""}
      <p class="lead">${last ? "ده كان آخر دور!" : `الدور الجاي: <b>${esc(nameOf(nx.uid))}</b>${nx.team != null ? ` من ${teamTag(nx.team)}` : ""}`}</p></div>`)}${tvSide(`الترتيب بعد الدور ${pub.turnNo}`)}</div>`; },
  over: () => `<div class="tvgrid">${shell(`${logo("خلصت اللعبة")}<div class="wait"><div class="crown">🏆</div>${winnerHead()}</div>`)}${tvSide("الترتيب النهائي")}</div>`,
};

function render() {
  if (SCREEN) {
    top.innerHTML = pub ? `<span>الشاشة الكبيرة · أوضة <b dir="ltr">${code}</b></span>` : "";
    const html = (pub ? TVV[pub.status] || TVV.lobby : TVV.none)();
    if (app.dataset.html === html) return;
    app.dataset.html = html; app.innerHTML = html;
    drawQR();
    return;
  }
  const view = !code || !pub || !pub.players?.[me] ? "join" : pub.status;
  top.innerHTML = view === "join" ? "" : `<span>أوضة <b dir="ltr">${code}</b> · ${esc(nameOf(me))}</span><button data-a="leave">اخرج</button>`;
  const html = (V[view] || V.join)();
  if (app.dataset.html === html) return;
  app.dataset.html = html;
  app.innerHTML = html;
}
function drawQR() {
  const el = document.getElementById("qr");
  if (!el) return;
  try { const q = qrcode(0, "M"); q.addData(joinUrl()); q.make(); el.innerHTML = q.createSvgTag(6, 0); }
  catch { el.hidden = true; }
}
function tickTimers() {
  if (!pub || pub.status !== "turn") return;
  document.querySelectorAll("[data-timer]").forEach(t => { t.outerHTML = ring(t.dataset.timer === "big"); });
  if (SCREEN) return;
  // the actor ends the turn (and reveals the answer); others take over after a grace period
  if (db.now() >= pub.endsAt + (pub.actorUid === me ? 0 : 4000)) endTurn();
}

// ---------- actions ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");
const ukey = s => `${s.c}_${s.i}`;

// Pick a random enabled category (like the card's four strips), then an unused item in it.
function pickItem(extra = []) {
  const used = new Set([...Object.keys(pub.used || {}), ...extra]);
  for (const c of shuffle(enabledCats())) {
    const pool = c.items.map((_, i) => i).filter(i => !used.has(`${c.id}_${i}`));
    if (pool.length) return { s: { c: c.id, i: pool[Math.floor(Math.random() * pool.length)] }, reset: false };
  }
  const c = shuffle(enabledCats())[0], pool = c.items.map((_, i) => i).filter(i => !extra.includes(`${c.id}_${i}`));
  return { s: { c: c.id, i: pool[Math.floor(Math.random() * pool.length)] }, reset: true };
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
  unsub.push(db.watch(`rooms/${c}/secret/${me}`, v => { mySecret = v ? { c: v.c || "film", i: v.i } : null; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me]) db.update(R("pub/players"), { [me]: null });
  else if (code && pub?.players?.[me]) db.update(R(`pub/players/${me}`), { online: false });
  code = null; pub = null; mySecret = null; err = msg; store.set(KEY("room"), null); render();
}
const val = id => { const el = document.getElementById(id); return el ? +el.value : undefined; };
const histEntry = extra => ({ [`pub/history/${pub.turnNo}`]: { n: pub.turnNo, a: pub.actorUid, t: NOW, ...extra } });

const A = {
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    let c = newCode();
    while (await db.get(`rooms/${c}/pub/host`)) c = newCode();
    await db.update(`rooms/${c}/pub`, { host: me, createdAt: NOW, status: "lobby", turnNo: 0,
      settings: { turnSec: 60, rounds: 2, mode: "solo", teamCount: 2, teamTurns: 5, cats: { film: true, play: true, song: true, series: true } } });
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
  cat(id) {
    const on = enabledCats().map(c => c.id), next = on.includes(id) ? on.filter(x => x !== id) : [...on, id];
    if (!next.length) return; // keep at least one
    db.update(R("pub/settings"), { cats: Object.fromEntries(CATS.map(c => [c.id, next.includes(c.id)])) });
  },
  mode(m) {
    const ch = { "settings/mode": m };
    if (m === "teams" && !isTeams()) ch.teams = randomTeams(S().teamCount || 2);
    db.update(R("pub"), ch);
  },
  shuffle() { db.update(R("pub"), { teams: randomTeams(S().teamCount || 2) }); },
  kick(id) { db.update(R("pub/players"), { [id]: null }); },
  start() {
    const ch = { status: "ready", turnNo: 1, log: null, result: null, endsAt: null, curWords: null, curCat: null, history: null };
    players().forEach(p => { ch[`players/${p.id}/score`] = 0; ch[`players/${p.id}/got`] = 0; });
    let teams;
    if (isTeams()) { teams = fixTeams(pub.teams, S().teamCount || 2).map(t => ({ members: t.members, score: 0 })); ch.teams = teams; }
    const a = actorFor(1, teams);
    ch.actorUid = a.uid; ch.actorTeam = a.team;
    db.update(R("pub"), ch);
  },
  begin() {
    if (pub.actorUid !== me || pub.status !== "ready") return;
    const { s, reset } = pickItem();
    db.update(`rooms/${code}`, { [`secret/${me}`]: s, "pub/status": "turn", "pub/endsAt": db.now() + (S().turnSec || 60) * 1000, "pub/curWords": words(itemOf(s)), "pub/curCat": s.c, ...(reset ? { "pub/used": null } : {}) });
  },
  award(id) { resolve(id); },
  skip() { resolve(null); },
  next() {
    if (pub.status === "board" && pub.turnNo >= total()) { db.update(R("pub"), { status: "over" }); return; }
    const t = pub.turnNo + 1, a = actorFor(t);
    db.update(R("pub"), { status: "ready", turnNo: t, actorUid: a.uid, actorTeam: a.team, log: null, result: null, endsAt: null, curWords: null, curCat: null });
  },
  again() { db.update(R("pub"), { status: "lobby", turnNo: 0, log: null, result: null, endsAt: null, curWords: null, curCat: null, actorUid: null, actorTeam: null }); },
  leave() { leave(); },
};

function resolve(by) {
  if (pub.actorUid !== me || pub.status !== "turn" || !mySecret || db.now() >= pub.endsAt) return;
  const cur = mySecret, m = itemOf(cur);
  if (by === "team") {
    const tm = pub.actorTeam;
    db.update(`rooms/${code}`, { [`pub/used/${ukey(cur)}`]: true, "pub/status": "board", "pub/result": { m, c: cur.c, team: tm },
      [`pub/teams/${tm}/score`]: INC(1), [`pub/players/${me}/got`]: INC(1), ...histEntry({ m, c: cur.c, team: tm }) });
    return;
  }
  if (by) {
    db.update(`rooms/${code}`, { [`pub/used/${ukey(cur)}`]: true, "pub/status": "board", "pub/result": { m, c: cur.c, by },
      [`pub/players/${by}/score`]: INC(1), [`pub/players/${me}/got`]: INC(1), ...histEntry({ m, c: cur.c, by }) });
    return;
  }
  const { s, reset } = pickItem([ukey(cur)]);
  const ch = { [`pub/log/${db.key()}`]: { m, c: cur.c, t: NOW }, [`pub/used/${ukey(cur)}`]: true, "pub/curWords": words(itemOf(s)), "pub/curCat": s.c, [`secret/${me}`]: s };
  if (reset) ch["pub/used"] = { [ukey(cur)]: true };
  mySecret = s;
  db.update(`rooms/${code}`, ch);
  app.querySelector(".movie")?.classList.add("flash");
}
let ending = false;
function endTurn() {
  if (ending || pub.status !== "turn") return;
  ending = true;
  const ch = { "pub/status": "board" };
  if (pub.actorUid === me && mySecret) { const m = itemOf(mySecret); ch["pub/result"] = { m, c: mySecret.c }; Object.assign(ch, histEntry({ m, c: mySecret.c })); }
  else Object.assign(ch, histEntry({}));
  db.update(`rooms/${code}`, ch).finally(() => setTimeout(() => { ending = false; }, 1500));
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
  if (SCREEN) {
    document.body.classList.add("tv");
    code = SCREEN;
    db.watch(`rooms/${SCREEN}/pub`, v => { pub = v; render(); });
    setInterval(tickTimers, 250);
    return;
  }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) {
    const room = await db.get(`rooms/${saved}/pub`);
    if (room?.players?.[me]) { await db.update(`rooms/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`rooms/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  }
  render();
  setInterval(tickTimers, 250);
})();
