import { connect, NOW } from "../bedoun-kalam/db.js";

// ---------- rôles ----------
const ROLES = {
  wolf: { name: "Loup-Garou", the: "un Loup-Garou", icon: "🐺", side: "wolves", desc: "La nuit, tu te réveilles avec les autres loups et vous désignez en silence une victime. Le jour, tu fais semblant d'être un innocent villageois." },
  seer: { name: "Voyante", the: "la Voyante", icon: "🔮", side: "village", desc: "Chaque nuit, tu désignes un joueur et le meneur te fait signe s'il est loup-garou ou non. Tes découvertes sont aussi notées sur ta carte." },
  doctor: { name: "Protecteur", the: "le Protecteur", icon: "🛡️", side: "village", desc: "Chaque nuit, tu protèges un joueur contre les loups. Tu peux te protéger toi-même, mais jamais la même personne deux nuits de suite." },
  hunter: { name: "Chasseur", the: "le Chasseur", icon: "🏹", side: "village", desc: "Si tu meurs, la nuit ou au vote, tu emportes immédiatement quelqu'un avec toi d'un dernier tir." },
  villager: { name: "Villageois", the: "un Villageois", icon: "🧑‍🌾", side: "village", desc: "Tu n'as aucun pouvoir, sauf ta tête et ta voix. Observe, débats et élimine les loups au vote." },
};
const roleTag = r => `<span class="role r-${r}">${ROLES[r].icon} ${ROLES[r].name}</span>`;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const KEY = k => (LOCAL ? "lgl-" : "lg-") + k;
const MAX_PLAYERS = 20, MIN_PLAYERS = 5;
const nightName = n => n === 1 ? "Première nuit" : `Nuit ${n}`;
const dayName = n => n === 1 ? "Premier jour" : `Jour ${n}`;
const suggestWolves = n => n <= 6 ? 1 : n <= 11 ? 2 : n <= 16 ? 3 : 4;
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

// ---------- state ----------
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

// Le script du meneur. Ordre de la nuit : tout le monde dort, loups, protecteur, voyante, aube.
const nightSteps = () => ["sleep", "wolves", ...(S().doctor ? ["doctor"] : []), ...(S().seer ? ["seer"] : []), "dawn"];
const daySteps = () => ["news", "talk", "verdict"];
const STEP_TITLE = { sleep: "Le village s'endort", wolves: "Les loups", doctor: "Le Protecteur", seer: "La Voyante", dawn: "L'aube", news: "Les nouvelles", talk: "Débat et vote", verdict: "Le verdict", hunter: "Le tir du Chasseur" };

// ---------- pieces ----------
const moon = '<div class="moon" aria-hidden="true"></div>';
const logo = sub => `<div class="logo">Loup-Garou${sub ? `<small>${sub}</small>` : ""}</div>`;
const shell = (inner, cls = "") => `<div class="card ${cls}"><div class="ticket">${inner}</div></div>`;
const say = t => `<blockquote class="say"><span class="q">À dire :</span>${t}</blockquote>`;
const pickList = (ids, chosen, act = "pick", dis = () => false) => `<div class="chips">${ids.map(id => `<button class="chip ${chosen === id ? "on" : ""}" data-a="${act}" data-id="${id}" ${dis(id) ? "disabled" : ""}>${esc(nameOf(id))}</button>`).join("")}</div>`;

function roleCard() {
  const r = sec?.role;
  if (!r) return "";
  const dead = pub.players?.[me]?.alive === false;
  if (!peek) return `<button class="peek" data-a="peek">🂠 Touche pour voir ton rôle<small>Vérifie que personne ne regarde ton écran</small></button>`;
  const mates = Object.entries(sec.mates || {}).filter(([id]) => id !== me).map(([, n]) => esc(n));
  const checks = Object.entries(sec.checks || {}).map(([id, w]) => `<li>${esc(nameOf(id))}: <b>${w ? "loup-garou 🐺" : "innocent"}</b></li>`).join("");
  return `<div class="rolecard r-${r}" data-a="peek"><div class="ri">${ROLES[r].icon}</div><div class="rn">${ROLES[r].name}${dead ? " (mort)" : ""}</div><p>${ROLES[r].desc}</p>
    ${r === "wolf" ? `<p class="mates">${mates.length ? `Tes complices : <b>${mates.join(", ")}</b>` : "Tu es le seul loup. Sois prudent."}</p>` : ""}
    ${r === "seer" && checks ? `<ul class="checks">${checks}</ul>` : ""}<small>Se cache tout seul dans quelques secondes, ou touche-le</small></div>`;
}
function aliveList(withRoles) {
  return `<ul class="town">${players().map(p => { const d = p.alive === false, r = withRoles ? roleOf(p.id) : d ? p.role : null;
    return `<li class="${d ? "dead" : ""} ${p.online === false ? "off" : ""}"><span>${d ? "💀 " : ""}${esc(p.name)}${p.id === me ? " (toi)" : ""}</span>${r ? roleTag(r) : ""}${withRoles && pub.status !== "lobby" ? `<button class="mini" data-a="${d ? "revive" : "kill"}" data-id="${p.id}" title="${d ? "Ressusciter" : "Éliminer à la main"}">${d ? "↺" : "☠"}</button>` : ""}</li>`; }).join("")}</ul>`;
}
function rules() {
  return `<details class="panel rules"><summary><h3>Les règles</h3></summary><ol>
    <li>Un meneur anime la partie depuis son téléphone et ne joue pas. Il est le seul à connaître tous les rôles.</li>
    <li>Chaque joueur reçoit un rôle secret sur son téléphone : ${["wolf", "villager", "seer", "doctor", "hunter"].filter(has).map(r => roleTag(r)).join(" ")}</li>
    <li><b>La nuit :</b> tout le monde ferme les yeux. Le meneur réveille chaque rôle à tour de rôle. Les loups désignent une victime en silence, le Protecteur protège quelqu'un, la Voyante sonde un joueur.</li>
    <li><b>Au matin :</b> le meneur annonce qui est mort (si le Protecteur a protégé la victime, personne ne meurt).</li>
    <li><b>Le jour :</b> le village débat et accuse, puis chacun vote depuis son téléphone. Le meneur élimine le joueur le plus désigné (ou personne s'il n'y a pas d'accord).</li>
    <li>Les morts ne parlent plus, ne votent plus et ne font aucun signe.${S().reveal ? " Leur rôle est révélé à leur mort." : " Leur rôle reste secret jusqu'à la fin."}</li>
    <li>Le village gagne s'il élimine tous les loups. Les loups gagnent s'ils sont aussi nombreux que les villageois restants.</li></ol></details>`;
}

// ---------- meneur ----------
function hostStep() {
  const st = pub.step, act = mst?.act || {}, n = pub.night;
  const wolves = players().filter(p => roleOf(p.id) === "wolf"), al = alive(), alId = al.map(p => p.id);
  const roleAlive = r => al.some(p => roleOf(p.id) === r);
  const next = (label, a = "next", ok = true) => `<button class="btn green" data-a="${a}" style="width:100%;margin-top:14px" ${ok ? "" : "disabled"}>${label}</button>`;
  const deadNote = r => `<p class="note2">${ROLES[r].the[0].toUpperCase() + ROLES[r].the.slice(1)} est mort${r === "seer" ? "e" : ""}. Appelle-${r === "seer" ? "la" : "le"} quand même et attends un peu, pour que personne ne devine.</p>`;
  const revealed = id => S().reveal ? `, c'était ${ROLES[roleOf(id)].the}.` : ".";
  switch (st) {
    case "sleep": return say("La nuit tombe sur le village 🌙 Tout le monde ferme les yeux et baisse la tête. Personne ne regarde.") + next("Tout le monde dort, on continue");
    case "wolves": {
      const aw = wolves.filter(p => p.alive !== false);
      return say(n === 1 ? "Les loups-garous se réveillent et se reconnaissent... Ils désignent en silence leur victime de cette nuit." : "Les loups-garous se réveillent... et désignent en silence leur victime de cette nuit.")
        + `<p class="who">Les loups : ${aw.map(p => `<b>${esc(p.name)}</b>`).join(", ")}</p><p class="who">Quelle victime ?</p>`
        + pickList(alId.filter(id => roleOf(id) !== "wolf"), act.victim)
        + (act.victim ? say("Les loups-garous se rendorment.") : "") + next("Suivant", "next", !!act.victim);
    }
    case "doctor": {
      if (!roleAlive("doctor")) return say("Le Protecteur se réveille... et désigne qui il protège cette nuit.") + deadNote("doctor") + say("Le Protecteur se rendort.") + next("Suivant");
      const doc = al.find(p => roleOf(p.id) === "doctor");
      return say("Le Protecteur se réveille... et désigne qui il veut protéger cette nuit.") + `<p class="who">Protecteur : <b>${esc(doc.name)}</b>${mst.lastProtect ? ` · ne peut pas protéger ${esc(nameOf(mst.lastProtect))} deux nuits de suite` : ""}</p>`
        + pickList(alId, act.protect, "pick", id => id === mst.lastProtect) + (act.protect ? say("Le Protecteur se rendort.") : "") + next("Suivant", "next", !!act.protect);
    }
    case "seer": {
      if (!roleAlive("seer")) return say("La Voyante se réveille... et désigne le joueur dont elle veut connaître la vraie nature.") + deadNote("seer") + say("La Voyante se rendort.") + next("Suivant");
      const s = al.find(p => roleOf(p.id) === "seer");
      return say("La Voyante se réveille... et désigne le joueur dont elle veut connaître la vraie nature.") + `<p class="who">Voyante : <b>${esc(s.name)}</b></p>`
        + pickList(alId.filter(id => id !== s.id), act.check)
        + (act.check ? `<div class="reveal ${roleOf(act.check) === "wolf" ? "bad" : "good"}">${esc(nameOf(act.check))} ${roleOf(act.check) === "wolf" ? "est loup-garou 🐺 · pouce levé 👍" : "est innocent · pouce baissé 👎"}</div>${say("La Voyante se rendort.")}` : "")
        + next("Suivant", "next", !!act.check);
    }
    case "dawn": {
      const dead = act.victim && act.victim !== act.protect ? act.victim : null;
      return `<div class="sum"><p>Les loups ont choisi : <b>${esc(nameOf(act.victim))}</b></p>${S().doctor ? `<p>Le Protecteur a protégé : <b>${act.protect ? esc(nameOf(act.protect)) : "personne"}</b></p>` : ""}
        <p class="res">${dead ? `💀 ${esc(nameOf(dead))} va mourir` : "🛡️ Sauvé par le Protecteur ! Personne ne meurt"}</p></div>`
        + say("Tout le monde se réveille ! ☀️ Le jour se lève sur le village.") + next("Annoncer le matin à tous", "dawn");
    }
    case "news": {
      const d = pub.news?.dead;
      return say(d ? `Cette nuit, les loups-garous ont attaqué <b>${esc(nameOf(d))}</b> 💀${revealed(d)}` : "Nuit calme ! Les loups ont attaqué, mais le Protecteur veillait. Personne n'est mort 🛡️")
        + (pub.news?.shot ? say(`Avant de mourir, le Chasseur a emporté <b>${esc(nameOf(pub.news.shot))}</b>${revealed(pub.news.shot)}`) : "")
        + `<label>Durée du débat</label><div class="row">${[120, 180, 300].map(s => `<button class="btn ghost" data-a="talk" data-id="${s}">${s / 60} min</button>`).join("")}</div>`;
    }
    case "talk": {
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
      return say(o ? `Le village a décidé d'éliminer <b>${esc(nameOf(o))}</b>${revealed(o)}` : "Le village n'a pas réussi à se décider. Personne n'est éliminé aujourd'hui.")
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
function script() {
  const steps = pub.status === "night" ? nightSteps() : daySteps(), i = steps.indexOf(pub.step);
  return `<ol class="script">${steps.map((s, k) => `<li class="${k < i ? "done" : k === i ? "now" : ""}">${STEP_TITLE[s]}</li>`).join("")}${pub.step === "hunter" ? `<li class="now">${STEP_TITLE.hunter}</li>` : ""}</ol>`;
}
function hostView() {
  if (pub.status === "lobby") return hostLobby();
  if (pub.status === "over") return overView(true);
  const title = pub.status === "night" ? `${nightName(pub.night)} 🌙` : `${dayName(pub.night)} ☀️`;
  const log = Object.values(mst?.log || {}).sort((a, b) => a.t - b.t);
  return `<div class="stage two">${shell(`${logo(`Tu es le meneur · ${title}`)}${script()}${hostStep()}`, pub.status)}
    <div style="display:grid;gap:20px"><section class="panel"><h3>Tout le village</h3><p class="sub">Toi seul vois les rôles. ☠ et ↺ pour corriger une erreur.</p>${aliveList(true)}</section>
    ${log.length ? `<details class="panel"><summary><h3>Journal</h3></summary><ul class="story">${log.map(l => `<li>${l.txt}</li>`).join("")}</ul></details>` : ""}${rules()}</div></div>`;
}
function hostLobby() {
  const ps = players(), s = S(), n = ps.length, sp = ["seer", "doctor", "hunter"].filter(r => s[r]).length;
  const problem = n < MIN_PLAYERS ? `Il faut au moins ${MIN_PLAYERS} joueurs (sans compter le meneur)` : s.wolves * 2 >= n ? "Trop de loups pour ce nombre de joueurs" : s.wolves + sp > n ? "Plus de rôles que de joueurs" : "";
  const tog = (k, label) => `<button class="tog" data-a="tog" data-id="${k}" aria-pressed="${!!s[k]}">${label}</button>`;
  const link = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
  return `<div class="stage two">${shell(`${logo("Tu es le meneur · on attend le village")}
    <label>Code de la partie, à partager</label><div class="code">${code}</div><p class="hint" style="overflow-wrap:anywhere">${esc(link)}</p>
    <label>Joueurs (${n} sur ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.online === false ? "off" : ""}">${esc(p.name)}<button class="x" data-a="kick" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">×</button></span>`).join("") || '<span class="sub">Personne pour l\'instant</span>'}</div>
    <div class="row"><div><label for="wv">Nombre de loups</label><select id="wv" data-a="set">${[1, 2, 3, 4, 5].map(v => `<option ${v === s.wolves ? "selected" : ""}>${v}</option>`).join("")}</select></div>
    <div><label for="tk">À la mort d'un joueur</label><select id="tk" data-a="set"><option value="1" ${s.reveal ? "selected" : ""}>Son rôle est révélé</option><option value="0" ${s.reveal ? "" : "selected"}>Son rôle reste secret</option></select></div></div>
    <p class="hint">Conseillé pour ${n || "?"} joueurs : ${plural(suggestWolves(n), "loup", "loups")}</p>
    <label>Rôles spéciaux</label><div class="togs">${tog("seer", "🔮 Voyante")}${tog("doctor", "🛡️ Protecteur")}${tog("hunter", "🏹 Chasseur")}</div>
    <p class="hint">Les autres (${Math.max(0, n - s.wolves - sp)}) seront villageois</p>
    <button class="btn green" data-a="start" style="width:100%;margin-top:14px" ${problem ? "disabled" : ""}>Distribuer les rôles et commencer</button>${problem ? `<p class="hint">${problem}</p>` : ""}`)}
    <div style="display:grid;gap:20px">${rules()}<section class="panel"><h3>Bien mener la partie</h3><ul class="tips">
    <li>Tu suis un script étape par étape. Chaque étape te donne la phrase à dire à voix haute.</li>
    <li>La nuit, tout le monde ferme les yeux. Celui qu'on réveille montre son choix du doigt, et tu le notes sur ton téléphone.</li>
    <li>Même si un rôle est mort, appelle-le quand même et attends un peu, pour que personne ne devine.</li>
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
    const was = id => pub.players?.[id]?.role ? ` · c'était ${roleTag(pub.players[id].role)}` : "";
    let body = "";
    if (st === "news" || st === "talk") body = pub.news?.dead ? `<div class="news">💀 Les loups ont dévoré <b>${esc(nameOf(pub.news.dead))}</b>${was(pub.news.dead)}</div>` : `<div class="news good">🛡️ Nuit calme, personne n'est mort</div>`;
    if (st === "hunter") body = `<div class="news">🏹 <b>${esc(nameOf(pub.hunter))}</b> était le Chasseur, et va emporter quelqu'un avec lui</div>`;
    const shot = (st === "news" || st === "talk") ? pub.news?.shot : st === "verdict" ? pub.verdict?.shot : null;
    if (st === "verdict") { const o = pub.verdict?.out; body = o ? `<div class="news">⚖️ Le village a éliminé <b>${esc(nameOf(o))}</b>${was(o)}</div>` : `<div class="news good">⚖️ Personne n'est éliminé aujourd'hui</div>`; }
    if (shot) body += `<div class="news">🏹 Et le Chasseur a emporté <b>${esc(nameOf(shot))}</b>${was(shot)}</div>`;
    if (st === "talk") {
      const votes = pub.votes || {}, alId = al.map(p => p.id), tally = {};
      alId.forEach(v => { const t = votes[v]; if (t && alId.includes(t)) tally[t] = (tally[t] || 0) + 1; });
      body += `<div class="timer" data-timer>${mmss(left())}</div>` + (dead ? `<p class="who">Tu es mort, tu ne votes pas 💀</p>`
        : `<p class="who">Vote : qui veux-tu éliminer ?</p><div class="chips">${al.filter(p => p.id !== me).map(p => `<button class="chip ${votes[me] === p.id ? "on" : ""}" data-a="vote" data-id="${p.id}">${esc(p.name)}${tally[p.id] ? ` <small>(${tally[p.id]})</small>` : ""}</button>`).join("")}</div>`);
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

const A = {
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "Écris d'abord ton prénom"; render(); return; }
    store.set(KEY("name"), name);
    let c = newCode();
    while (await db.get(`wolves/${c}/pub/host`)) c = newCode();
    await db.update(`wolves/${c}`, { "pub/host": me, "pub/hostName": name, "pub/createdAt": NOW, "pub/status": "lobby",
      "pub/settings": { wolves: 1, seer: true, doctor: true, hunter: false, reveal: true } });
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
    const ps = shuffle(players().map(p => p.id)), s = S(), roles = {};
    const deck = [...Array(s.wolves).fill("wolf"), ...["seer", "doctor", "hunter"].filter(r => s[r])];
    ps.forEach((id, i) => roles[id] = deck[i] || "villager");
    const wolves = Object.fromEntries(ps.filter(id => roles[id] === "wolf").map(id => [id, nameOf(id)]));
    const ch = { "pub/status": "night", "pub/night": 1, "pub/step": "sleep", "pub/votes": null, "pub/news": null, "pub/verdict": null, "pub/hunter": null,
      "pub/winner": null, "pub/roles": null, "pub/story": null, "pub/talkEnds": null, master: { roles, act: {}, lastProtect: null } };
    ps.forEach(id => { ch[`pub/players/${id}/alive`] = true; ch[`pub/players/${id}/role`] = null; ch[`secret/${id}`] = { role: roles[id], ...(roles[id] === "wolf" ? { mates: wolves } : {}) }; });
    return up(ch);
  },
  pick(id) {
    const f = { wolves: "victim", doctor: "protect", seer: "check", hunter: "shot" }[pub.step];
    if (!f) return;
    const ch = { [`master/act/${f}`]: id };
    if (f === "check") { const seer = alive().find(p => roleOf(p.id) === "seer"); if (seer) ch[`secret/${seer.id}/checks/${id}`] = roleOf(id) === "wolf"; }
    return up(ch);
  },
  next() {
    const steps = nightSteps(), i = steps.indexOf(pub.step), act = mst?.act || {}, ch = { "pub/step": steps[i + 1] };
    if (pub.step === "wolves") logCh(ch, `${nightName(pub.night)} : les loups ont choisi ${esc(nameOf(act.victim))}`);
    if (pub.step === "doctor" && act.protect) logCh(ch, `Le Protecteur a protégé ${esc(nameOf(act.protect))}`);
    if (pub.step === "seer" && act.check) logCh(ch, `La Voyante a sondé ${esc(nameOf(act.check))} (${roleOf(act.check) === "wolf" ? "loup-garou" : "innocent"})`);
    return up(ch);
  },
  dawn() {
    const act = mst?.act || {}, dead = act.victim && act.victim !== act.protect ? act.victim : null;
    const ch = { "pub/status": "day", "pub/step": "news", "pub/news": { dead }, "pub/votes": null, "pub/verdict": null, "master/act": null, "master/lastProtect": act.protect || null };
    if (dead) { killCh(ch, [dead]); logCh(ch, `💀 ${esc(nameOf(dead))} (${ROLES[roleOf(dead)].name}) est mort cette nuit`); }
    else logCh(ch, "🛡️ Le Protecteur a sauvé la victime, personne n'est mort");
    if (dead && roleOf(dead) === "hunter") { ch["pub/step"] = "hunter"; ch["pub/hunter"] = dead; ch["master/after"] = "news"; }
    else { const w = winnerAfter(dead ? [dead] : []); if (w) endCh(ch, w); }
    return up(ch);
  },
  talk(sec) { return up({ "pub/step": "talk", "pub/votes": null, "pub/talkEnds": db.now() + +sec * 1000 }); },
  vote(id) {
    if (pub.step !== "talk" || pub.players?.[me]?.alive === false) return;
    return db.update(R("pub/votes"), { [me]: pub.votes?.[me] === id ? null : id });
  },
  out(id) {
    const ch = { "pub/step": "verdict", "pub/verdict": { out: id || null }, "pub/talkEnds": null };
    if (id) { killCh(ch, [id]); logCh(ch, `⚖️ ${dayName(pub.night)} : le village a éliminé ${esc(nameOf(id))} (${ROLES[roleOf(id)].name})`); } else logCh(ch, `⚖️ ${dayName(pub.night)} : personne n'a été éliminé`);
    if (id && roleOf(id) === "hunter") { ch["pub/step"] = "hunter"; ch["pub/hunter"] = id; ch["master/after"] = "verdict"; }
    else { const w = winnerAfter(id ? [id] : []); if (w) endCh(ch, w); }
    return up(ch);
  },
  shoot() {
    const t = mst?.act?.shot; if (!t) return;
    const ch = { "pub/step": mst.after || "news", "pub/hunter": null, "master/act/shot": null };
    killCh(ch, [t]); logCh(ch, `🏹 Le Chasseur a emporté ${esc(nameOf(t))} (${ROLES[roleOf(t)].name})`);
    if (mst.after === "news") ch["pub/news"] = { dead: pub.hunter, shot: t };
    if (mst.after === "verdict") ch["pub/verdict"] = { out: pub.verdict?.out || pub.hunter, shot: t };
    const w = winnerAfter([t]); if (w) endCh(ch, w);
    return up(ch);
  },
  night() { return up({ "pub/status": "night", "pub/night": pub.night + 1, "pub/step": "sleep", "pub/news": null, "pub/verdict": null, "pub/votes": null, "master/act": null }); },
  kill(id) { if (!confirm(`Éliminer ${nameOf(id)} à la main ?`)) return; const ch = {}; killCh(ch, [id]); logCh(ch, `✋ Le meneur a éliminé ${esc(nameOf(id))}`); const w = winnerAfter([id]); if (w) endCh(ch, w); return up(ch); },
  revive(id) { return up({ [`pub/players/${id}/alive`]: true, [`pub/players/${id}/role`]: null }); },
  again() {
    const ch = { "pub/status": "lobby", "pub/step": null, "pub/night": null, "pub/winner": null, "pub/roles": null, "pub/story": null, "pub/news": null, "pub/verdict": null, "pub/votes": null, master: null };
    Object.keys(mst?.roles || {}).forEach(id => { ch[`secret/${id}`] = null; });
    players().forEach(p => { ch[`pub/players/${p.id}/alive`] = true; ch[`pub/players/${p.id}/role`] = null; });
    return up(ch);
  },
  peek() { peek = !peek; clearTimeout(peekT); if (peek) peekT = setTimeout(() => { peek = false; render(); }, 6000); render(); },
  leave() { if (isHost() && pub.status !== "lobby" && pub.status !== "over" && !confirm("Si tu quittes, la partie s'arrête. Tu es sûr ?")) return; leave(); },
};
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
