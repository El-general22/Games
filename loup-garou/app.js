import qrcode from "../bedoun-kalam/qrcode.js";
import { connect, NOW } from "../bedoun-kalam/db.js";

// ---------- rôles ----------
const ROLES = {
  wolf: { name: "Loup-Garou", the: "un Loup-Garou", icon: "🐺", desc: "La nuit, tu te réveilles avec les autres loups et vous désignez en silence une victime. Le jour, tu fais semblant d'être un innocent villageois." },
  seer: { name: "Voyante", the: "la Voyante", icon: "🔮", desc: "Chaque nuit, tu désignes un joueur et le meneur te fait signe s'il est loup-garou ou non. Tes découvertes sont aussi notées sur ta carte." },
  doctor: { name: "Protecteur", the: "le Protecteur", icon: "🛡️", desc: "Chaque nuit, tu protèges un joueur contre les loups. Tu peux te protéger toi-même, mais jamais la même personne deux nuits de suite." },
  witch: { name: "Apothicaire", the: "l'Apothicaire", icon: "🧪", desc: "Tu as deux fioles, chacune utilisable une seule fois dans la partie. Chaque nuit, le meneur te montre la victime des loups : tu peux la sauver avec ta potion de soin, et/ou empoisonner un joueur de ton choix." },
  curious: { name: "Curieux", the: "le Curieux", icon: "👀", desc: "Pendant le tour des loups, tu peux entrouvrir les yeux pour les espionner. Mais attention : si les loups te repèrent, ils peuvent te choisir comme victime." },
  thief: { name: "Filou", the: "le Filou", icon: "🃏", desc: "La première nuit, tu découvres les deux cartes restées hors du jeu et tu peux échanger ta carte contre l'une d'elles. Si les deux sont des loups, tu dois en prendre une. Si tu gardes ta carte, tu joues comme un villageois." },
  smith: { name: "Forgeron", the: "le Forgeron", icon: "🔨", desc: "Une seule fois dans la partie, pendant le débat, tu peux te dévoiler pour arrêter le vote : personne n'est éliminé ce jour-là. Un bouton apparaît sur ta carte au moment du vote." },
  hunter: { name: "Chasseur", the: "le Chasseur", icon: "🏹", desc: "Si tu meurs, la nuit ou au vote, tu emportes immédiatement quelqu'un avec toi d'un dernier tir." },
  villager: { name: "Villageois", the: "un Villageois", icon: "🧑‍🌾", desc: "Tu n'as aucun pouvoir, sauf ta tête et ta voix. Observe, débats et élimine les loups au vote." },
};
const SPECIALS = ["seer", "doctor", "witch", "curious", "thief", "smith", "hunter"];
const roleTag = r => `<span class="role r-${r}">${ROLES[r].icon} ${ROLES[r].name}</span>`;
const cap = s => s[0].toUpperCase() + s.slice(1);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const KEY = k => (LOCAL ? "lgl-" : "lg-") + k;
const MAX_PLAYERS = 20, MIN_PLAYERS = 5;
const nightName = n => n === 1 ? "Première nuit" : `Nuit ${n}`;
const dayName = n => n === 1 ? "Premier jour" : `Jour ${n}`;
const suggestWolves = n => n <= 6 ? 1 : n <= 11 ? 2 : n <= 16 ? 3 : 4;
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const names = ids => ids.map(id => `<b>${esc(nameOf(id))}</b>`).join(" et ");

// ---------- état ----------
let db, me;
let code = null, pub = null, sec = null, mst = null, err = "", unsub = [], peek = false, peekT = null;
const app = document.getElementById("app"), top = document.getElementById("top");

const S = () => pub?.settings || {};
const R = p => `wolves/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const alive = () => players().filter(p => p.alive !== false);
const nameOf = id => pub?.players?.[id]?.name || "?";
const roleOf = id => mst?.roles?.[id];
const left = () => pub?.talkEnds ? Math.max(0, Math.ceil((pub.talkEnds - db.now()) / 1000)) : 0;
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const has = r => r === "wolf" || r === "villager" || !!S()[r];
const smithToday = () => pub?.smithUsed && pub.smithUsed.day === pub.night ? pub.smithUsed.by : null;
const deadList = o => toArr(o?.dead);

// Le script du meneur. Ordre de la nuit : tout le monde dort, Filou (1re nuit), Protecteur, Voyante, loups, Apothicaire, aube.
const nightSteps = () => ["sleep", ...(S().thief && pub?.night === 1 ? ["thief"] : []), ...(S().doctor ? ["doctor"] : []), ...(S().seer ? ["seer"] : []), "wolves", ...(S().witch ? ["witch"] : []), "dawn"];
const daySteps = () => ["news", "talk", "verdict"];
const STEP_TITLE = { sleep: "Le village s'endort", thief: "Le Filou", doctor: "Le Protecteur", seer: "La Voyante", wolves: "Les loups", witch: "L'Apothicaire", dawn: "L'aube", news: "Les nouvelles", talk: "Débat et vote", verdict: "Le verdict", hunter: "Le tir du Chasseur" };

// ---------- morceaux ----------
const moon = '<div class="moon" aria-hidden="true"></div>';
const logo = sub => `<div class="logo"><bdi class="ar" dir="rtl" lang="ar">ذئاب القرية</bdi>${sub ? `<small>${sub}</small>` : ""}</div>`;
const shell = (inner, cls = "") => `<div class="card ${cls}"><div class="ticket">${inner}</div></div>`;
const say = t => `<blockquote class="say"><span class="q">À dire :</span>${t}</blockquote>`;
const pickList = (ids, chosen, act = "pick", dis = () => false) => `<div class="chips">${ids.map(id => `<button class="chip ${chosen === id ? "on" : ""}" data-a="${act}" data-id="${id}" ${dis(id) ? "disabled" : ""}>${esc(nameOf(id))}</button>`).join("")}</div>`;

function roleCard() {
  const r = sec?.role;
  if (!r) return "";
  const dead = pub.players?.[me]?.alive === false;
  const smithBtn = r === "smith" && !dead && pub.step === "talk" && !pub.smithUsed
    ? `<button class="btn" data-a="smith" style="width:100%;margin-top:10px">🔨 Me dévoiler et arrêter le vote</button>` : "";
  if (!peek) return `${smithBtn}<button class="peek" data-a="peek">🂠 Touche pour voir ton rôle<small>Vérifie que personne ne regarde ton écran</small></button>`;
  const mates = Object.entries(sec.mates || {}).filter(([id]) => id !== me).map(([, n]) => esc(n));
  const checks = Object.entries(sec.checks || {}).map(([id, w]) => `<li>${esc(nameOf(id))} : <b>${w ? "loup-garou 🐺" : "innocent"}</b></li>`).join("");
  const extras = toArr(sec.extras);
  return `${smithBtn}<div class="rolecard r-${r}" data-a="peek"><div class="ri">${ROLES[r].icon}</div><div class="rn">${ROLES[r].name}${dead ? " (mort)" : ""}</div>
    ${sec.was === "thief" ? `<p class="mates">Tu étais le Filou, tu as pris cette carte.</p>` : ""}<p>${ROLES[r].desc}</p>
    ${r === "wolf" ? `<p class="mates">${mates.length ? `Tes complices : <b>${mates.join(", ")}</b>` : "Tu es le seul loup. Sois prudent."}</p>` : ""}
    ${r === "seer" && checks ? `<ul class="checks">${checks}</ul>` : ""}
    ${r === "thief" && extras.length && pub.night === 1 ? `<p class="mates">Cartes hors du jeu : ${extras.map(roleTag).join(" ")}</p>` : ""}
    <small>Se cache tout seul dans quelques secondes, ou touche-le</small></div>`;
}
function aliveList(withRoles) {
  return `<ul class="town">${players().map(p => { const d = p.alive === false, r = withRoles ? roleOf(p.id) : p.role || null;
    return `<li class="${d ? "dead" : ""} ${p.online === false ? "off" : ""}"><span>${d ? "💀 " : ""}${esc(p.name)}${p.id === me ? " (toi)" : ""}</span>${r ? roleTag(r) : ""}${withRoles && pub.status !== "lobby" ? `<button class="mini" data-a="${d ? "revive" : "kill"}" data-id="${p.id}" title="${d ? "Ressusciter" : "Éliminer à la main"}">${d ? "↺" : "☠"}</button>` : ""}</li>`; }).join("")}</ul>`;
}
function rules() {
  return `<details class="panel rules"><summary><h3>Les règles</h3></summary><ol>
    <li>Un meneur anime la partie depuis son téléphone et ne joue pas. Il est le seul à connaître tous les rôles.</li>
    <li>Chaque joueur reçoit un rôle secret sur son téléphone. Rôles de cette partie : ${["wolf", "villager", ...SPECIALS].filter(has).map(r => roleTag(r)).join(" ")}</li>
    <li><b>La nuit :</b> tout le monde ferme les yeux. Le meneur réveille chaque rôle à tour de rôle, qui montre son choix du doigt.</li>
    <li><b>Au matin :</b> le meneur annonce qui est mort cette nuit (il peut y avoir plusieurs morts, ou aucune).</li>
    <li><b>Le jour :</b> le village débat et accuse, puis chacun vote depuis son téléphone. Le meneur élimine le joueur le plus désigné (ou personne s'il n'y a pas d'accord).</li>
    <li>Les morts ne parlent plus, ne votent plus et ne font aucun signe.${S().reveal ? " Leur rôle est révélé à leur mort." : " Leur rôle reste secret jusqu'à la fin."}</li>
    <li>Le village gagne s'il élimine tous les loups. Les loups gagnent s'ils sont aussi nombreux que les villageois restants.</li></ol>
    <h3 style="margin-top:12px">Les rôles</h3><ul class="roledefs">${["wolf", "villager", ...SPECIALS].filter(has).map(r => `<li>${roleTag(r)} ${ROLES[r].desc}</li>`).join("")}</ul></details>`;
}

// ---------- meneur ----------
function hostStep() {
  const st = pub.step, act = mst?.act || {}, n = pub.night;
  const al = alive(), alId = al.map(p => p.id);
  const holder = r => al.find(p => roleOf(p.id) === r);
  const next = (label, a = "next", ok = true) => `<button class="btn green" data-a="${a}" style="width:100%;margin-top:14px" ${ok ? "" : "disabled"}>${label}</button>`;
  const absent = r => `<p class="note2">Personne ne joue ${ROLES[r].the} en ce moment (mort ou carte hors du jeu). Appelle-le quand même et attends quelques secondes, pour que personne ne devine.</p>`;
  const revealed = id => S().reveal ? `, c'était ${ROLES[roleOf(id)].the}.` : ".";
  switch (st) {
    case "sleep": return say("La nuit tombe sur le village 🌙 Tout le monde ferme les yeux et baisse la tête. Personne ne regarde.") + next("Tout le monde dort, on continue");
    case "thief": {
      const f = players().find(p => mst?.thief === p.id), ex = toArr(mst?.extras), bothWolves = ex.length === 2 && ex.every(r => r === "wolf");
      if (!f || act.stolen != null) return say("Le Filou se réveille... regarde les deux cartes hors du jeu, et peut en prendre une.") + (f ? `<p class="who">${act.stolen === "keep" ? "Le Filou a gardé sa carte." : `Le Filou est maintenant ${roleTag(roleOf(f.id))}`}</p>` : "") + say("Le Filou se rendort.") + next("Suivant");
      return say("Le Filou se réveille... regarde les deux cartes hors du jeu, et peut en prendre une.")
        + `<p class="who">Filou : <b>${esc(f.name)}</b> · il voit aussi ces deux cartes sur son téléphone</p><div class="row">${ex.map((r, i) => `<button class="btn ghost" data-a="steal" data-id="${i}">Prendre ${roleTag(r)}</button>`).join("")}</div>
        <button class="btn ghost" data-a="steal" data-id="keep" style="width:100%;margin-top:8px" ${bothWolves ? "disabled" : ""}>Garder sa carte</button>${bothWolves ? `<p class="hint">Les deux cartes sont des loups : il doit en prendre une.</p>` : ""}`;
    }
    case "doctor": {
      const doc = holder("doctor");
      if (!doc) return say("Le Protecteur se réveille... et désigne qui il protège cette nuit.") + absent("doctor") + say("Le Protecteur se rendort.") + next("Suivant");
      return say("Le Protecteur se réveille... et désigne qui il veut protéger cette nuit.") + `<p class="who">Protecteur : <b>${esc(doc.name)}</b>${mst.lastProtect ? ` · ne peut pas protéger ${esc(nameOf(mst.lastProtect))} deux nuits de suite` : ""}</p>`
        + pickList(alId, act.protect, "pick", id => id === mst.lastProtect) + (act.protect ? say("Le Protecteur se rendort.") : "") + next("Suivant", "next", !!act.protect);
    }
    case "seer": {
      const s = holder("seer");
      if (!s) return say("La Voyante se réveille... et désigne le joueur dont elle veut connaître la vraie nature.") + absent("seer") + say("La Voyante se rendort.") + next("Suivant");
      return say("La Voyante se réveille... et désigne le joueur dont elle veut connaître la vraie nature.") + `<p class="who">Voyante : <b>${esc(s.name)}</b></p>`
        + pickList(alId.filter(id => id !== s.id), act.check)
        + (act.check ? `<div class="reveal ${roleOf(act.check) === "wolf" ? "bad" : "good"}">${esc(nameOf(act.check))} ${roleOf(act.check) === "wolf" ? "est loup-garou 🐺 · pouce levé 👍" : "est innocent · pouce baissé 👎"}</div>${say("La Voyante se rendort.")}` : "")
        + next("Suivant", "next", !!act.check);
    }
    case "wolves": {
      const aw = al.filter(p => roleOf(p.id) === "wolf"), cu = S().curious && holder("curious");
      return say(n === 1 ? "Les loups-garous se réveillent et se reconnaissent... Ils désignent en silence leur victime de cette nuit." : "Les loups-garous se réveillent... et désignent en silence leur victime de cette nuit.")
        + `<p class="who">Les loups : ${aw.map(p => `<b>${esc(p.name)}</b>`).join(", ")}</p>`
        + (cu ? `<p class="note2">👀 Le Curieux (<b>${esc(cu.name)}</b>) peut entrouvrir les yeux maintenant. Si les loups le repèrent, ils peuvent le choisir.</p>` : "")
        + `<p class="who">Quelle victime ?</p>` + pickList(alId.filter(id => roleOf(id) !== "wolf"), act.victim)
        + (act.victim ? say("Les loups-garous se rendorment.") : "") + next("Suivant", "next", !!act.victim);
    }
    case "witch": {
      const w = holder("witch"), pot = mst?.potions || {};
      const line = say("L'Apothicaire se réveille... Je lui montre la victime de cette nuit. Veut-elle utiliser une de ses fioles ?");
      if (!w) return line + absent("witch") + say("L'Apothicaire se rendort.") + next("Suivant");
      return line + `<p class="who">Apothicaire : <b>${esc(w.name)}</b> · montre-lui du doigt <b>${esc(nameOf(act.victim))}</b></p>
        <div class="potions"><div><p class="who">💚 Soin ${pot.heal ? "" : "(déjà utilisée)"}</p>${pot.heal ? `<button class="tog" data-a="heal" aria-pressed="${!!act.heal}">Sauver ${esc(nameOf(act.victim))}</button>` : ""}</div>
        <div><p class="who">☠️ Poison ${pot.poison ? "" : "(déjà utilisée)"}</p>${pot.poison ? pickList(alId.filter(id => id !== w.id), act.poison, "poison") : ""}</div></div>`
        + say("L'Apothicaire se rendort.") + next("Suivant");
    }
    case "dawn": {
      const dead = nightDeaths();
      return `<div class="sum"><p>Les loups ont choisi : <b>${esc(nameOf(act.victim))}</b></p>${S().doctor ? `<p>Protégé : <b>${act.protect ? esc(nameOf(act.protect)) : "personne"}</b></p>` : ""}
        ${act.heal ? `<p>💚 L'Apothicaire a sauvé la victime</p>` : ""}${act.poison ? `<p>☠️ L'Apothicaire a empoisonné <b>${esc(nameOf(act.poison))}</b></p>` : ""}
        <p class="res">${dead.length ? `💀 ${names(dead)} ${dead.length > 1 ? "vont mourir" : "va mourir"}` : "🛡️ Personne ne meurt cette nuit"}</p></div>`
        + say("Tout le monde se réveille ! ☀️ Le jour se lève sur le village.") + next("Annoncer le matin à tous", "dawn");
    }
    case "news": {
      const d = deadList(pub.news);
      return say(d.length ? d.map(id => `Cette nuit, <b>${esc(nameOf(id))}</b> est mort 💀${revealed(id)}`).join("<br>") : "Nuit calme ! Personne n'est mort 🛡️")
        + (pub.news?.shot ? say(`Avant de mourir, le Chasseur a emporté <b>${esc(nameOf(pub.news.shot))}</b>${revealed(pub.news.shot)}`) : "")
        + `<label>Durée du débat</label><div class="row">${[120, 180, 300].map(s => `<button class="btn ghost" data-a="talk" data-id="${s}">${s / 60} min</button>`).join("")}</div>`;
    }
    case "talk": {
      const sm = smithToday();
      if (sm) return say(`<b>${esc(nameOf(sm))}</b> se dévoile : c'est le Forgeron 🔨 Il arrête le vote. Personne ne sera éliminé aujourd'hui.`) + next("Passer au verdict", "out", true);
      const votes = pub.votes || {}, tally = {};
      alId.forEach(v => { const t = votes[v]; if (t && alId.includes(t)) tally[t] = (tally[t] || 0) + 1; });
      const voted = alId.filter(v => votes[v] && alId.includes(votes[v])).length;
      const rows = al.map(p => ({ ...p, c: tally[p.id] || 0 })).sort((a, b) => b.c - a.c);
      return say("Le village débat... Qui soupçonnez-vous ? Quand vous êtes prêts, chacun vote sur son téléphone.")
        + `<div class="timer" data-timer>${mmss(left())}</div><p class="who">${voted} vote${voted > 1 ? "s" : ""} sur ${al.length}</p>
        <ul class="tally">${rows.map(p => `<li><span>${esc(p.name)} <small>${roleTag(roleOf(p.id))}</small></span><b>${p.c}</b><button class="btn ${p.c && p.c === rows[0].c ? "" : "ghost"}" data-a="out" data-id="${p.id}">Éliminer</button></li>`).join("")}</ul>`
        + `<button class="btn ghost" data-a="out" data-id="" style="width:100%;margin-top:10px">Personne n'est éliminé aujourd'hui</button>`;
    }
    case "verdict": {
      const o = pub.verdict?.out;
      return say(o ? `Le village a décidé d'éliminer <b>${esc(nameOf(o))}</b>${revealed(o)}` : pub.verdict?.smith ? "Le Forgeron a arrêté le vote. Personne n'est éliminé aujourd'hui." : "Le village n'a pas réussi à se décider. Personne n'est éliminé aujourd'hui.")
        + (pub.verdict?.shot ? say(`Avant de mourir, le Chasseur a emporté <b>${esc(nameOf(pub.verdict.shot))}</b>${revealed(pub.verdict.shot)}`) : "") + next(`Place à la nuit ${n + 1} 🌙`, "night");
    }
    case "hunter": {
      const h = pub.hunter;
      return say(`<b>${esc(nameOf(h))}</b> était le Chasseur 🏹 Dans un dernier souffle, il désigne qui il emporte avec lui.`) + pickList(alId.filter(id => id !== h), act.shot)
        + next(act.shot ? `Tirer sur ${esc(nameOf(act.shot))}` : "Choisis la cible", "shoot", !!act.shot);
    }
  }
  return "";
}
function nightDeaths() {
  const act = mst?.act || {}, d = [];
  if (act.victim && act.victim !== act.protect && !act.heal) d.push(act.victim);
  if (act.poison && !d.includes(act.poison)) d.push(act.poison);
  return d;
}
function script() {
  const steps = pub.status === "night" ? nightSteps() : daySteps(), i = steps.indexOf(pub.step);
  return `<ol class="script">${steps.map((s, k) => `<li class="${k < i ? "done" : k === i ? "now" : ""}">${STEP_TITLE[s]}</li>`).join("")}${pub.step === "hunter" ? `<li class="now">${STEP_TITLE.hunter}</li>` : ""}</ol>`;
}
function hostView() {
  if (pub.status === "lobby") return hostLobby();
  if (pub.status === "over") return overView(true);
  const title = pub.status === "night" ? `${nightName(pub.night)} 🌙` : `${dayName(pub.night)} ☀️`;
  const log = Object.values(mst?.log || {}).sort((a, b) => a.t - b.t), pot = mst?.potions;
  return `<div class="stage two">${shell(`${logo(`Tu es le meneur · ${title}`)}${script()}${hostStep()}`, pub.status)}
    <div style="display:grid;gap:20px"><section class="panel"><h3>Tout le village</h3><p class="sub">Toi seul vois les rôles. ☠ et ↺ pour corriger une erreur.${pot ? ` · Fioles restantes : ${pot.heal ? "💚" : ""}${pot.poison ? "☠️" : ""}${!pot.heal && !pot.poison ? "aucune" : ""}` : ""}${S().smith ? ` · Forgeron : ${pub.smithUsed ? "pouvoir utilisé" : "pouvoir disponible"}` : ""}</p>${aliveList(true)}</section>
    ${log.length ? `<details class="panel"><summary><h3>Journal</h3></summary><ul class="story">${log.map(l => `<li>${l.txt}</li>`).join("")}</ul></details>` : ""}${rules()}</div></div>`;
}
function hostLobby() {
  const ps = players(), s = S(), n = ps.length, sp = SPECIALS.filter(r => s[r]).length;
  const problem = n < MIN_PLAYERS ? `Il faut au moins ${MIN_PLAYERS} joueurs (sans compter le meneur)` : s.wolves * 2 >= n ? "Trop de loups pour ce nombre de joueurs" : s.wolves + sp > n + (s.thief ? 2 : 0) ? "Plus de rôles que de cartes" : "";
  const tog = k => `<button class="tog" data-a="tog" data-id="${k}" aria-pressed="${!!s[k]}">${ROLES[k].icon} ${ROLES[k].name}</button>`;
  const link = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
  const cards = n + (s.thief ? 2 : 0);
  return `<div class="stage two">${shell(`${logo("Tu es le meneur · on attend le village")}
    <label>Code de la partie, à partager</label><div class="code">${code}</div>${shareBlock(link)}
    <label>Joueurs (${n} sur ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.online === false ? "off" : ""}">${esc(p.name)}<button class="x" data-a="kick" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">×</button></span>`).join("") || '<span class="sub">Personne pour l\'instant</span>'}</div>
    <div class="row"><div><label for="wv">Nombre de loups</label><select id="wv" data-a="set">${[1, 2, 3, 4, 5].map(v => `<option ${v === s.wolves ? "selected" : ""}>${v}</option>`).join("")}</select></div>
    <div><label for="tk">À la mort d'un joueur</label><select id="tk" data-a="set"><option value="1" ${s.reveal ? "selected" : ""}>Son rôle est révélé</option><option value="0" ${s.reveal ? "" : "selected"}>Son rôle reste secret</option></select></div></div>
    <p class="hint">Conseillé pour ${n || "?"} joueurs : ${plural(suggestWolves(n), "loup", "loups")}</p>
    <label>Rôles spéciaux</label><div class="togs">${SPECIALS.map(tog).join("")}</div>
    <p class="hint">${cards} cartes${s.thief ? " (2 de plus pour le Filou)" : ""} · ${Math.max(0, cards - s.wolves - sp)} villageois</p>
    <button class="btn green" data-a="start" style="width:100%;margin-top:14px" ${problem ? "disabled" : ""}>Distribuer les rôles et commencer</button>${problem ? `<p class="hint">${problem}</p>` : ""}`)}
    <div style="display:grid;gap:20px">${rules()}<section class="panel"><h3>Bien mener la partie</h3><ul class="tips">
    <li>Tu suis un script étape par étape. Chaque étape te donne la phrase à dire à voix haute.</li>
    <li>La nuit, tout le monde ferme les yeux. Celui qu'on réveille montre son choix du doigt, et tu le notes sur ton téléphone.</li>
    <li>Même si un rôle est mort ou hors du jeu, appelle-le quand même et attends un peu, pour que personne ne devine.</li>
    <li>Garde ton téléphone hors de vue : tu vois tous les rôles.</li></ul></section></div></div>`;
}

// ---------- joueurs ----------
const V = {
  join: () => `<div class="stage" style="max-width:520px;margin:0 auto">${shell(`${moon}${logo("Qui est le loup ?")}
    <form id="jf"><label for="nm">Ton prénom</label><input id="nm" value="${esc(store.get(KEY("name")) || "")}" maxlength="16" autocomplete="nickname" required>
    <label for="cd">Code de la partie</label><input id="cd" value="${esc(QS.get("room") || "")}" placeholder="ex. KFRT7" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;text-align:center">
    <div class="row" style="margin-top:14px"><button class="btn" type="submit" data-a="join">Rejoindre comme joueur</button></div>
    <p class="hint">ou</p><button class="btn ghost" type="button" data-a="create" style="width:100%">🎙️ Je suis le meneur, créer une partie</button>
    <p class="hint">Le meneur anime la partie et ne joue pas</p>${err ? `<div class="err">${esc(err)}</div>` : ""}</form>`)}</div>`,
  lobby: () => `<div class="stage two">${shell(`${moon}${logo("En attente du meneur")}<label>Au village (${players().length})</label>
    <div class="players">${players().map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}</span>`).join("")}</div>
    <p class="hint">Meneur : <b>${esc(pub.hostName || "?")}</b>. Dès qu'il distribue les rôles, le tien apparaîtra ici.</p>`)}${rules()}</div>`,
  night: () => `<div class="stage">${shell(`${moon}${logo(nightName(pub.night))}<div class="wait"><div class="big">Ferme les yeux 😴</div><p>Et ne regarde pas ton téléphone. Le meneur te réveillera si tu as un rôle.</p></div>${roleCard()}`, "night")}</div>`,
  day: () => {
    const meP = pub.players?.[me], dead = meP?.alive === false, al = alive(), st = pub.step;
    const was = id => pub.players?.[id]?.role && pub.players[id].alive === false ? ` · c'était ${roleTag(pub.players[id].role)}` : "";
    let body = "";
    if (st === "news" || st === "talk" || st === "hunter") { const d = deadList(pub.news); body = d.length ? d.map(id => `<div class="news">💀 <b>${esc(nameOf(id))}</b> est mort cette nuit${was(id)}</div>`).join("") : `<div class="news good">🛡️ Nuit calme, personne n'est mort</div>`; }
    if (st === "verdict" || (st === "hunter" && pub.verdict)) { const o = pub.verdict?.out; body = o ? `<div class="news">⚖️ Le village a éliminé <b>${esc(nameOf(o))}</b>${was(o)}</div>` : `<div class="news good">⚖️ Personne n'est éliminé aujourd'hui</div>`; }
    if (st === "hunter") body += `<div class="news">🏹 <b>${esc(nameOf(pub.hunter))}</b> était le Chasseur, et va emporter quelqu'un avec lui</div>`;
    const shot = (st === "news" || st === "talk") ? pub.news?.shot : st === "verdict" ? pub.verdict?.shot : null;
    if (shot) body += `<div class="news">🏹 Et le Chasseur a emporté <b>${esc(nameOf(shot))}</b>${was(shot)}</div>`;
    if (st === "talk") {
      const sm = smithToday();
      if (sm) body += `<div class="news good">🔨 <b>${esc(nameOf(sm))}</b> se dévoile : c'est le Forgeron ! Il arrête le vote, personne ne sera éliminé aujourd'hui.</div>`;
      else {
        const votes = pub.votes || {}, alId = al.map(p => p.id), tally = {};
        alId.forEach(v => { const t = votes[v]; if (t && alId.includes(t)) tally[t] = (tally[t] || 0) + 1; });
        body += `<div class="timer" data-timer>${mmss(left())}</div>` + (dead ? `<p class="who">Tu es mort, tu ne votes pas 💀</p>`
          : `<p class="who">Vote : qui veux-tu éliminer ?</p><div class="chips">${al.filter(p => p.id !== me).map(p => `<button class="chip ${votes[me] === p.id ? "on" : ""}" data-a="vote" data-id="${p.id}">${esc(p.name)}${tally[p.id] ? ` <small>(${tally[p.id]})</small>` : ""}</button>`).join("")}</div>`);
      }
    }
    return `<div class="stage two">${shell(`${logo(`${dayName(pub.night)} ☀️`)}${dead ? `<p class="deadnote">Tu es mort 💀 Tu regardes, sans parler ni faire de signe</p>` : ""}${body}${roleCard()}`, "day")}
      <section class="panel"><h3>Le village</h3>${aliveList(false)}</section></div>`;
  },
};
function overView(host) {
  const win = pub.winner, roles = pub.roles || {}, story = Object.values(pub.story || {}).sort((a, b) => a.t - b.t);
  return `<div class="stage two">${shell(`${moon}${logo("Partie terminée")}<div class="wait"><div class="crown">${win === "wolves" ? "🐺" : "🏡"}</div>
    <div class="big">${win === "wolves" ? "Les loups-garous gagnent !" : "Le village gagne !"}</div><p>${win === "wolves" ? "Ils ont dévoré le village, un par un" : "Tous les loups ont été démasqués"}</p>
    ${host ? `<button class="btn" data-a="again" style="width:100%">Rejouer avec les mêmes joueurs</button>` : `<p class="hint">Le meneur peut lancer une nouvelle partie</p>`}</div>`)}
    <div style="display:grid;gap:20px"><section class="panel"><h3>Les vrais rôles</h3><ul class="town">${players().map(p => `<li class="${p.alive === false ? "dead" : ""}"><span>${p.alive === false ? "💀 " : ""}${esc(p.name)}</span>${roles[p.id] ? roleTag(roles[p.id]) : ""}</li>`).join("")}</ul></section>
    ${story.length ? `<section class="panel"><h3>Le récit de la partie</h3><ul class="story">${story.map(l => `<li>${l.txt}</li>`).join("")}</ul></section>` : ""}</div></div>`;
}

function render() {
  const view = !code || !pub ? "join" : isHost() ? "host" : !pub.players?.[me] ? "join" : pub.status;
  top.innerHTML = view === "join" ? "" : `<span>Partie <b>${code}</b> · ${isHost() ? "🎙️ Meneur" : esc(nameOf(me))}</span><button data-a="leave">Quitter</button>`;
  document.body.dataset.phase = pub?.status || "";
  const html = view === "host" ? hostView() : view === "over" ? overView(false) : (V[view] || V.join)();
  if (app.dataset.html === html) return;
  app.dataset.html = html; app.innerHTML = html;
}
setInterval(() => { if (pub?.step === "talk") document.querySelectorAll("[data-timer]").forEach(t => { t.textContent = mmss(left()); t.classList.toggle("low", left() <= 15); }); }, 500);

// ---------- actions ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");
const logCh = (ch, txt) => { ch[`master/log/${db.key()}`] = { t: Date.now(), txt }; };
const killCh = (ch, ids) => ids.forEach(id => { ch[`pub/players/${id}/alive`] = false; if (S().reveal) ch[`pub/players/${id}/role`] = roleOf(id); });
function winnerAfter(deadIds) {
  const al = alive().filter(p => !deadIds.includes(p.id)), w = al.filter(p => roleOf(p.id) === "wolf").length;
  return w === 0 ? "village" : w >= al.length - w ? "wolves" : null;
}
function endCh(ch, win) {
  ch["pub/status"] = "over"; ch["pub/winner"] = win; ch["pub/roles"] = { ...mst.roles }; ch["pub/step"] = null;
  const story = { ...(mst.log || {}) };
  Object.entries(ch).forEach(([k, v]) => { if (k.startsWith("master/log/")) story[k.slice(11)] = v; });
  ch["pub/story"] = story;
}
// After deaths: the Chasseur shoots first if he is among them, otherwise check for a winner.
function afterDeaths(ch, dead, after) {
  const h = dead.find(id => roleOf(id) === "hunter");
  if (h) { ch["pub/step"] = "hunter"; ch["pub/hunter"] = h; ch["master/after"] = after; return; }
  const w = winnerAfter(dead); if (w) endCh(ch, w);
}
const up = ch => {
  // Firebase refuses one update that writes both a path and something inside it; catch that early when testing locally.
  if (LOCAL) { const ks = Object.keys(ch); ks.forEach(k => ks.forEach(o => { if (o !== k && o.startsWith(k + "/")) throw new Error(`overlapping paths: ${k} / ${o}`); })); }
  return db.update(`wolves/${code}`, ch);
};

async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`wolves/${c}/pub`);
  if (!room) { err = "Aucune partie avec ce code. Vérifie-le."; render(); return; }
  if (room.host === me) { listen(c); return; }
  const mine = room.players?.[me];
  if (!mine && room.status !== "lobby") { err = "La partie a déjà commencé. Attends la prochaine."; render(); return; }
  if (!mine && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = `La partie est complète (${MAX_PLAYERS} joueurs maximum).`; render(); return; }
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
    if (!v) { leave("La partie a été fermée."); return; }
    if (v.host !== me && prev && prev.players?.[me] && !v.players?.[me]) { leave("Le meneur t'a retiré de la partie."); return; }
    if (v.host !== me && v.players?.[me]?.online === false) db.update(`wolves/${c}/pub/players/${me}`, { online: true });
    if (prev && prev.status !== v.status && v.status === "day") buzz();
    render();
  }));
  unsub.push(db.watch(`wolves/${c}/secret/${me}`, v => { sec = v; render(); }));
  // master/ n'est lisible que par le meneur (voir database.rules.json) ; les autres ne reçoivent rien
  unsub.push(db.watch(`wolves/${c}/master`, v => { mst = v; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub && !isHost() && pub.status === "lobby" && pub.players?.[me]) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; sec = null; mst = null; err = msg; store.set(KEY("room"), null); render();
}

// QR code + share button for the room link, so people join by scanning a phone.
function qrSvg(url) { try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag(5, 0); } catch { return ""; } }
const shareBlock = url => `<div class="qrbox"><div class="qr">${qrSvg(url)}</div><small>Scannez pour rejoindre</small>
  <button class="btn ghost" type="button" data-a="share" data-id="${esc(url)}">📲 Partager le lien</button></div><p class="hint" style="overflow-wrap:anywhere;direction:ltr">${esc(url)}</p>`;
async function shareLink(url) {
  try { if (navigator.share) { await navigator.share({ url }); return; } } catch (e) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); toast("Lien copié !"); } catch { prompt("", url); }
}

const A = {
  share(url) { return shareLink(url); },
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "Écris d'abord ton prénom"; render(); return; }
    store.set(KEY("name"), name);
    let c = newCode();
    while (await db.get(`wolves/${c}/pub/host`)) c = newCode();
    await db.update(`wolves/${c}`, { "pub/host": me, "pub/hostName": name, "pub/createdAt": NOW, "pub/status": "lobby",
      "pub/settings": { wolves: 1, seer: true, doctor: false, witch: true, curious: true, thief: false, smith: false, hunter: true, reveal: true } });
    listen(c);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "Écris d'abord ton prénom"; render(); return; }
    if (!c) { err = "Écris le code de la partie, ou crée-en une comme meneur"; render(); return; }
    await enter(c, name);
  },
  set() { return db.update(R("pub/settings"), { wolves: +document.getElementById("wv").value, reveal: document.getElementById("tk").value === "1" }); },
  tog(k) { return db.update(R("pub/settings"), { [k]: !S()[k] }); },
  kick(id) { return db.update(R("pub/players"), { [id]: null }); },
  start() {
    const s = S(), ids = shuffle(players().map(p => p.id)), roles = {};
    // The deck has one card per player, plus two left out of the deal when the Filou plays.
    const others = SPECIALS.filter(r => s[r] && r !== "thief");
    const size = ids.length + (s.thief ? 2 : 0) - (s.thief ? 1 : 0);
    let deck = shuffle([...Array(s.wolves).fill("wolf"), ...others, ...Array(Math.max(0, size - s.wolves - others.length)).fill("villager")]);
    let thief = null, extras = [];
    if (s.thief) { thief = ids[0]; roles[thief] = "thief"; ids.slice(1).forEach((id, i) => roles[id] = deck[i]); extras = deck.slice(ids.length - 1, ids.length + 1); }
    else ids.forEach((id, i) => roles[id] = deck[i]);
    const ch = { "pub/status": "night", "pub/night": 1, "pub/step": "sleep", "pub/votes": null, "pub/news": null, "pub/verdict": null, "pub/hunter": null, "pub/smithUsed": null,
      "pub/winner": null, "pub/roles": null, "pub/story": null, "pub/talkEnds": null,
      master: { roles, act: {}, lastProtect: null, potions: { heal: true, poison: true }, thief, extras } };
    Object.assign(ch, wolfMates(roles, true));
    players().forEach(p => { ch[`pub/players/${p.id}/alive`] = true; ch[`pub/players/${p.id}/role`] = null; });
    if (thief) ch[`secret/${thief}`] = { role: "thief", extras };
    return up(ch);
  },
  steal(i) {
    const f = mst.thief, ex = toArr(mst.extras), ch = { "master/act/stolen": i };
    if (i === "keep") { logCh(ch, "🃏 Le Filou a gardé sa carte"); return up(ch); }
    const roles = { ...mst.roles, [f]: ex[+i] };
    ch[`master/roles/${f}`] = ex[+i];
    Object.assign(ch, wolfMates(roles, false));
    delete ch[`secret/${f}/mates`];
    ch[`secret/${f}`] = { role: ex[+i], was: "thief", ...(ex[+i] === "wolf" ? { mates: mateMap(roles) } : {}) };
    logCh(ch, `🃏 Le Filou (${esc(nameOf(f))}) a pris la carte ${ROLES[ex[+i]].name}`);
    return up(ch);
  },
  pick(id) {
    const f = { wolves: "victim", doctor: "protect", seer: "check", hunter: "shot" }[pub.step];
    if (!f) return;
    const ch = { [`master/act/${f}`]: id };
    if (f === "check") { const seer = alive().find(p => roleOf(p.id) === "seer"); if (seer) ch[`secret/${seer.id}/checks/${id}`] = roleOf(id) === "wolf"; }
    return up(ch);
  },
  heal() { return up({ "master/act/heal": !mst?.act?.heal }); },
  poison(id) { return up({ "master/act/poison": mst?.act?.poison === id ? null : id }); },
  next() {
    const steps = nightSteps(), i = steps.indexOf(pub.step), act = mst?.act || {}, ch = { "pub/step": steps[i + 1] };
    if (pub.step === "wolves") logCh(ch, `${nightName(pub.night)} : les loups ont choisi ${esc(nameOf(act.victim))}`);
    if (pub.step === "doctor" && act.protect) logCh(ch, `Le Protecteur a protégé ${esc(nameOf(act.protect))}`);
    if (pub.step === "seer" && act.check) logCh(ch, `La Voyante a sondé ${esc(nameOf(act.check))} (${roleOf(act.check) === "wolf" ? "loup-garou" : "innocent"})`);
    if (pub.step === "witch") {
      if (act.heal) { ch["master/potions/heal"] = false; logCh(ch, `💚 L'Apothicaire a sauvé ${esc(nameOf(act.victim))}`); }
      if (act.poison) { ch["master/potions/poison"] = false; logCh(ch, `☠️ L'Apothicaire a empoisonné ${esc(nameOf(act.poison))}`); }
    }
    return up(ch);
  },
  dawn() {
    const act = mst?.act || {}, dead = nightDeaths();
    const ch = { "pub/status": "day", "pub/step": "news", "pub/news": { dead }, "pub/votes": null, "pub/verdict": null, "master/act": null, "master/lastProtect": act.protect || null };
    killCh(ch, dead);
    dead.forEach(id => logCh(ch, `💀 ${esc(nameOf(id))} (${ROLES[roleOf(id)].name}) est mort cette nuit`));
    if (!dead.length) logCh(ch, "🛡️ Personne n'est mort cette nuit");
    afterDeaths(ch, dead, "news");
    return up(ch);
  },
  talk(sec) { return up({ "pub/step": "talk", "pub/votes": null, "pub/talkEnds": db.now() + +sec * 1000 }); },
  vote(id) {
    if (pub.step !== "talk" || pub.players?.[me]?.alive === false || smithToday()) return;
    return db.update(R("pub/votes"), { [me]: pub.votes?.[me] === id ? null : id });
  },
  smith() {
    if (sec?.role !== "smith" || pub.step !== "talk" || pub.smithUsed || pub.players?.[me]?.alive === false) return;
    return db.update(R("pub"), { smithUsed: { by: me, day: pub.night }, [`players/${me}/role`]: "smith" });
  },
  out(id) {
    const sm = smithToday();
    if (sm) id = "";
    const ch = { "pub/step": "verdict", "pub/verdict": { out: id || null, smith: !!sm }, "pub/talkEnds": null };
    if (id) { killCh(ch, [id]); logCh(ch, `⚖️ ${dayName(pub.night)} : le village a éliminé ${esc(nameOf(id))} (${ROLES[roleOf(id)].name})`); }
    else logCh(ch, sm ? `🔨 ${dayName(pub.night)} : le Forgeron (${esc(nameOf(sm))}) a arrêté le vote` : `⚖️ ${dayName(pub.night)} : personne n'a été éliminé`);
    if (id) afterDeaths(ch, [id], "verdict");
    return up(ch);
  },
  shoot() {
    const t = mst?.act?.shot; if (!t) return;
    const after = mst.after || "news", ch = { "pub/step": after, "pub/hunter": null, "master/act/shot": null };
    killCh(ch, [t]); logCh(ch, `🏹 Le Chasseur a emporté ${esc(nameOf(t))} (${ROLES[roleOf(t)].name})`);
    if (after === "news") ch["pub/news/shot"] = t; else ch["pub/verdict/shot"] = t;
    const w = winnerAfter([t]); if (w) endCh(ch, w);
    return up(ch);
  },
  night() { return up({ "pub/status": "night", "pub/night": pub.night + 1, "pub/step": "sleep", "pub/news": null, "pub/verdict": null, "pub/votes": null, "master/act": null }); },
  kill(id) { if (!confirm(`Éliminer ${nameOf(id)} à la main ?`)) return; const ch = {}; killCh(ch, [id]); logCh(ch, `✋ Le meneur a éliminé ${esc(nameOf(id))}`); const w = winnerAfter([id]); if (w) endCh(ch, w); return up(ch); },
  revive(id) { return up({ [`pub/players/${id}/alive`]: true, [`pub/players/${id}/role`]: null }); },
  again() {
    const ch = { "pub/status": "lobby", "pub/step": null, "pub/night": null, "pub/winner": null, "pub/roles": null, "pub/story": null, "pub/news": null, "pub/verdict": null, "pub/votes": null, "pub/smithUsed": null, master: null };
    Object.keys(mst?.roles || {}).forEach(id => { ch[`secret/${id}`] = null; });
    players().forEach(p => { ch[`pub/players/${p.id}/alive`] = true; ch[`pub/players/${p.id}/role`] = null; });
    return up(ch);
  },
  peek() { peek = !peek; clearTimeout(peekT); if (peek) peekT = setTimeout(() => { peek = false; render(); }, 6000); render(); },
  leave() { if (isHost() && pub.status !== "lobby" && pub.status !== "over" && !confirm("Si tu quittes, la partie s'arrête. Tu es sûr ?")) return; leave(); },
};
const mateMap = roles => Object.fromEntries(Object.keys(roles).filter(id => roles[id] === "wolf").map(id => [id, nameOf(id)]));
// Secret cards for everyone at the deal (all), or just the wolves' lists of accomplices after the Filou swaps.
function wolfMates(roles, all) {
  const ch = {}, mates = mateMap(roles);
  Object.keys(roles).forEach(id => {
    if (roles[id] === "thief") return;
    if (all) ch[`secret/${id}`] = { role: roles[id], ...(roles[id] === "wolf" ? { mates } : {}) };
    else if (roles[id] === "wolf") ch[`secret/${id}/mates`] = mates;
  });
  return ch;
}
function buzz() { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(200); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.tagName === "SELECT" || b.disabled || (b.type === "submit" && b.form)) return;
  e.preventDefault();
  run(() => A[b.dataset.a]?.(b.dataset.id));
});
document.addEventListener("change", e => { if (e.target.dataset.a === "set") run(() => A.set()); });
document.addEventListener("submit", e => { e.preventDefault(); run(() => A.join()); });

// Every action goes through here, so a refused or failed write shows a message instead of freezing.
let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true; document.body.classList.add("busy");
  try { await fn(); }
  catch (e) { console.error(e); toast(/permission|denied/i.test(String(e?.code || e?.message)) ? "La base de données a refusé l'action. Le propriétaire du site doit publier les règles Firebase à jour (database.rules.json)." : "Ça n'a pas marché. Vérifie ta connexion et réessaie."); }
  finally { busy = false; document.body.classList.remove("busy"); }
}
function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "alert"); document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 9000);
}

(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = shell(`${logo("Connexion impossible")}<p class="hint">Vérifie ta connexion internet et réessaie.</p>`); return; }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) try {
    const room = await db.get(`wolves/${saved}/pub`);
    if (room?.host === me) listen(saved);
    else if (room?.players?.[me]) { await db.update(`wolves/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`wolves/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  } catch (e) { console.error(e); store.set(KEY("room"), null); }
  render();
})();
