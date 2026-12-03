import { connect, NOW } from "../bedoun-kalam/db.js";

// ---------- roles ----------
const ROLES = {
  wolf: { name: "ديب", icon: "🐺", side: "wolves", desc: "بالليل بتصحى مع باقي الديابة وتختاروا بالإشارة مين تاكلوه. بالنهار بتمثّل إنك واحد غلبان من الحارة." },
  seer: { name: "العرّاف", icon: "🔮", side: "village", desc: "كل ليلة بتشاور على حد، والراوي يقولك بإيده هو ديب ولا لأ. الإجابة بتتسجّل كمان في كارتك هنا." },
  doctor: { name: "الدكتور", icon: "🩺", side: "village", desc: "كل ليلة بتختار حد تحميه من الديابة. ينفع تحمي نفسك، بس مش نفس الشخص ليلتين ورا بعض." },
  hunter: { name: "الصياد", icon: "🏹", side: "village", desc: "لو مُت بأي طريقة، بالليل أو بالتصويت، بتشاور على حد ياخد طلقتك ويموت معاك." },
  villager: { name: "من أهل الحارة", icon: "🧑‍🌾", side: "village", desc: "معندكش قوة غير عقلك وصوتك. ركّز في الكلام واكتشف الديابة وطلّعهم بالتصويت." },
};
const roleTag = r => `<span class="role r-${r}">${ROLES[r].icon} ${ROLES[r].name}</span>`;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const KEY = k => (LOCAL ? "dyl-" : "dy-") + k;
const MAX_PLAYERS = 20, MIN_PLAYERS = 5;
const NIGHTS = ["الأولى", "التانية", "التالتة", "الرابعة", "الخامسة", "السادسة", "السابعة", "التامنة", "التاسعة", "العاشرة"];
const DAYS = ["الأول", "التاني", "التالت", "الرابع", "الخامس", "السادس", "السابع", "التامن", "التاسع", "العاشر"];
const nightName = n => `الليلة ${NIGHTS[n - 1] || n}`;
const dayName = n => `اليوم ${DAYS[n - 1] || n}`;
const suggestWolves = n => n <= 6 ? 1 : n <= 11 ? 2 : n <= 16 ? 3 : 4;

// ---------- state ----------
let db, me;
let code = null, pub = null, sec = null, mst = null, err = "", unsub = [], peek = false, peekT = null;
const app = document.getElementById("app"), top = document.getElementById("top");

const S = () => pub?.settings || {};
const R = p => `wolves/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const alive = () => players().filter(p => p.alive !== false);
const nameOf = id => pub?.players?.[id]?.name || "؟";
const roleOf = id => mst?.roles?.[id];
const left = () => pub?.talkEnds ? Math.max(0, Math.ceil((pub.talkEnds - db.now()) / 1000)) : 0;
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const has = r => r === "wolf" || r === "villager" || !!S()[r];

// The script the narrator follows. Night order: everyone sleeps, wolves, doctor, seer, dawn.
const nightSteps = () => ["sleep", "wolves", ...(S().doctor ? ["doctor"] : []), ...(S().seer ? ["seer"] : []), "dawn"];
const daySteps = () => ["news", "talk", "verdict"];
const STEP_TITLE = { sleep: "الكل ينام", wolves: "الديابة", doctor: "الدكتور", seer: "العرّاف", dawn: "الصبح", news: "أخبار الصبح", talk: "النقاش والتصويت", verdict: "قرار الحارة", hunter: "طلقة الصياد" };

// ---------- pieces ----------
const moon = '<div class="moon" aria-hidden="true"></div>';
const logo = sub => `<div class="logo">الديابة${sub ? `<small>${sub}</small>` : ""}</div>`;
const shell = (inner, cls = "") => `<div class="card ${cls}"><div class="ticket">${inner}</div></div>`;
const say = t => `<blockquote class="say"><span class="q">قول:</span>${t}</blockquote>`;
const pickList = (ids, chosen, act = "pick", dis = () => false) => `<div class="chips">${ids.map(id => `<button class="chip ${chosen === id ? "on" : ""}" data-a="${act}" data-id="${id}" ${dis(id) ? "disabled" : ""}>${esc(nameOf(id))}</button>`).join("")}</div>`;

function roleCard() {
  const r = sec?.role;
  if (!r) return "";
  const dead = pub.players?.[me]?.alive === false;
  if (!peek) return `<button class="peek" data-a="peek">🂠 اضغط عشان تشوف دورك<small>اتأكد إن محدش بيبص على موبايلك</small></button>`;
  const mates = Object.entries(sec.mates || {}).filter(([id]) => id !== me).map(([, n]) => esc(n));
  const checks = Object.entries(sec.checks || {}).map(([id, w]) => `<li>${esc(nameOf(id))}: <b>${w ? "ديب 🐺" : "مش ديب"}</b></li>`).join("");
  return `<div class="rolecard r-${r}" data-a="peek"><div class="ri">${ROLES[r].icon}</div><div class="rn">${ROLES[r].name}${dead ? " (ميت)" : ""}</div><p>${ROLES[r].desc}</p>
    ${r === "wolf" ? `<p class="mates">${mates.length ? `الديابة اللي معاك: <b>${mates.join("، ")}</b>` : "إنت الديب الوحيد. خلّي بالك."}</p>` : ""}
    ${r === "seer" && checks ? `<ul class="checks">${checks}</ul>` : ""}<small>بيستخبى لوحده بعد شوية، أو دوس عليه</small></div>`;
}
function aliveList(withRoles) {
  return `<ul class="town">${players().map(p => { const d = p.alive === false, r = withRoles ? roleOf(p.id) : d ? p.role : null;
    return `<li class="${d ? "dead" : ""} ${p.online === false ? "off" : ""}"><span>${d ? "💀 " : ""}${esc(p.name)}${p.id === me ? " (إنت)" : ""}</span>${r ? roleTag(r) : ""}${withRoles && pub.status !== "lobby" ? `<button class="mini" data-a="${d ? "revive" : "kill"}" data-id="${p.id}" title="${d ? "رجّعه" : "موّته يدوي"}">${d ? "↺" : "☠"}</button>` : ""}</li>`; }).join("")}</ul>`;
}
function rules() {
  return `<details class="panel rules"><summary><h3>القواعد</h3></summary><ol>
    <li>فيه راوي بيدير اللعبة من موبايله ومبيلعبش. هو الوحيد اللي شايف أدوار الكل.</li>
    <li>كل لاعب بياخد دور سري على موبايله: ${["wolf", "villager", "seer", "doctor", "hunter"].filter(has).map(r => roleTag(r)).join(" ")}</li>
    <li><b>بالليل:</b> الكل يغمّض. الراوي يصحّي كل دور لوحده. الديابة يختاروا ضحية بالإشارة، الدكتور يحمي حد، العرّاف يكشف حد.</li>
    <li><b>الصبح:</b> الراوي يعلن مين مات (لو الدكتور حماه، محدش بيموت).</li>
    <li><b>النهار:</b> الكل يتناقش ويتهم، وبعدين يصوّت من موبايله. الراوي يطلّع اللي عليه أكتر أصوات (أو محدش لو مفيش اتفاق).</li>
    <li>الميت ميتكلمش ولا يصوّت ولا يلمّح.${S().reveal ? " دوره بيتكشف لما يموت." : " دوره مش بيتكشف لحد آخر اللعبة."}</li>
    <li>الحارة تكسب لو طلّعت كل الديابة. الديابة يكسبوا لو بقى عددهم قد أهل الحارة الباقيين.</li></ol></details>`;
}

// ---------- narrator ----------
function hostStep() {
  const st = pub.step, act = mst?.act || {}, n = pub.night;
  const wolves = players().filter(p => roleOf(p.id) === "wolf"), al = alive(), alId = al.map(p => p.id);
  const roleAlive = r => al.some(p => roleOf(p.id) === r);
  const next = (label, a = "next", ok = true) => `<button class="btn green" data-a="${a}" style="width:100%;margin-top:14px" ${ok ? "" : "disabled"}>${label}</button>`;
  const deadNote = r => `<p class="note2">${ROLES[r].name} مات. قول الكلام برضه واستنى شوية، عشان محدش يعرف.</p>`;
  switch (st) {
    case "sleep": return say("الليل نزل على الحارة 🌙 كله يغمّض عينه ويوطّي راسه. ممنوع حد يبص.") + next("الكل غمّض، يلا");
    case "wolves": {
      const aw = wolves.filter(p => p.alive !== false);
      return say(n === 1 ? "الديابة يصحوا ويبصّوا لبعض كويس... ويختاروا بالإشارة مين هياكلوه الليلة دي." : "الديابة يصحوا... ويختاروا بالإشارة مين هياكلوه الليلة دي.")
        + `<p class="who">الديابة: ${aw.map(p => `<b>${esc(p.name)}</b>`).join("، ")}</p><p class="who">مين الضحية؟</p>`
        + pickList(alId.filter(id => roleOf(id) !== "wolf"), act.victim)
        + (act.victim ? say("الديابة يغمّضوا.") : "") + next("التالي", "next", !!act.victim);
    }
    case "doctor": {
      if (!roleAlive("doctor")) return say("الدكتور يصحى... ويختار مين هيحميه الليلة.") + deadNote("doctor") + say("الدكتور يغمّض.") + next("التالي");
      const doc = al.find(p => roleOf(p.id) === "doctor");
      return say("الدكتور يصحى... ويشاور على حد عايز يحميه الليلة.") + `<p class="who">الدكتور: <b>${esc(doc.name)}</b>${mst.lastProtect ? ` · ميقدرش يحمي ${esc(nameOf(mst.lastProtect))} تاني الليلة دي` : ""}</p>`
        + pickList(alId, act.protect, "pick", id => id === mst.lastProtect) + (act.protect ? say("الدكتور يغمّض.") : "") + next("التالي", "next", !!act.protect);
    }
    case "seer": {
      if (!roleAlive("seer")) return say("العرّاف يصحى... ويشاور على حد عايز يعرف حقيقته.") + deadNote("seer") + say("العرّاف يغمّض.") + next("التالي");
      const s = al.find(p => roleOf(p.id) === "seer");
      return say("العرّاف يصحى... ويشاور على حد عايز يعرف حقيقته.") + `<p class="who">العرّاف: <b>${esc(s.name)}</b></p>`
        + pickList(alId.filter(id => id !== s.id), act.check)
        + (act.check ? `<div class="reveal ${roleOf(act.check) === "wolf" ? "bad" : "good"}">${esc(nameOf(act.check))} ${roleOf(act.check) === "wolf" ? "ديب 🐺 · شاورله بصباعك لفوق 👍" : "مش ديب · شاورله بصباعك لتحت 👎"}</div>${say("العرّاف يغمّض.")}` : "")
        + next("التالي", "next", !!act.check);
    }
    case "dawn": {
      const dead = act.victim && act.victim !== act.protect ? act.victim : null;
      return `<div class="sum"><p>الديابة اختاروا: <b>${esc(nameOf(act.victim))}</b></p>${S().doctor ? `<p>الدكتور حمى: <b>${act.protect ? esc(nameOf(act.protect)) : "محدش"}</b></p>` : ""}
        <p class="res">${dead ? `💀 ${esc(nameOf(dead))} هيموت` : "🛡️ الدكتور أنقذه! محدش هيموت"}</p></div>`
        + say("الكل يصحى! ☀️ الصبح طلع على الحارة.") + next("أعلن الصبح للكل", "dawn");
    }
    case "news": {
      const d = pub.news?.dead;
      return say(d ? `امبارح بالليل الديابة هجموا على <b>${esc(nameOf(d))}</b> 💀${S().reveal ? ` وطلع ${ROLES[roleOf(d)].name}.` : ""}` : "ليلة هادية! الديابة هجموا بس الدكتور كان هناك. محدش مات 🛡️")
        + (pub.news?.shot ? say(`وقبل ما يموت، الصياد خد معاه <b>${esc(nameOf(pub.news.shot))}</b>${S().reveal ? ` وطلع ${ROLES[roleOf(pub.news.shot)].name}.` : "."}`) : "")
        + `<label>وقت النقاش</label><div class="row">${[120, 180, 300].map(s => `<button class="btn ghost" data-a="talk" data-id="${s}">${s / 60} دقايق</button>`).join("")}</div>`;
    }
    case "talk": {
      const votes = pub.votes || {}, tally = {};
      alId.forEach(v => { const t = votes[v]; if (t && alId.includes(t)) tally[t] = (tally[t] || 0) + 1; });
      const voted = alId.filter(v => votes[v] && alId.includes(votes[v])).length;
      const rows = al.map(p => ({ ...p, c: tally[p.id] || 0 })).sort((a, b) => b.c - a.c);
      return say("اتناقشوا... مين فيكم شاكك في حد؟ لما تخلصوا، كل واحد يصوّت من موبايله.")
        + `<div class="timer" data-timer>${mmss(left())}</div><p class="who">صوّت ${voted} من ${al.length}</p>
        <ul class="tally">${rows.map(p => `<li><span>${esc(p.name)} <small>${roleTag(roleOf(p.id))}</small></span><b>${p.c}</b><button class="btn ${p.c && p.c === rows[0].c ? "" : "ghost"}" data-a="out" data-id="${p.id}">اطرده</button></li>`).join("")}</ul>`
        + `<button class="btn ghost" data-a="out" data-id="" style="width:100%;margin-top:10px">محدش يطلع النهارده</button>`;
    }
    case "verdict": {
      const o = pub.verdict?.out;
      return say(o ? `الحارة قررت تطلّع <b>${esc(nameOf(o))}</b>${S().reveal ? `، وطلع ${ROLES[roleOf(o)].name}.` : "."}` : "الحارة مااتفقتش على حد. محدش طلع النهارده.")
        + (pub.verdict?.shot ? say(`وقبل ما يموت، الصياد خد معاه <b>${esc(nameOf(pub.verdict.shot))}</b>${S().reveal ? ` وطلع ${ROLES[roleOf(pub.verdict.shot)].name}.` : "."}`) : "") + next(`يلا على ${nightName(n + 1)} 🌙`, "night");
    }
    case "hunter": {
      const h = pub.hunter;
      return say(`<b>${esc(nameOf(h))}</b> كان الصياد 🏹 قبل ما يموت بيشاور على حد ياخده معاه.`) + pickList(alId.filter(id => id !== h), act.shot)
        + next(act.shot ? `اضرب ${esc(nameOf(act.shot))}` : "اختار الضحية", "shoot", !!act.shot);
    }
  }
  return "";
}
function script() {
  const steps = pub.status === "night" ? nightSteps() : daySteps(), i = steps.indexOf(pub.step);
  return `<ol class="script">${steps.map((s, k) => `<li class="${k < i ? "done" : k === i ? "now" : ""}">${STEP_TITLE[s]}</li>`).join("")}${pub.step === "hunter" ? `<li class="now">${STEP_TITLE.hunter}</li>` : ""}</ol>`;
}
function hostView() {
  if (pub.status === "lobby") return hostLobby();
  if (pub.status === "over") return overView(true);
  const title = pub.status === "night" ? `${nightName(pub.night)} 🌙` : `${dayName(pub.night)} ☀️`;
  const log = Object.values(mst?.log || {}).sort((a, b) => a.t - b.t);
  return `<div class="stage two">${shell(`${logo(`إنت الراوي · ${title}`)}${script()}${hostStep()}`, pub.status)}
    <div style="display:grid;gap:20px"><section class="panel"><h3>الحارة كلها</h3><p class="sub">إنت بس اللي شايف الأدوار. ☠ و↺ للتصحيح لو حصل غلط.</p>${aliveList(true)}</section>
    ${log.length ? `<details class="panel"><summary><h3>اللي حصل</h3></summary><ul class="story">${log.map(l => `<li>${l.txt}</li>`).join("")}</ul></details>` : ""}${rules()}</div></div>`;
}
function hostLobby() {
  const ps = players(), s = S(), n = ps.length, sp = ["seer", "doctor", "hunter"].filter(r => s[r]).length;
  const problem = n < MIN_PLAYERS ? `محتاجين ${MIN_PLAYERS} لاعبين على الأقل (غيرك)` : s.wolves * 2 >= n ? "الديابة كتير أوي على العدد ده" : s.wolves + sp > n ? "الأدوار أكتر من اللاعبين" : "";
  const tog = (k, label) => `<button class="tog" data-a="tog" data-id="${k}" aria-pressed="${!!s[k]}">${label}</button>`;
  const link = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
  return `<div class="stage two">${shell(`${logo("إنت الراوي · مستنيين الحارة")}
    <label>كود الأوضة، ابعته للاعيبة</label><div class="code" dir="ltr">${code}</div><p class="hint" dir="ltr" style="overflow-wrap:anywhere">${esc(link)}</p>
    <label>اللي دخلوا (${n} من ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.online === false ? "off" : ""}">${esc(p.name)}<button class="x" data-a="kick" data-id="${p.id}" aria-label="شيل ${esc(p.name)}">×</button></span>`).join("") || '<span class="sub">لسه محدش دخل</span>'}</div>
    <div class="row"><div><label for="wv">عدد الديابة</label><select id="wv" data-a="set">${[1, 2, 3, 4, 5].map(v => `<option ${v === s.wolves ? "selected" : ""}>${v}</option>`).join("")}</select></div>
    <div><label for="tk">بعد ما حد يموت</label><select id="tk" data-a="set"><option value="1" ${s.reveal ? "selected" : ""}>دوره يتكشف</option><option value="0" ${s.reveal ? "" : "selected"}>دوره يفضل سر</option></select></div></div>
    <p class="hint">المقترح لـ${n || "؟"} لاعبين: ${suggestWolves(n)} ${suggestWolves(n) === 1 ? "ديب" : "ديابة"}</p>
    <label>أدوار خاصة</label><div class="togs">${tog("seer", "🔮 العرّاف")}${tog("doctor", "🩺 الدكتور")}${tog("hunter", "🏹 الصياد")}</div>
    <p class="hint">الباقي (${Math.max(0, n - s.wolves - sp)}) من أهل الحارة</p>
    <button class="btn green" data-a="start" style="width:100%;margin-top:14px" ${problem ? "disabled" : ""}>وزّع الأدوار وابدأ</button>${problem ? `<p class="hint">${problem}</p>` : ""}`)}
    <div style="display:grid;gap:20px">${rules()}<section class="panel"><h3>إزاي تكون راوي حلو</h3><ul class="tips">
    <li>هتمشي على سكريبت خطوة بخطوة. كل خطوة فيها الكلام اللي تقوله بصوت عالي.</li>
    <li>بالليل الكل يغمّض. اللي بيصحى يشاور بإيده، وإنت تسجّل على موبايلك.</li>
    <li>حتى لو دور مات، نادي عليه برضه واستنى شوية، عشان محدش يعرف.</li>
    <li>خلّي موبايلك بعيد عن عيونهم، إنت شايف كل الأدوار.</li></ul></section></div></div>`;
}

// ---------- players ----------
const V = {
  join: () => `<div class="stage" style="max-width:520px;margin:0 auto">${shell(`${moon}${logo("مين فينا الديب؟")}
    <form id="jf"><label for="nm">اسمك</label><input id="nm" value="${esc(store.get(KEY("name")) || "")}" maxlength="16" autocomplete="nickname" required>
    <label for="cd">كود الأوضة</label><input id="cd" value="${esc(QS.get("room") || "")}" placeholder="مثلاً KFRT7" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;direction:ltr;text-align:center">
    <div class="row" style="margin-top:14px"><button class="btn" type="submit" data-a="join">ادخل كلاعب</button></div>
    <p class="hint">أو</p><button class="btn ghost" type="button" data-a="create" style="width:100%">🎙️ أنا الراوي، اعمل أوضة جديدة</button>
    <p class="hint">الراوي بيدير اللعبة ومبيلعبش</p>${err ? `<div class="err">${esc(err)}</div>` : ""}</form>`)}</div>`,
  lobby: () => `<div class="stage two">${shell(`${moon}${logo("مستنيين الراوي")}<label>اللي في الحارة (${players().length})</label>
    <div class="players">${players().map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}</span>`).join("")}</div>
    <p class="hint">الراوي: <b>${esc(pub.hostName || "؟")}</b>. أول ما يوزّع الأدوار، دورك هيظهر هنا.</p>`)}${rules()}</div>`,
  night: () => `<div class="stage">${shell(`${moon}${logo(nightName(pub.night))}<div class="wait"><div class="big">غمّض عينك 😴</div><p>ومتبصّش في الموبايل. الراوي هيصحّيك لو ليك دور.</p></div>${roleCard()}`, "night")}</div>`,
  day: () => {
    const meP = pub.players?.[me], dead = meP?.alive === false, al = alive(), st = pub.step;
    let body = "";
    if (st === "news" || st === "talk") body = pub.news?.dead ? `<div class="news">💀 الديابة أكلوا <b>${esc(nameOf(pub.news.dead))}</b>${pub.players?.[pub.news.dead]?.role ? ` · كان ${roleTag(pub.players[pub.news.dead].role)}` : ""}</div>` : `<div class="news good">🛡️ ليلة هادية، محدش مات</div>`;
    if (st === "hunter") body = `<div class="news">🏹 <b>${esc(nameOf(pub.hunter))}</b> كان الصياد، وهيشاور على حد ياخده معاه</div>`;
    const shot = (st === "news" || st === "talk") ? pub.news?.shot : st === "verdict" ? pub.verdict?.shot : null;
    if (shot) body += `<div class="news">🏹 والصياد خد معاه <b>${esc(nameOf(shot))}</b>${pub.players?.[shot]?.role ? ` · كان ${roleTag(pub.players[shot].role)}` : ""}</div>`;
    if (st === "verdict") { const o = pub.verdict?.out; body = o ? `<div class="news">⚖️ الحارة طلّعت <b>${esc(nameOf(o))}</b>${pub.players?.[o]?.role ? ` · كان ${roleTag(pub.players[o].role)}` : ""}</div>` : `<div class="news good">⚖️ محدش طلع النهارده</div>`; }
    if (st === "talk") {
      const votes = pub.votes || {}, alId = al.map(p => p.id), tally = {};
      alId.forEach(v => { const t = votes[v]; if (t && alId.includes(t)) tally[t] = (tally[t] || 0) + 1; });
      body += `<div class="timer" data-timer>${mmss(left())}</div>` + (dead ? `<p class="who">إنت ميت، متصوّتش 💀</p>`
        : `<p class="who">صوّت: مين تطلّعه من الحارة؟</p><div class="chips">${al.filter(p => p.id !== me).map(p => `<button class="chip ${votes[me] === p.id ? "on" : ""}" data-a="vote" data-id="${p.id}">${esc(p.name)}${tally[p.id] ? ` <small>(${tally[p.id]})</small>` : ""}</button>`).join("")}</div>`);
    }
    return `<div class="stage two">${shell(`${logo(`${dayName(pub.night)} ☀️`)}${dead ? `<p class="deadnote">إنت ميت 💀 اتفرّج بس، ممنوع تتكلم أو تلمّح</p>` : ""}${body}${roleCard()}`, "day")}
      <section class="panel"><h3>الحارة</h3>${aliveList(false)}</section></div>`;
  },
};
function overView(host) {
  const win = pub.winner, roles = pub.roles || {}, story = Object.values(pub.story || {}).sort((a, b) => a.t - b.t);
  return `<div class="stage two">${shell(`${moon}${logo("خلصت اللعبة")}<div class="wait"><div class="crown">${win === "wolves" ? "🐺" : "🏡"}</div>
    <div class="big">${win === "wolves" ? "الديابة كسبوا!" : "الحارة كسبت!"}</div><p>${win === "wolves" ? "أكلوا الحارة واحد ورا التاني" : "طلّعوا كل الديابة"}</p>
    ${host ? `<button class="btn" data-a="again" style="width:100%">نلعب تاني بنفس الناس</button>` : `<p class="hint">الراوي يقدر يبدأ لعبة جديدة</p>`}</div>`)}
    <div style="display:grid;gap:20px"><section class="panel"><h3>الأدوار الحقيقية</h3><ul class="town">${players().map(p => `<li class="${p.alive === false ? "dead" : ""}"><span>${p.alive === false ? "💀 " : ""}${esc(p.name)}</span>${roles[p.id] ? roleTag(roles[p.id]) : ""}</li>`).join("")}</ul></section>
    ${story.length ? `<section class="panel"><h3>الحكاية</h3><ul class="story">${story.map(l => `<li>${l.txt}</li>`).join("")}</ul></section>` : ""}</div></div>`;
}

function render() {
  const view = !code || !pub ? "join" : isHost() ? "host" : !pub.players?.[me] ? "join" : pub.status;
  top.innerHTML = view === "join" ? "" : `<span>أوضة <b dir="ltr">${code}</b> · ${isHost() ? "🎙️ الراوي" : esc(nameOf(me))}</span><button data-a="leave">اخرج</button>`;
  document.body.dataset.phase = pub?.status || "";
  const html = view === "host" ? hostView() : view === "over" ? overView(false) : (V[view] || V.join)();
  if (app.dataset.html === html) return;
  app.dataset.html = html; app.innerHTML = html;
}
setInterval(() => { if (pub?.step === "talk") document.querySelectorAll("[data-timer]").forEach(t => { t.textContent = mmss(left()); t.classList.toggle("low", left() <= 15); }); }, 500);

// ---------- actions ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");
const logCh = (ch, txt) => { const k = db.key(); ch[`master/log/${k}`] = { t: Date.now(), txt }; };
const killCh = (ch, ids) => ids.forEach(id => { ch[`pub/players/${id}/alive`] = false; if (S().reveal) ch[`pub/players/${id}/role`] = roleOf(id); });
function winnerAfter(deadIds) {
  const al = alive().filter(p => !deadIds.includes(p.id)), w = al.filter(p => roleOf(p.id) === "wolf").length;
  return w === 0 ? "village" : w >= al.length - w ? "wolves" : null;
}
function endCh(ch, win) {
  ch["pub/status"] = "over"; ch["pub/winner"] = win; ch["pub/roles"] = mst.roles; ch["pub/step"] = null;
  const story = { ...(mst.log || {}) };
  Object.entries(ch).forEach(([k, v]) => { if (k.startsWith("master/log/")) story[k.slice(11)] = v; });
  ch["pub/story"] = story;
}
const up = ch => db.update(`wolves/${code}`, ch);

async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`wolves/${c}/pub`);
  if (!room) { err = "مفيش أوضة بالكود ده. اتأكد منه."; render(); return; }
  if (room.host === me) { listen(c); return; }
  const mine = room.players?.[me];
  if (!mine && room.status !== "lobby") { err = "اللعبة بدأت خلاص. استنى الدور الجاي."; render(); return; }
  if (!mine && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = `الأوضة مليانة، الحد ${MAX_PLAYERS} لاعب.`; render(); return; }
  await db.update(`wolves/${c}/pub/players/${me}`, mine ? { name, online: true } : { name, alive: true, online: true, joinedAt: NOW });
  db.onLeave(`wolves/${c}/pub/players/${me}/online`, false);
  listen(c);
}
function listen(c) {
  unsub.forEach(u => u && u()); unsub = [];
  code = c; err = ""; store.set(KEY("room"), c);
  history.replaceState(null, "", location.pathname + (LOCAL ? "?local=1" : ""));
  unsub.push(db.watch(`wolves/${c}/pub`, v => {
    const prev = pub; pub = v;
    if (!v) { leave("الأوضة اتقفلت."); return; }
    if (v.host !== me && prev && prev.players?.[me] && !v.players?.[me]) { leave("الراوي شالك من الأوضة."); return; }
    if (v.host !== me && v.players?.[me]?.online === false) db.update(`wolves/${c}/pub/players/${me}`, { online: true });
    if (prev && prev.status !== v.status && v.status === "day") buzz();
    render();
  }));
  unsub.push(db.watch(`wolves/${c}/secret/${me}`, v => { sec = v; render(); }));
  // master/ is readable only by the narrator (see database.rules.json); others just get nothing
  unsub.push(db.watch(`wolves/${c}/master`, v => { mst = v; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub && !isHost() && pub.status === "lobby" && pub.players?.[me]) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; sec = null; mst = null; err = msg; store.set(KEY("room"), null); render();
}

const A = {
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    store.set(KEY("name"), name);
    let c = newCode();
    while (await db.get(`wolves/${c}/pub/host`)) c = newCode();
    await db.update(`wolves/${c}`, { "pub/host": me, "pub/hostName": name, "pub/createdAt": NOW, "pub/status": "lobby",
      "pub/settings": { wolves: 1, seer: true, doctor: true, hunter: false, reveal: true } });
    listen(c);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "اكتب اسمك الأول"; render(); return; }
    if (!c) { err = "اكتب كود الأوضة، أو اعمل أوضة جديدة كراوي"; render(); return; }
    await enter(c, name);
  },
  set() { db.update(R("pub/settings"), { wolves: +document.getElementById("wv").value, reveal: document.getElementById("tk").value === "1" }); },
  tog(k) { db.update(R("pub/settings"), { [k]: !S()[k] }); },
  kick(id) { db.update(R("pub/players"), { [id]: null }); },
  start() {
    const ps = shuffle(players().map(p => p.id)), s = S(), roles = {};
    const deck = [...Array(s.wolves).fill("wolf"), ...["seer", "doctor", "hunter"].filter(r => s[r])];
    ps.forEach((id, i) => roles[id] = deck[i] || "villager");
    const wolves = Object.fromEntries(ps.filter(id => roles[id] === "wolf").map(id => [id, nameOf(id)]));
    const ch = { "pub/status": "night", "pub/night": 1, "pub/step": "sleep", "pub/votes": null, "pub/news": null, "pub/verdict": null, "pub/hunter": null,
      "pub/winner": null, "pub/roles": null, "pub/story": null, "pub/talkEnds": null, master: { roles, act: {}, lastProtect: null } };
    ps.forEach(id => { ch[`pub/players/${id}/alive`] = true; ch[`pub/players/${id}/role`] = null; ch[`secret/${id}`] = { role: roles[id], ...(roles[id] === "wolf" ? { mates: wolves } : {}) }; });
    up(ch);
  },
  pick(id) {
    const f = { wolves: "victim", doctor: "protect", seer: "check", hunter: "shot" }[pub.step];
    if (!f) return;
    const ch = { [`master/act/${f}`]: id };
    if (f === "check") { const seer = alive().find(p => roleOf(p.id) === "seer"); if (seer) ch[`secret/${seer.id}/checks/${id}`] = roleOf(id) === "wolf"; }
    up(ch);
  },
  next() {
    const steps = nightSteps(), i = steps.indexOf(pub.step), act = mst?.act || {}, ch = { "pub/step": steps[i + 1] };
    if (pub.step === "wolves") logCh(ch, `${nightName(pub.night)}: الديابة اختاروا ${esc(nameOf(act.victim))}`);
    if (pub.step === "doctor" && act.protect) logCh(ch, `الدكتور حمى ${esc(nameOf(act.protect))}`);
    if (pub.step === "seer" && act.check) logCh(ch, `العرّاف كشف ${esc(nameOf(act.check))} (${roleOf(act.check) === "wolf" ? "ديب" : "مش ديب"})`);
    up(ch);
  },
  dawn() {
    const act = mst?.act || {}, dead = act.victim && act.victim !== act.protect ? act.victim : null;
    const ch = { "pub/status": "day", "pub/step": "news", "pub/news": { dead }, "pub/votes": null, "pub/verdict": null, "master/act": null, "master/lastProtect": act.protect || null };
    if (dead) { killCh(ch, [dead]); logCh(ch, `💀 ${esc(nameOf(dead))} (${ROLES[roleOf(dead)].name}) مات بالليل`); }
    else logCh(ch, "🛡️ الدكتور أنقذ الضحية، محدش مات");
    if (dead && roleOf(dead) === "hunter") { ch["pub/step"] = "hunter"; ch["pub/hunter"] = dead; ch["master/after"] = "news"; }
    else { const w = winnerAfter(dead ? [dead] : []); if (w) endCh(ch, w); }
    up(ch);
  },
  talk(sec) { up({ "pub/step": "talk", "pub/votes": null, "pub/talkEnds": db.now() + +sec * 1000 }); },
  vote(id) {
    if (pub.step !== "talk" || pub.players?.[me]?.alive === false) return;
    db.update(R("pub/votes"), { [me]: pub.votes?.[me] === id ? null : id });
  },
  out(id) {
    const ch = { "pub/step": "verdict", "pub/verdict": { out: id || null }, "pub/talkEnds": null };
    if (id) { killCh(ch, [id]); logCh(ch, `⚖️ الحارة طلّعت ${esc(nameOf(id))} (${ROLES[roleOf(id)].name})`); } else logCh(ch, "⚖️ الحارة مااتفقتش على حد");
    if (id && roleOf(id) === "hunter") { ch["pub/step"] = "hunter"; ch["pub/hunter"] = id; ch["master/after"] = "verdict"; }
    else { const w = winnerAfter(id ? [id] : []); if (w) endCh(ch, w); }
    up(ch);
  },
  shoot() {
    const t = mst?.act?.shot; if (!t) return;
    const ch = { "pub/step": mst.after || "news", "pub/hunter": null, "master/act/shot": null };
    killCh(ch, [t]); logCh(ch, `🏹 الصياد خد معاه ${esc(nameOf(t))} (${ROLES[roleOf(t)].name})`);
    if (mst.after === "news") ch["pub/news"] = { dead: pub.hunter, shot: t };
    if (mst.after === "verdict") ch["pub/verdict"] = { out: pub.verdict?.out || pub.hunter, shot: t };
    const w = winnerAfter([t]); if (w) endCh(ch, w);
    up(ch);
  },
  night() { up({ "pub/status": "night", "pub/night": pub.night + 1, "pub/step": "sleep", "pub/news": null, "pub/verdict": null, "pub/votes": null, "master/act": null }); },
  kill(id) { if (!confirm(`متأكد إنك عايز تموّت ${nameOf(id)}؟`)) return; const ch = {}; killCh(ch, [id]); logCh(ch, `✋ الراوي موّت ${esc(nameOf(id))}`); const w = winnerAfter([id]); if (w) endCh(ch, w); up(ch); },
  revive(id) { up({ [`pub/players/${id}/alive`]: true, [`pub/players/${id}/role`]: null }); },
  again() {
    const ch = { "pub/status": "lobby", "pub/step": null, "pub/night": null, "pub/winner": null, "pub/roles": null, "pub/story": null, "pub/news": null, "pub/verdict": null, "pub/votes": null, master: null };
    Object.keys(mst?.roles || {}).forEach(id => { ch[`secret/${id}`] = null; });
    players().forEach(p => { ch[`pub/players/${p.id}/alive`] = true; ch[`pub/players/${p.id}/role`] = null; });
    up(ch);
  },
  peek() { peek = !peek; clearTimeout(peekT); if (peek) peekT = setTimeout(() => { peek = false; render(); }, 6000); render(); },
  leave() { if (isHost() && pub.status !== "lobby" && pub.status !== "over" && !confirm("لو خرجت اللعبة هتقف. متأكد؟")) return; leave(); },
};
function buzz() { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(200); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.tagName === "SELECT" || b.disabled || (b.type === "submit" && b.form)) return;
  e.preventDefault();
  A[b.dataset.a]?.(b.dataset.id);
});
document.addEventListener("change", e => { if (e.target.dataset.a === "set") A.set(); });
document.addEventListener("submit", e => { e.preventDefault(); A.join(); });

(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = shell(`${logo("مش قادرين نوصل للسيرفر")}<p class="hint">اتأكد من النت وجرّب تاني.</p>`); return; }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) {
    const room = await db.get(`wolves/${saved}/pub`);
    if (room?.host === me) listen(saved);
    else if (room?.players?.[me]) { await db.update(`wolves/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`wolves/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  }
  render();
})();
