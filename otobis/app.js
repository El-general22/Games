// أتوبيس كومبليت (Stop! / Petit Bac): a letter, categories, everyone writes, first to finish stops the bus.
// Each player on their own phone. The host picks the language (Arabic, French, English) for the whole room.
import qrcode from "../bedoun-kalam/qrcode.js";
import { connect, NOW, INC } from "../bedoun-kalam/db.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const KEY = k => (LOCAL ? "otl-" : "ot-") + k;
const MAX_PLAYERS = 20, MIN_PLAYERS = 2, MIN_CATS = 3;
const PTS = { alone: 20, unique: 10, shared: 5 };

// ---------- content ----------
const CATS = {
  boy: { ar: "اسم ولد", fr: "Prénom de garçon", en: "Boy's name" },
  girl: { ar: "اسم بنت", fr: "Prénom de fille", en: "Girl's name" },
  animal: { ar: "حيوان", fr: "Animal", en: "Animal" },
  plant: { ar: "نبات أو فاكهة", fr: "Fruit ou légume", en: "Fruit or vegetable" },
  object: { ar: "جماد", fr: "Objet", en: "Object" },
  country: { ar: "بلد", fr: "Pays", en: "Country" },
  city: { ar: "مدينة", fr: "Ville", en: "City" },
  food: { ar: "أكلة", fr: "Plat", en: "Food or dish" },
  job: { ar: "مهنة", fr: "Métier", en: "Job" },
  brand: { ar: "ماركة", fr: "Marque", en: "Brand" },
  movie: { ar: "فيلم أو مسلسل", fr: "Film ou série", en: "Movie or show" },
  celeb: { ar: "شخص مشهور", fr: "Célébrité", en: "Famous person" },
  color: { ar: "لون", fr: "Couleur", en: "Colour" },
  sport: { ar: "رياضة", fr: "Sport", en: "Sport" },
  body: { ar: "عضو في الجسم", fr: "Partie du corps", en: "Body part" },
};
const DEFAULT_CATS = ["boy", "girl", "animal", "plant", "object", "country", "food", "job"];
const LETTERS = {
  ar: [..."ابتجحخدرزسشصطعفقكلمنهوي"],
  fr: [..."ABCDEFGHIJLMNOPRSTV"],
  en: [..."ABCDEFGHIJKLMNOPRSTW"],
};

const T = {
  ar: {
    dir: "rtl", sub: "حرف، خانات، والأسرع يوقّف الأتوبيس", name: "اسمك", create: "اعمل أوضة جديدة", or: "أو ادخل أوضة موجودة", code: "كود الأوضة", join: "ادخل",
    needName: "اكتب اسمك الأول", noRoom: "مفيش أوضة بالكود ده، اتأكد منه", full: n => `الأوضة مليانة (${n} لاعب بالكتير)`,
    room: "الأوضة", leave: "خروج", waiting: "مستنيين اللاعبين", share: "كود الأوضة، ابعته لصحابك", players: (n, m) => `اللاعبين (${n} من ${m})`,
    lang: "لغة اللعب", time: "الوقت", secs: s => `${s} ثانية`, cats: n => `الخانات (${n})`, minCats: n => `اختار ${n} خانات على الأقل`, needPlayers: n => `محتاجين ${n} لاعبين على الأقل`,
    start: "يلا نبدأ", hostStarts: h => `${h} هيبدأ اللعب`, resetScores: "صفّر النقط",
    round: n => `الجولة ${n}`, letter: "الحرف", stop: "🚌 أتوبيس كومبليت!", stopHint: "املا كل الخانات عشان توقّف الأتوبيس", progress: "مين خلّص كام",
    spectate: "هتلعب من الجولة الجاية", spectateHint: "استنى شوية، هتدخل مع الحرف الجاي",
    stoppedBy: n => `${n} وقّف الأتوبيس! 🚌`, timeUp: "الوقت خلص! ⏰", checking: "المراجعة", hostChecks: h => `${h} بيراجع الإجابات. لو عندك اعتراض، قول بصوت عالي!`,
    hostTip: "دوس على ✓ أو ✗ عشان تقبل أو ترفض إجابة. الإجابات اللي مش بنفس الحرف مترفوضة لوحدها.", wrongLetter: "مش بالحرف", empty: "فاضية",
    confirm: "تمام، احسب النقط", results: "نتيجة الجولة", next: "الحرف الجاي", toLobby: "رجوع للأوضة (تغيير الإعدادات)", hostNext: h => `${h} هيبدأ الحرف الجاي`,
    scores: "النقط", you: "(إنت)", offline: "· مش موجود",
    rulesT: "إزاي نلعب",
    rules: [`كل جولة بيطلع حرف عشوائي، وكل واحد يملا الخانات بكلمات بتبدأ بالحرف ده على موبايله.`, `أول ما حد يملا كل الخانات يقدر يدوس <b>أتوبيس كومبليت</b> فيقف اللعب عند الكل. ولو الوقت خلص، بيقف لوحده.`, `بعدها بنراجع مع بعض: صاحب الأوضة يقبل أو يرفض أي إجابة.`, `النقط: <b>${PTS.alone}</b> لو إنت الوحيد اللي كتب حاجة صح في الخانة، <b>${PTS.unique}</b> لو إجابتك مختلفة عن الكل، <b>${PTS.shared}</b> لو حد تاني كتب نفس الكلمة.`],
    netErr: "حصلت مشكلة، اتأكد من النت وجرّب تاني", rulesErr: "قاعدة البيانات رفضت الطلب. صاحب الموقع لازم ينشر قواعد Firebase الجديدة (database.rules.json).", noNet: "مش قادرين نتصل", kicked: "اتشلت من الأوضة", closed: "الأوضة اتقفلت",
    remove: n => `شيل ${n}`,
    scan: "امسح الكود عشان تدخل", shareBtn: "ابعت اللينك", copied: "اتنسخ اللينك!",
  },
  fr: {
    dir: "ltr", sub: "Une lettre, des catégories, le plus rapide arrête tout", name: "Ton prénom", create: "Créer une partie", or: "ou rejoindre une partie", code: "Code de la partie", join: "Rejoindre",
    needName: "Écris d'abord ton prénom", noRoom: "Aucune partie avec ce code, vérifie-le", full: n => `La partie est pleine (${n} joueurs max)`,
    room: "Partie", leave: "Quitter", waiting: "En attente des joueurs", share: "Code de la partie, à partager", players: (n, m) => `Joueurs (${n} sur ${m})`,
    lang: "Langue du jeu", time: "Temps", secs: s => `${s} secondes`, cats: n => `Catégories (${n})`, minCats: n => `Choisis au moins ${n} catégories`, needPlayers: n => `Il faut au moins ${n} joueurs`,
    start: "C'est parti", hostStarts: h => `${h} va lancer la partie`, resetScores: "Remettre les scores à zéro",
    round: n => `Manche ${n}`, letter: "Lettre", stop: "🚌 STOP !", stopHint: "Remplis toutes les cases pour crier STOP", progress: "Où en sont les autres",
    spectate: "Tu joues à la prochaine manche", spectateHint: "Patiente, tu entres avec la prochaine lettre",
    stoppedBy: n => `${n} a crié STOP ! 🚌`, timeUp: "Temps écoulé ! ⏰", checking: "Vérification", hostChecks: h => `${h} vérifie les réponses. Une contestation ? Dites-le à voix haute !`,
    hostTip: "Touche ✓ ou ✗ pour accepter ou refuser une réponse. Les réponses qui ne commencent pas par la lettre sont refusées d'office.", wrongLetter: "mauvaise lettre", empty: "vide",
    confirm: "Valider et compter les points", results: "Résultats de la manche", next: "Lettre suivante", toLobby: "Retour au salon (réglages)", hostNext: h => `${h} lance la lettre suivante`,
    scores: "Scores", you: "(toi)", offline: "· hors ligne",
    rulesT: "Comment jouer",
    rules: [`À chaque manche, une lettre est tirée au hasard. Chacun remplit les catégories sur son téléphone avec des mots qui commencent par cette lettre.`, `Dès qu'un joueur a tout rempli, il peut appuyer sur <b>STOP</b> : tout le monde s'arrête. Sinon, le temps s'arrête tout seul.`, `On vérifie ensemble : l'hôte accepte ou refuse chaque réponse.`, `Points : <b>${PTS.alone}</b> si tu es le seul à avoir une réponse valable dans la catégorie, <b>${PTS.unique}</b> si ta réponse est unique, <b>${PTS.shared}</b> si quelqu'un a écrit la même.`],
    netErr: "Ça n'a pas marché. Vérifie ta connexion et réessaie.", rulesErr: "La base de données a refusé. Le propriétaire du site doit publier les nouvelles règles Firebase (database.rules.json).", noNet: "Connexion impossible", kicked: "Tu as été retiré de la partie", closed: "La partie a été fermée",
    remove: n => `Retirer ${n}`,
    scan: "Scannez pour rejoindre", shareBtn: "Partager le lien", copied: "Lien copié !",
  },
  en: {
    dir: "ltr", sub: "One letter, some categories, the fastest stops the bus", name: "Your name", create: "Create a room", or: "or join a room", code: "Room code", join: "Join",
    needName: "Type your name first", noRoom: "No room with that code. Check it.", full: n => `This room is full (${n} players max)`,
    room: "Room", leave: "Leave", waiting: "Waiting for players", share: "Room code, share it", players: (n, m) => `Players (${n} of ${m})`,
    lang: "Game language", time: "Time", secs: s => `${s} seconds`, cats: n => `Categories (${n})`, minCats: n => `Pick at least ${n} categories`, needPlayers: n => `Need at least ${n} players`,
    start: "Let's go", hostStarts: h => `${h} will start the game`, resetScores: "Reset scores",
    round: n => `Round ${n}`, letter: "Letter", stop: "🚌 STOP THE BUS!", stopHint: "Fill every box to stop the bus", progress: "How the others are doing",
    spectate: "You'll play next round", spectateHint: "Hang on, you're in from the next letter",
    stoppedBy: n => `${n} stopped the bus! 🚌`, timeUp: "Time's up! ⏰", checking: "Checking", hostChecks: h => `${h} is checking the answers. Disagree? Say it out loud!`,
    hostTip: "Tap ✓ or ✗ to accept or reject an answer. Answers that don't start with the letter are rejected automatically.", wrongLetter: "wrong letter", empty: "empty",
    confirm: "Done, count the points", results: "Round results", next: "Next letter", toLobby: "Back to the room (settings)", hostNext: h => `${h} will start the next letter`,
    scores: "Scores", you: "(you)", offline: "· offline",
    rulesT: "How to play",
    rules: [`Each round a random letter comes up. Everyone fills the categories on their phone with words starting with that letter.`, `As soon as someone has filled every box, they can tap <b>Stop the bus</b> and everyone stops. Otherwise the timer stops the round.`, `Then you check together: the host accepts or rejects any answer.`, `Points: <b>${PTS.alone}</b> if you're the only one with a good answer in that category, <b>${PTS.unique}</b> for an answer nobody else wrote, <b>${PTS.shared}</b> if someone wrote the same.`],
    netErr: "That didn't work. Check your connection and try again.", rulesErr: "The database refused this. The site owner needs to publish the updated Firebase rules (database.rules.json).", noNet: "Can't connect", kicked: "You were removed from the room", closed: "The room was closed",
    remove: n => `Remove ${n}`,
    scan: "Scan to join", shareBtn: "Share the link", copied: "Link copied!",
  },
};

// ---------- state ----------
let db, me;
let code = null, pub = null, all = null, err = "", unsub = [], ansOff = null, draft = {}, saveT = null, tickT = null, stopping = false;
const app = document.getElementById("app"), top = document.getElementById("top");
const S = () => pub?.settings || {};
const LANG = () => (code && pub ? S().lang : store.get(KEY("lang"))) || "ar";
const t = (k, ...a) => { const v = T[LANG()][k] ?? T.en[k]; return typeof v === "function" ? v(...a) : v; };
const catName = k => CATS[k]?.[LANG()] || k;
const R = p => `otobis/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const inRound = () => players().filter(p => p.inRound === pub.round);
const nameOf = id => pub?.players?.[id]?.name || "?";
const roundCats = () => toArr(pub?.roundCats);
const settingCats = () => toArr(S().cats).filter(k => CATS[k]);
const DRAFT = () => KEY(`draft-${code}-${pub?.round}`);

// ---------- matching ----------
const AR = /[؀-ۿ]/;
function norm(s) {
  s = String(s || "").trim().toLowerCase();
  if (AR.test(s)) return s.replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^ء-يa-z0-9]/g, "");
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}
// Words often start with an article: "الهند", "le chat", "the Nile". Either form may carry the letter.
function bare(s) {
  const raw = String(s || "").trim().toLowerCase();
  if (AR.test(raw)) { const n = norm(raw); return n.startsWith("ال") && n.length > 3 ? n.slice(2) : n; }
  return norm(raw.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/^(l'|l’|le |la |les |the |an? |une? )/, ""));
}
const letterOk = (s, L) => { const l = norm(L); return norm(s).startsWith(l) || bare(s).startsWith(l); };
const jKey = (id, c) => `${id}~${c}`;

// Points for the round, from everyone's answers and the host's calls.
function score() {
  const L = pub.letter, judge = pub.judge || {}, ids = inRound().map(p => p.id), out = {};
  ids.forEach(id => out[id] = { total: 0 });
  for (const c of roundCats()) {
    const rows = ids.map(id => {
      const a = all?.[id]?.round === pub.round ? String(all[id].a?.[c] || "").trim() : "";
      const auto = !a ? "empty" : letterOk(a, L) ? "ok" : "letter";
      const call = judge[jKey(id, c)];
      return { id, a, auto, ok: !!a && (call ? call === "ok" : auto === "ok") };
    });
    const good = rows.filter(r => r.ok), count = {};
    good.forEach(r => { const k = bare(r.a); count[k] = (count[k] || 0) + 1; });
    rows.forEach(r => { r.pts = !r.ok ? 0 : good.length === 1 ? PTS.alone : count[bare(r.a)] > 1 ? PTS.shared : PTS.unique; out[r.id][c] = r; out[r.id].total += r.pts; });
  }
  return out;
}

// ---------- views ----------
const logo = sub => `<div class="logo">🚌 ${LANG() === "ar" ? "أتوبيس كومبليت" : LANG() === "fr" ? "Petit Bac" : "Stop the Bus"}<small>${sub}</small></div>`;
const langBtns = cur => `<div class="langs">${[["ar", "عربي"], ["fr", "Français"], ["en", "English"]].map(([k, l]) => `<button data-a="lang" data-id="${k}" aria-pressed="${cur === k}">${l}</button>`).join("")}</div>`;
function board(title, plus) {
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0) || (a.joinedAt || 0) - (b.joinedAt || 0));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ps.map((p, k) => `<li><span class="rk">${k + 1}</span>
    <span class="nm">${esc(p.name)} ${p.id === me ? t("you") : ""}${p.id === pub.host ? " 👑" : ""}${p.online === false ? ` <small class="hint">${t("offline")}</small>` : ""}</span>
    <span class="plus">${plus && plus[p.id] != null ? `+${plus[p.id]}` : ""}</span><span class="pt">${p.score || 0}</span></li>`).join("")}</ol></section>`;
}
const rules = () => `<section class="panel rules"><details><summary>${t("rulesT")}</summary><ol>${t("rules").map(r => `<li>${r}</li>`).join("")}</ol></details></section>`;

const V = {
  join: () => `<div class="card">${logo(t("sub"))}${langBtns(LANG())}
    <form id="jf"><label for="nm">${t("name")}</label><input id="nm" maxlength="16" autocomplete="off" value="${esc(store.get(KEY("name")) || "")}">
    <button class="btn bus wide" data-a="create" type="button">${t("create")}</button>
    <p class="hint">${t("or")}</p><label for="cd">${t("code")}</label><input id="cd" maxlength="6" autocomplete="off" style="text-transform:uppercase;direction:ltr" value="${esc(QS.get("room") || "")}">
    <button class="btn wide" type="submit">${t("join")}</button></form>${err ? `<p class="err">${esc(err)}</p>` : ""}</div>`,

  lobby: () => {
    const ps = players(), n = ps.length, s = S(), cats = settingCats();
    const problem = n < MIN_PLAYERS ? t("needPlayers", MIN_PLAYERS) : cats.length < MIN_CATS ? t("minCats", MIN_CATS) : "";
    const link = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
    const host = isHost() ? `<label>${t("lang")}</label>${langBtns(s.lang)}
      <label for="tm">${t("time")}</label><select id="tm" data-a="set">${[60, 90, 120, 180].map(v => `<option value="${v}" ${v === s.secs ? "selected" : ""}>${t("secs", v)}</option>`).join("")}</select>
      <label>${t("cats", cats.length)}</label><div class="cats">${Object.keys(CATS).map(k => `<button class="tog" data-a="cat" data-id="${k}" aria-pressed="${cats.includes(k)}">${esc(catName(k))}</button>`).join("")}</div>
      <button class="btn bus huge" data-a="start" ${problem ? "disabled" : ""}>${t("start")}</button>${problem ? `<p class="hint">${problem}</p>` : ""}
      ${ps.some(p => p.score) ? `<button class="btn ghost wide" data-a="resetScores">${t("resetScores")}</button>` : ""}`
      : `<p class="hint">${t("hostStarts", esc(nameOf(pub.host)))} · ${t("secs", s.secs)} · ${cats.map(catName).map(esc).join(LANG() === "ar" ? "، " : ", ")}</p>`;
    return `<div class="stage two"><div class="card">${logo(t("waiting"))}
      <label>${t("share")}</label><div class="code">${code}</div>${shareBlock(link)}
      <label>${t("players", n, MAX_PLAYERS)}</label><div class="players">${ps.map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${isHost() && p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="${esc(t("remove", p.name))}">×</button>` : ""}</span>`).join("")}</div>
      ${host}</div><div style="display:grid;gap:18px">${rules()}${ps.some(p => p.score) ? board(t("scores")) : ""}</div></div>`;
  },

  play: () => {
    const cats = roundCats(), full = cats.every(c => (draft[c] || "").trim());
    return `<div class="stage two"><div class="card">${logo(t("round", pub.round))}
      <div class="letter">${esc(pub.letter)}</div><div class="clock" id="clock"></div>
      <form id="af" class="fields" autocomplete="off">${cats.map((c, i) => `<div><label for="f${i}">${esc(catName(c))}</label><input id="f${i}" data-cat="${c}" maxlength="40" value="${esc(draft[c] || "")}" enterkeyhint="next"></div>`).join("")}</form>
      <button class="btn red huge" id="stopb" data-a="stop" ${full ? "" : "disabled"}>${t("stop")}</button><p class="hint" id="stoph" ${full ? "hidden" : ""}>${t("stopHint")}</p></div>
      <section class="panel" id="side">${side()}</section></div>`;
  },

  spectate: () => `<div class="stage two"><div class="card">${logo(t("round", pub.round))}<div class="letter">${esc(pub.letter || "?")}</div>
    <p class="big">${t("spectate")}</p><p class="hint">${t("spectateHint")}</p></div>${board(t("scores"))}</div>`,

  check: () => {
    const sc = score(), ids = inRound().map(p => p.id), h = isHost();
    const head = pub.stoppedBy ? t("stoppedBy", esc(nameOf(pub.stoppedBy))) : t("timeUp");
    const cats = roundCats().map(c => `<h3>${esc(catName(c))}</h3><ul class="ans">${ids.map(id => {
      const r = sc[id][c];
      const flag = !r.a ? t("empty") : r.auto === "letter" && !r.ok ? t("wrongLetter") : "";
      return `<li class="${!r.a ? "empty" : r.ok ? "" : "no"}"><span class="who">${esc(nameOf(id))}</span><span class="w">${r.a ? esc(r.a) : "—"}${flag ? `<span class="flag">${flag}</span>` : ""}</span>
        <span>${h && r.a ? `<button data-a="judge" data-id="${id}~${c}" aria-label="${r.ok ? "✗" : "✓"}">${r.ok ? "✓" : "✗"}</button>` : ""}<b class="pt">${r.pts}</b></span></li>`;
    }).join("")}</ul>`).join("");
    return `<div class="stage two"><div class="card check">${logo(`${t("round", pub.round)} · ${t("checking")}`)}
      <div class="letter" style="width:84px;height:84px;font-size:52px">${esc(pub.letter)}</div><p class="big">${head}</p>
      <p class="hint">${h ? t("hostTip") : t("hostChecks", esc(nameOf(pub.host)))}</p>${cats}
      ${h ? `<button class="btn green huge" data-a="confirm">${t("confirm")}</button>` : ""}</div>
      ${board(t("scores"), Object.fromEntries(ids.map(id => [id, sc[id].total])))}</div>`;
  },

  results: () => {
    const plus = pub.roundPts || {}, best = Object.entries(plus).sort((a, b) => b[1] - a[1])[0];
    return `<div class="stage two"><div class="card">${logo(`${t("round", pub.round)} · ${t("results")}`)}
      <div class="crown">🏆</div>${best ? `<p class="big">${esc(nameOf(best[0]))} +${best[1]}</p>` : ""}
      ${isHost() ? `<button class="btn bus huge" data-a="start">${t("next")}</button><button class="btn ghost wide" data-a="lobby">${t("toLobby")}</button>` : `<p class="hint">${t("hostNext", esc(nameOf(pub.host)))}</p>`}</div>
      ${board(t("scores"), plus)}</div>`;
  },
};

function side() {
  const cats = roundCats().length;
  return `<h3>${t("progress")}</h3><ul class="prog">${inRound().map(p => {
    const f = p.id === me ? roundCats().filter(c => (draft[c] || "").trim()).length : Math.min(p.filled?.r === pub.round ? p.filled.n : 0, cats);
    return `<li><span>${esc(p.name)}${p.id === me ? " " + t("you") : ""}</span><span>${f}/${cats}</span></li><div class="bar"><i style="width:${f / cats * 100}%"></i></div>`;
  }).join("")}</ul>`;
}

function render() {
  const inRoom = code && pub && pub.players?.[me];
  let view = !inRoom ? "join" : pub.status;
  if (inRoom && (view === "play" || view === "check") && pub.players[me].inRound !== pub.round) view = "spectate";
  const L = LANG();
  document.documentElement.lang = L; document.documentElement.dir = T[L].dir;
  top.innerHTML = view === "join" ? "" : `<span>${t("room")} <b>${code}</b> · ${esc(nameOf(me))}</span><button data-a="leave">${t("leave")}</button>`;
  // While typing, never rebuild the form: only refresh the side panel and the clock.
  const k = `${view}-${pub?.round}-${L}`;
  if (view === "play" && app.dataset.k === k) { const sd = document.getElementById("side"); if (sd) sd.innerHTML = side(); tick(); return; }
  app.dataset.k = k;
  const typed = { nm: document.getElementById("nm")?.value, cd: document.getElementById("cd")?.value };
  app.innerHTML = (V[view] || V.join)();
  for (const [id, v] of Object.entries(typed)) { const el = document.getElementById(id); if (el && v != null) el.value = v; }
  tick();
}

function tick() {
  const el = document.getElementById("clock");
  if (!el || pub?.status !== "play") return;
  const left = Math.max(0, Math.ceil((pub.endsAt - db.now()) / 1000));
  el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  el.classList.toggle("low", left <= 10);
  // The host stops the round when time runs out; anyone does it a few seconds later if the host is gone.
  const late = db.now() - pub.endsAt;
  if (late >= 0 && (isHost() || late > 4000) && !stopping) { stopping = true; run(() => A.timeUp()).finally(() => setTimeout(() => stopping = false, 1500)); }
}

// ---------- data ----------
const up = ch => {
  if (LOCAL) { const ks = Object.keys(ch); ks.forEach(k => ks.forEach(o => { if (o !== k && o.startsWith(k + "/")) throw new Error(`overlapping paths: ${k} / ${o}`); })); }
  return db.update(`otobis/${code}`, ch);
};
function saveNow() {
  clearTimeout(saveT); saveT = null;
  if (!code || !pub?.round) return;
  store.set(DRAFT(), JSON.stringify(draft));
  const n = roundCats().filter(c => (draft[c] || "").trim()).length;
  return Promise.all([db.update(R(`ans/${me}`), { round: pub.round, a: draft }), db.update(R(`pub/players/${me}`), { filled: { r: pub.round, n } })]).catch(console.error);
}

async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`otobis/${c}/pub`);
  if (!room) { err = t("noRoom"); render(); return; }
  const mine = room.players?.[me];
  if (!mine && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = t("full", MAX_PLAYERS); render(); return; }
  await db.update(`otobis/${c}/pub/players/${me}`, mine ? { name, online: true } : { name, score: 0, online: true, joinedAt: NOW });
  db.onLeave(`otobis/${c}/pub/players/${me}/online`, false);
  listen(c);
}
function watchAnswers(on) {
  if (on && !ansOff) ansOff = db.watch(R("ans"), v => { all = v; render(); });
  if (!on && ansOff) { ansOff(); ansOff = null; all = null; }
}
function listen(c) {
  unsub.forEach(u => u && u()); unsub = [];
  code = c; err = ""; store.set(KEY("room"), c);
  history.replaceState(null, "", location.pathname + (LOCAL ? "?local=1" : ""));
  unsub.push(db.watch(`otobis/${c}/pub`, v => {
    const prev = pub; pub = v;
    if (!v) { leave(t("closed")); return; }
    if (prev?.players?.[me] && !v.players?.[me]) { leave(t("kicked")); return; }
    if (v.players?.[me]?.online === false) db.update(R(`pub/players/${me}`), { online: true });
    if (v.status === "play" && (prev?.status !== "play" || prev?.round !== v.round)) {
      try { draft = JSON.parse(store.get(DRAFT()) || "{}"); } catch { draft = {}; }
      buzz();
    }
    // The round just stopped: send what I had typed straight away.
    if (prev?.status === "play" && v.status !== "play" && prev.round === v.round && v.players?.[me]?.inRound === v.round) saveNow();
    // Answers become readable for everyone only once the round has stopped (see database.rules.json).
    watchAnswers(v.status === "check" || v.status === "results");
    render();
  }));
  unsub.push(() => watchAnswers(false));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me] && !isHost()) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; all = null; err = msg; store.set(KEY("room"), null); render();
}
const newCode = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

// QR code + share button for the room link, so people join by scanning a phone.
function qrSvg(url) { try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag(5, 0); } catch { return ""; } }
const shareBlock = url => `<div class="qrbox"><div class="qr">${qrSvg(url)}</div><small>${t("scan")}</small>
  <button class="btn ghost" type="button" data-a="share" data-id="${esc(url)}">📲 ${t("shareBtn")}</button></div><p class="hint" style="overflow-wrap:anywhere;direction:ltr">${esc(url)}</p>`;
async function shareLink(url) {
  try { if (navigator.share) { await navigator.share({ url }); return; } } catch (e) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); toast(t("copied")); } catch { prompt("", url); }
}

const A = {
  share(url) { return shareLink(url); },
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = t("needName"); render(); return; }
    let c = newCode();
    while (await db.get(`otobis/${c}/pub/host`)) c = newCode();
    await db.update(`otobis/${c}`, { "pub/host": me, "pub/createdAt": NOW, "pub/status": "lobby", "pub/round": 0, "pub/settings": { lang: LANG(), secs: 90, cats: DEFAULT_CATS } });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = t("needName"); render(); return; }
    if (!c) { err = t("noRoom"); render(); return; }
    await enter(c, name);
  },
  lang(l) {
    if (!code) { store.set(KEY("lang"), l); render(); return; }
    if (isHost() && pub.status === "lobby") return db.update(R("pub/settings"), { lang: l });
  },
  set() { return db.update(R("pub/settings"), { secs: +document.getElementById("tm").value }); },
  cat(k) {
    const cats = settingCats(), next = cats.includes(k) ? cats.filter(x => x !== k) : [...cats, k];
    return db.update(R("pub/settings"), { cats: Object.keys(CATS).filter(x => next.includes(x)) });
  },
  kick(id) { if (isHost() && pub.status === "lobby") return db.update(R("pub/players"), { [id]: null }); },
  resetScores() { if (confirm(t("resetScores") + " ?")) { const ch = {}; players().forEach(p => ch[`pub/players/${p.id}/score`] = 0); return up(ch); } },
  start() {
    if (!isHost()) return;
    const L = S().lang || "ar", used = pub.usedL?.[L] || {};
    let pool = LETTERS[L].filter(x => !used[x]), reset = false;
    if (!pool.length) { pool = LETTERS[L]; reset = true; }
    const letter = shuffle(pool)[0], round = (pub.round || 0) + 1;
    const ch = { "pub/status": "play", "pub/round": round, "pub/letter": letter, "pub/endsAt": db.now() + (S().secs || 90) * 1000 + 1500,
      "pub/roundCats": settingCats(), "pub/stoppedBy": null, "pub/judge": null, "pub/roundPts": null };
    if (reset) ch[`pub/usedL/${L}`] = { [letter]: true }; else ch[`pub/usedL/${L}/${letter}`] = true;
    players().forEach(p => ch[`pub/players/${p.id}/inRound`] = round);
    return up(ch);
  },
  async stop() {
    if (pub.status !== "play" || !roundCats().every(c => (draft[c] || "").trim())) return;
    await saveNow();
    const now = await db.get(R("pub/status"));
    if (now !== "play") return;
    return up({ "pub/status": "check", "pub/stoppedBy": me });
  },
  async timeUp() {
    if (pub.status !== "play") return;
    if (await db.get(R("pub/status")) !== "play") return;
    return up({ "pub/status": "check", "pub/stoppedBy": null });
  },
  judge(k) {
    if (!isHost() || pub.status !== "check") return;
    const [id, c] = k.split("~"), r = score()[id]?.[c];
    if (r) return db.update(R("pub/judge"), { [k]: r.ok ? "no" : "ok" });
  },
  confirm() {
    if (!isHost() || pub.status !== "check") return;
    const sc = score(), ch = { "pub/status": "results", "pub/roundPts": {} };
    Object.entries(sc).forEach(([id, s]) => { ch["pub/roundPts"][id] = s.total; if (s.total) ch[`pub/players/${id}/score`] = INC(s.total); });
    return up(ch);
  },
  lobby() { if (isHost()) return up({ "pub/status": "lobby" }); },
  leave() { leave(); },
};

function buzz() { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(200); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.tagName === "SELECT" || b.disabled) return;
  e.preventDefault();
  run(() => A[b.dataset.a]?.(b.dataset.id));
});
document.addEventListener("change", e => { if (e.target.dataset.a === "set") run(() => A.set()); });
document.addEventListener("submit", e => { e.preventDefault(); if (e.target.id === "jf") run(() => A.join()); });
document.addEventListener("input", e => {
  const c = e.target.dataset?.cat;
  if (!c || pub?.status !== "play") return;
  draft[c] = e.target.value;
  const full = roundCats().every(k => (draft[k] || "").trim());
  const sb = document.getElementById("stopb"), sh = document.getElementById("stoph");
  if (sb) sb.disabled = !full; if (sh) sh.hidden = full;
  const sd = document.getElementById("side"); if (sd) sd.innerHTML = side();
  store.set(DRAFT(), JSON.stringify(draft));
  clearTimeout(saveT); saveT = setTimeout(saveNow, 600);
});
// Enter moves to the next box instead of submitting.
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || !e.target.dataset?.cat) return;
  e.preventDefault();
  const ins = [...document.querySelectorAll("[data-cat]")], i = ins.indexOf(e.target);
  (ins[i + 1] || e.target).focus(); if (!ins[i + 1]) e.target.blur();
});

let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true; document.body.classList.add("busy");
  try { await fn(); }
  catch (e) { console.error(e); toast(/permission|denied/i.test(String(e?.code || e?.message)) ? t("rulesErr") : t("netErr")); }
  finally { busy = false; document.body.classList.remove("busy"); }
}
function toast(msg) {
  let el = document.getElementById("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "alert"); document.body.appendChild(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; }, 9000);
}

(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = `<div class="card">${logo(t("noNet"))}<p class="hint">${t("netErr")}</p></div>`; return; }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) try {
    const room = await db.get(`otobis/${saved}/pub`);
    if (room?.players?.[me]) { await db.update(`otobis/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`otobis/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  } catch (e) { console.error(e); store.set(KEY("room"), null); }
  render();
  tickT = setInterval(tick, 500);
})();
