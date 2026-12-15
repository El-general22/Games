// Mèche courte : jeu de cartes par équipes. Chaque tour, tout le monde joue une carte en même temps ;
// les effets se résolvent dans l'ordre de leur numéro. La première équipe dont un joueur n'a plus qu'une carte (ou zéro) gagne.
// Le téléphone de l'hôte tient le paquet et résout les tours (master/ n'est lisible que par lui).
import qrcode from "../bedoun-kalam/qrcode.js";
import { connect, NOW, INC } from "../bedoun-kalam/db.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const KEY = k => (LOCAL ? "ptl-" : "pt-") + k;
const MIN_PLAYERS = 4, MAX_PLAYERS = 8;
const TEAM_NAMES = ["Les Fusées", "Les Comètes", "Les Étincelles", "Les Bengales"];

// target: "opp" = un adversaire, "other" = n'importe quel autre joueur, null = pas de cible
const CARDS = {
  gant: { e: "🪣", n: "Seau d'eau", v: 1, t: null, d: "Ce tour-ci, les cartes qui te visent n'ont aucun effet." },
  congelo: { e: "🧯", n: "Extincteur", v: 2, t: "opp", d: "La carte que joue ta cible ce tour-ci n'a aucun effet." },
  ricochet: { e: "🪞", n: "Ricochet", v: 3, t: null, d: "La prochaine carte qui te vise ce tour-ci est annulée et son auteur pioche 1 carte." },
  refile: { e: "👉", n: "Refile", v: 4, t: "opp", d: "Donne 1 carte au hasard de ta main à un adversaire." },
  passe: { e: "🤝", n: "Passe décisive", v: 5, t: "opp", d: "Ton coéquipier donne 1 carte au hasard de sa main à un adversaire." },
  fournee: { e: "🎆", n: "Bouquet final", v: 6, t: "opp", d: "Un adversaire pioche 2 cartes." },
  puree: { e: "💨", n: "Pschitt", v: 7, t: null, d: "Défausse 1 carte de plus au hasard." },
  echange: { e: "🔄", n: "Échange", v: 8, t: "other", d: "Échange toute ta main avec celle d'un autre joueur." },
  tourbillon: { e: "🌀", n: "Tourbillon", v: 9, t: null, d: "Chacun passe toute sa main au joueur suivant autour de la table." },
  patate: { e: "🧨", n: "Pétard", v: 10, t: null, d: "Aucun effet. Juste un pétard de moins !" },
};
// 80 cartes. Réglages vérifiés par simulation : 8 à 12 tours par partie, presque jamais d'égalité.
const DECK = { patate: 16, gant: 8, congelo: 7, ricochet: 7, refile: 10, passe: 7, fournee: 10, puree: 7, echange: 4, tourbillon: 4 };
const HAND = 8, DRAW_EVERY = 2;

// ---------- état ----------
let db, me;
let code = null, pub = null, sec = null, mst = null, picks = null, err = "", unsub = [], sel = null, tgt = null, resolving = false;
const app = document.getElementById("app"), top = document.getElementById("top");
const R = p => `patate/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const nameOf = id => pub?.players?.[id]?.name || "?";
const seats = () => toArr(pub?.seats).filter(id => pub.players?.[id]);
const teamOf = id => pub?.teams?.[id];
const mates = id => seats().filter(x => x !== id && teamOf(x) === teamOf(id));
const inGame = () => pub?.status === "play" && seats().includes(me);
const myHand = () => sec?.game === pub?.game ? toArr(sec.hand) : [];
const counts = () => pub?.counts || {};
const dot = id => `<span class="dot t${teamOf(id)}"></span>`;

// Équipes de 2 (une de 3 si le nombre est impair), assises en alternance.
function makeTeams(ids) {
  const s = shuffle(ids), k = Math.floor(s.length / 2), teams = {}, groups = Array.from({ length: k }, () => []);
  s.forEach((id, i) => groups[Math.min(Math.floor(i / 2), k - 1)].push(id));
  groups.forEach((g, t) => g.forEach(id => teams[id] = t));
  const seat = [];
  for (let r = 0; r < 3; r++) groups.forEach(g => g[r] && seat.push(g[r]));
  return { teams, seats: seat };
}

// ---------- vues ----------
const logo = sub => `<div class="logo">🧨 Mèche courte<small>${sub}</small></div>`;
const cardHtml = (c, i, on, dis) => { const k = CARDS[c]; return `<button class="pc" data-a="pick" data-id="${i}" aria-pressed="${!!on}" ${dis ? "disabled" : ""}><span class="v">${k.v}</span><span class="e">${k.e}</span><b>${k.n}</b><small>${k.d}</small></button>`; };
function table() {
  const c = counts(), turn = pub.turn;
  return `<section class="panel"><h3>La table</h3><ul class="table">${seats().map(id => `<li class="${id === me ? "me" : ""}">${dot(id)}<span>${esc(nameOf(id))}${id === me ? " (toi)" : ""}${id === pub.host ? " 👑" : ""}${pub.players[id]?.online === false ? ' <span class="wait">· hors ligne</span>' : ""}</span>
    <span>${pub.status === "play" ? (pub.picked?.[id] === turn ? '<span class="ok">✓ prêt</span>' : '<span class="wait">réfléchit…</span>') : ""}</span><span class="n">${c[id] ?? "–"} 🧨</span></li>`).join("")}</ul>
    <p class="hint">Pioche : ${pub.deck ?? 0} cartes${pub.status === "play" ? ` · ${turn % DRAW_EVERY === 0 ? "tout le monde pioche 1 carte à la fin de ce tour" : "pas de pioche à la fin de ce tour"}` : ""}</p></section>`;
}
function board() {
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0));
  return `<section class="panel"><h3>Parties gagnées</h3><ul class="table">${ps.map(p => `<li>${teamOf(p.id) != null ? dot(p.id) : "<span></span>"}<span>${esc(p.name)}${p.id === me ? " (toi)" : ""}</span><span></span><span class="n">${p.score || 0}</span></li>`).join("")}</ul></section>`;
}
function teamsHtml() {
  const t = {}; seats().forEach(id => (t[teamOf(id)] ||= []).push(id));
  return `<div class="teams">${Object.entries(t).map(([k, ids]) => `<div class="team t${k}">${TEAM_NAMES[k]}<small>${ids.map(id => esc(nameOf(id))).join(" & ")}</small></div>`).join("")}</div>`;
}
function logLine(ev) {
  const k = CARDS[ev.c], by = esc(nameOf(ev.by)), to = ev.to ? esc(nameOf(ev.to)) : "";
  const head = `${k.e} <b>${by}</b> · ${k.n}${to ? ` → <b>${to}</b>` : ""}`;
  const res = {
    gel: "éteinte par un Extincteur, sans effet", gant: `${to} avait son seau d'eau, sans effet`, rico: `ricochet ! ${by} pioche 1 carte`, none: "sans effet",
    ok: { gant: "protégé ce tour-ci", congelo: `la carte de ${to} est gelée`, ricochet: "prêt à renvoyer", refile: `${to} reçoit 1 carte`, passe: `${esc(nameOf(ev.from))} donne 1 carte à ${to}`,
      fournee: `${to} pioche 2 cartes`, puree: "1 carte de plus à la poubelle", echange: "les mains sont échangées", tourbillon: "toutes les mains tournent !", patate: "" }[ev.c],
  }[ev.r];
  return `<li class="${ev.r !== "ok" ? "x" : ""}">${head}${res ? ` : ${res}` : ""}</li>`;
}
const rules = () => `<section class="panel rules"><details><summary>Comment jouer</summary><ol>
  <li>On joue par équipes de 2 (une équipe de 3 si vous êtes impairs). Chacun a sa main secrète sur son téléphone : ${HAND} cartes.</li>
  <li>À chaque tour, <b>tout le monde choisit une carte en même temps</b>, avec une cible si la carte en demande une. On peut discuter, mais ne montrez pas vos cartes !</li>
  <li>Quand tout le monde est prêt, les cartes se révèlent et agissent <b>dans l'ordre de leur numéro</b> (du plus petit au plus grand). À égalité, dans l'ordre de la table.</li>
  <li>Chaque carte jouée quitte ta main. Si, une fois toutes les cartes résolues, un joueur a <b>1 carte ou moins</b>, son équipe gagne la partie. Sinon on rejoue, et <b>tous les ${DRAW_EVERY} tours, tout le monde pioche 1 carte</b>. Si deux équipes y arrivent en même temps, celle qui a le moins de cartes au total gagne.</li>
  </ol><ul>${Object.values(CARDS).map(k => `<li>${k.e} <b>${k.v} · ${k.n}</b> : ${k.d}</li>`).join("")}</ul></details></section>`;

const V = {
  join: () => `<div class="card">${logo("Débarrasse-toi de tes cartes avant que ça pète !")}
    <form id="jf"><label for="nm">Ton prénom</label><input id="nm" maxlength="16" autocomplete="off" value="${esc(store.get(KEY("name")) || "")}">
    <button class="btn wide" data-a="create" type="button">Créer une partie</button>
    <p class="hint">ou rejoindre une partie</p><label for="cd">Code de la partie</label><input id="cd" maxlength="6" autocomplete="off" style="text-transform:uppercase" value="${esc(QS.get("room") || "")}">
    <button class="btn butter wide" type="submit">Rejoindre</button></form>${err ? `<p class="err">${esc(err)}</p>` : ""}</div>${rules()}`,

  lobby: () => {
    const ps = players(), n = ps.length;
    const problem = n < MIN_PLAYERS ? `Il faut au moins ${MIN_PLAYERS} joueurs` : n > MAX_PLAYERS ? `${MAX_PLAYERS} joueurs maximum` : "";
    const link = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
    const ready = seats().length === n && ps.every(p => teamOf(p.id) != null);
    return `<div class="stage two"><div class="card">${logo("En attente des joueurs")}
      <label>Code de la partie, à partager</label><div class="code">${code}</div>${shareBlock(link)}
      <label>Joueurs (${n} sur ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${isHost() && p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">×</button>` : ""}</span>`).join("")}</div>
      ${ready ? `<label>Équipes</label>${teamsHtml()}` : ""}
      ${isHost() ? `${!problem ? `<button class="btn ghost wide" data-a="teams">${ready ? "🔀 Mélanger les équipes" : "Former les équipes"}</button>` : ""}
        <button class="btn huge" data-a="start" ${problem || !ready ? "disabled" : ""}>Distribuer les cartes</button>${problem ? `<p class="hint">${problem}</p>` : !ready ? `<p class="hint">Forme d'abord les équipes</p>` : ""}`
        : `<p class="hint">${esc(nameOf(pub.host))} va former les équipes et lancer la partie</p>`}</div>
      <div style="display:grid;gap:18px">${rules()}${ps.some(p => p.score) ? board() : ""}</div></div>`;
  },

  play: () => {
    const hand = myHand();
    const mine = pub.picked?.[me] === pub.turn, n = seats().length, ready = seats().filter(id => pub.picked?.[id] === pub.turn).length;
    const k = sel != null ? CARDS[hand[sel]] : null;
    const opts = !k?.t ? [] : seats().filter(id => id !== me && (k.t === "other" || teamOf(id) !== teamOf(me)));
    const can = sel != null && hand[sel] && (!k.t || opts.includes(tgt));
    const last = toArr(pub.log);
    const mate = mates(me).map(id => esc(nameOf(id))).join(" & ");
    return `<div class="stage two"><div class="card">${logo(`Tour ${pub.turn} · ${TEAM_NAMES[teamOf(me)]}${mate ? ` avec ${mate}` : ""}`)}
      ${last.length ? `<h3 style="font:400 22px Chewy,Nunito,sans-serif;margin:4px 0 0">Tour précédent</h3><ul class="log">${last.map(logLine).join("")}</ul>` : ""}
      ${mine ? `<div class="banner">Carte jouée ! En attente des autres (${ready}/${n})</div>
        ${isHost() ? `<button class="btn ghost wide" data-a="force">Résoudre sans les absents</button>` : ""}`
      : `<h3 style="font:400 24px Chewy,Nunito,sans-serif;margin:12px 0 0">Ta main (${hand.length})</h3><p class="hint" style="text-align:start;margin:0">Choisis une carte${k?.t ? ", puis ta cible" : ""}.</p>
        <div class="hand">${hand.map((c, i) => cardHtml(c, i, i === sel)).join("")}</div>
        ${k?.t ? `<label>Cible</label><div class="targets">${opts.map(id => `<button data-a="tgt" data-id="${id}" aria-pressed="${tgt === id}">${dot(id)}${esc(nameOf(id))} · ${counts()[id] ?? "?"} 🧨</button>`).join("")}</div>` : ""}
        <button class="btn huge" data-a="play" ${can ? "" : "disabled"}>${k ? `Jouer ${k.e} ${k.n}` : "Jouer"}</button>`}
      ${mine ? `<h3 style="font:400 22px Chewy,Nunito,sans-serif;margin:14px 0 0">Ta main (${hand.length})</h3><div class="hand">${hand.map((c, i) => cardHtml(c, i, false, true)).join("")}</div>` : ""}</div>
      <div style="display:grid;gap:18px">${table()}${rules()}</div></div>`;
  },

  spectate: () => `<div class="stage two"><div class="card">${logo(`Tour ${pub.turn}`)}<p class="big">Partie en cours</p><p class="hint">Tu joueras à la prochaine partie.</p>
    ${toArr(pub.log).length ? `<ul class="log">${toArr(pub.log).map(logLine).join("")}</ul>` : ""}</div>${table()}</div>`,

  over: () => {
    const w = toArr(pub.winners), winIds = seats().filter(id => w.includes(teamOf(id)));
    return `<div class="stage two"><div class="card">${logo(`Partie terminée en ${pub.turn} tours`)}<div class="crown">🏆</div>
      <p class="big">${w.length > 1 ? "Égalité ! " : ""}${w.map(t => TEAM_NAMES[t]).join(" et ")} gagnent !</p>
      <p class="hint">${winIds.map(id => esc(nameOf(id))).join(", ")} · +1 partie gagnée</p>
      ${toArr(pub.log).length ? `<ul class="log">${toArr(pub.log).map(logLine).join("")}</ul>` : ""}
      ${isHost() ? `<button class="btn huge" data-a="start">Rejouer, mêmes équipes</button><button class="btn ghost wide" data-a="lobby">Retour au salon (équipes, joueurs)</button>` : `<p class="hint">${esc(nameOf(pub.host))} peut lancer une nouvelle partie</p>`}</div>
      <div style="display:grid;gap:18px">${table()}${board()}</div></div>`;
  },
};

function render() {
  const inRoom = code && pub && pub.players?.[me];
  let view = !inRoom ? "join" : pub.status;
  if (view === "play" && !inGame()) view = "spectate";
  top.innerHTML = view === "join" ? "" : `<span>Partie <b>${code}</b> · ${esc(nameOf(me))}</span><button data-a="leave">Quitter</button>`;
  const typed = { nm: document.getElementById("nm")?.value, cd: document.getElementById("cd")?.value };
  const html = (V[view] || V.join)();
  if (app.dataset.html !== html) {
    const open = [...document.querySelectorAll("details")].map(d => d.open);
    app.dataset.html = html; app.innerHTML = html;
    document.querySelectorAll("details").forEach((d, i) => { if (open[i]) d.open = true; });
    for (const [id, v] of Object.entries(typed)) { const el = document.getElementById(id); if (el && v != null) el.value = v; }
  }
  if (isHost() && pub?.status === "play") maybeResolve();
}

// ---------- résolution (téléphone de l'hôte) ----------
function maybeResolve(force) {
  if (resolving || !mst || mst.game !== pub.game) return;
  const ids = seats(), ready = ids.filter(id => pub.picked?.[id] === pub.turn);
  if (!force && ready.length < ids.length) return;
  // Attendre que la carte de chacun soit bien arrivée (elle est écrite juste avant le « prêt »).
  if (ready.some(id => picks?.[id]?.turn !== pub.turn)) return;
  resolving = true;
  run(() => resolve(ready)).finally(() => setTimeout(() => { resolving = false; }, 600));
}

function resolve(ready) {
  const ids = seats(), hands = Object.fromEntries(ids.map(id => [id, toArr(mst.hands?.[id])]));
  let deck = toArr(mst.deck), disc = toArr(mst.discard);
  const draw = (id, n) => { for (let i = 0; i < n; i++) { if (!deck.length) { deck = shuffle(disc); disc = []; } if (deck.length) hands[id].push(deck.pop()); } };
  const takeRandom = id => hands[id].length ? hands[id].splice(Math.floor(Math.random() * hands[id].length), 1)[0] : null;
  // Chaque joueur prêt pose sa carte (vérifiée contre sa vraie main).
  const played = [];
  for (const id of ready) {
    const p = picks?.[id]; if (!p || p.turn !== pub.turn) continue;
    let i = hands[id].indexOf(p.card); if (i < 0) continue;
    const c = hands[id].splice(i, 1)[0]; disc.push(c);
    const k = CARDS[c], ok = !k.t ? null : ids.includes(p.to) && p.to !== id && (k.t === "other" || teamOf(p.to) !== teamOf(id)) ? p.to : null;
    if (k.t && !ok) { played.push({ by: id, c, to: null, bad: true }); continue; }
    played.push({ by: id, c, to: ok });
  }
  const start = (pub.turn - 1) % ids.length, seatRank = id => (ids.indexOf(id) - start + ids.length) % ids.length;
  played.sort((a, b) => CARDS[a.c].v - CARDS[b.c].v || seatRank(a.by) - seatRank(b.by));
  const shield = {}, frozen = {}, mirror = {}, log = [];
  for (const ev of played) {
    const { by, c, to } = ev, e = { by, c, to: to || null };
    if (ev.bad || frozen[by]) { e.r = frozen[by] ? "gel" : "none"; log.push(e); continue; }
    if (to) {
      if (shield[to]) { e.r = "gant"; log.push(e); continue; }
      if (mirror[to]) { mirror[to] = false; draw(by, 1); e.r = "rico"; log.push(e); continue; }
    }
    e.r = "ok";
    if (c === "gant") shield[by] = true;
    else if (c === "congelo") frozen[to] = true;
    else if (c === "ricochet") mirror[by] = true;
    else if (c === "refile") { const x = takeRandom(by); if (x) hands[to].push(x); else e.r = "none"; }
    else if (c === "passe") {
      const m = mates(by).sort((a, b) => hands[b].length - hands[a].length)[0], x = m && takeRandom(m);
      if (x) { hands[to].push(x); e.from = m; } else e.r = "none";
    }
    else if (c === "fournee") draw(to, 2);
    else if (c === "puree") { const x = takeRandom(by); if (x) disc.push(x); else e.r = "none"; }
    else if (c === "echange") { [hands[by], hands[to]] = [hands[to], hands[by]]; }
    else if (c === "tourbillon") { const h = ids.map(id => hands[id]); ids.forEach((id, i) => hands[ids[(i + 1) % ids.length]] = h[i]); }
    log.push(e);
  }
  // Fin du tour : une équipe a-t-elle un joueur à 1 carte ou moins ? Sinon, tous les 2 tours, tout le monde pioche 1 carte.
  let cnt = Object.fromEntries(ids.map(id => [id, hands[id].length]));
  const low = Math.min(...Object.values(cnt));
  if (low > 1 && pub.turn % DRAW_EVERY === 0) { ids.forEach(id => draw(id, 1)); cnt = Object.fromEntries(ids.map(id => [id, hands[id].length])); }
  const ch = { master: { game: pub.game, deck, discard: disc, hands }, "pub/counts": cnt, "pub/deck": deck.length, "pub/log": log, "pub/turn": pub.turn + 1, "pub/picked": null };
  ids.forEach(id => ch[`secret/${id}`] = { game: pub.game, hand: hands[id] });
  if (low <= 1) {
    // À égalité, l'équipe qui a le moins de cartes au total l'emporte.
    const tied = [...new Set(ids.filter(id => cnt[id] === low).map(teamOf))];
    const tot = t => ids.filter(id => teamOf(id) === t).reduce((n, id) => n + cnt[id], 0), best = Math.min(...tied.map(tot));
    const w = tied.filter(t => tot(t) === best);
    ch["pub/status"] = "over"; ch["pub/winners"] = w; ch["pub/turn"] = pub.turn;
    ids.filter(id => w.includes(teamOf(id))).forEach(id => ch[`pub/players/${id}/score`] = INC(1));
  }
  return up(ch);
}

// ---------- données ----------
const up = ch => {
  if (LOCAL) { const ks = Object.keys(ch); ks.forEach(k => ks.forEach(o => { if (o !== k && o.startsWith(k + "/")) throw new Error(`overlapping paths: ${k} / ${o}`); })); }
  return db.update(`patate/${code}`, ch);
};
async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`patate/${c}/pub`);
  if (!room) { err = "Aucune partie avec ce code, vérifie-le"; render(); return; }
  const mine = room.players?.[me];
  if (!mine && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = `La partie est pleine (${MAX_PLAYERS} joueurs max)`; render(); return; }
  await db.update(`patate/${c}/pub/players/${me}`, mine ? { name, online: true } : { name, score: 0, online: true, joinedAt: NOW });
  db.onLeave(`patate/${c}/pub/players/${me}/online`, false);
  listen(c);
}
function listen(c) {
  unsub.forEach(u => u && u()); unsub = [];
  code = c; err = ""; store.set(KEY("room"), c);
  history.replaceState(null, "", location.pathname + (LOCAL ? "?local=1" : ""));
  unsub.push(db.watch(`patate/${c}/pub`, v => {
    const prev = pub; pub = v;
    if (!v) { leave("La partie a été fermée"); return; }
    if (prev?.players?.[me] && !v.players?.[me]) { leave("Tu as été retiré de la partie"); return; }
    if (v.players?.[me]?.online === false) db.update(R(`pub/players/${me}`), { online: true });
    if (prev && (prev.turn !== v.turn || prev.game !== v.game)) { sel = null; tgt = null; if (v.status === "play") buzz(); }
    render();
  }));
  unsub.push(db.watch(`patate/${c}/secret/${me}`, v => { sec = v; render(); }));
  // master/ et picks/ ne sont lisibles que par l'hôte (voir database.rules.json) ; pour les autres, ces écoutes sont refusées.
  unsub.push(db.watch(`patate/${c}/master`, v => { mst = v; render(); }));
  unsub.push(db.watch(`patate/${c}/picks`, v => { picks = v; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me] && !isHost()) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; sec = null; mst = null; picks = null; err = msg; store.set(KEY("room"), null); render();
}
const newCode = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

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
    let c = newCode();
    while (await db.get(`patate/${c}/pub/host`)) c = newCode();
    await db.update(`patate/${c}`, { "pub/host": me, "pub/createdAt": NOW, "pub/status": "lobby", "pub/game": 0 });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "Écris d'abord ton prénom"; render(); return; }
    if (!c) { err = "Aucune partie avec ce code, vérifie-le"; render(); return; }
    await enter(c, name);
  },
  kick(id) { if (isHost() && pub.status === "lobby") return up({ [`pub/players/${id}`]: null, "pub/teams": null, "pub/seats": null }); },
  teams() { if (!isHost()) return; const t = makeTeams(players().map(p => p.id)); return up({ "pub/teams": t.teams, "pub/seats": t.seats }); },
  start() {
    if (!isHost()) return;
    const ids = seats();
    if (ids.length < MIN_PLAYERS || ids.length !== players().length) { toast("Des joueurs ont changé : reforme les équipes dans le salon."); return up({ "pub/status": "lobby" }); }
    const deck = shuffle(Object.entries(DECK).flatMap(([c, n]) => Array(n).fill(c))), size = HAND, hands = {};
    ids.forEach(id => hands[id] = deck.splice(0, size));
    const game = (pub.game || 0) + 1;
    const ch = { "pub/status": "play", "pub/game": game, "pub/turn": 1, "pub/picked": null, "pub/log": null, "pub/winners": null, "pub/deck": deck.length,
      "pub/counts": Object.fromEntries(ids.map(id => [id, size])), master: { game, deck, discard: [], hands } };
    ids.forEach(id => ch[`secret/${id}`] = { game, hand: hands[id] });
    return up(ch);
  },
  pick(i) { if (pub.picked?.[me] === pub.turn) return; sel = +i === sel ? null : +i; tgt = null; render(); },
  tgt(id) { tgt = id; render(); },
  async play() {
    const hand = myHand(), c = hand[sel], k = CARDS[c];
    if (!k || pub.status !== "play" || pub.picked?.[me] === pub.turn) return;
    await db.update(R(`picks/${me}`), { turn: pub.turn, card: c, to: k.t ? tgt : null });
    await db.update(R("pub/picked"), { [me]: pub.turn });
  },
  force() { if (isHost() && confirm("Résoudre le tour maintenant ? Ceux qui n'ont pas joué passent leur tour.")) maybeResolve(true); },
  lobby() { if (isHost()) return up({ "pub/status": "lobby" }); },
  leave() { leave(); },
};

function buzz() { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(150); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  e.preventDefault();
  const a = b.dataset.a;
  if (a === "pick" || a === "tgt") return A[a](b.dataset.id);
  run(() => A[a]?.(b.dataset.id));
});
document.addEventListener("submit", e => { e.preventDefault(); if (e.target.id === "jf") run(() => A.join()); });

let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true; document.body.classList.add("busy");
  try { await fn(); }
  catch (e) { console.error(e); toast(/permission|denied/i.test(String(e?.code || e?.message)) ? "La base de données a refusé. Le propriétaire du site doit publier les nouvelles règles Firebase (database.rules.json)." : "Ça n'a pas marché. Vérifie ta connexion et réessaie."); }
  finally { busy = false; document.body.classList.remove("busy"); }
}
function toast(msg) {
  let el = document.getElementById("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "alert"); document.body.appendChild(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; }, 9000);
}

(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = `<div class="card">${logo("Connexion impossible")}<p class="hint">Vérifie ta connexion et réessaie.</p></div>`; return; }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) try {
    const room = await db.get(`patate/${saved}/pub`);
    if (room?.players?.[me]) { await db.update(`patate/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`patate/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  } catch (e) { console.error(e); store.set(KEY("room"), null); }
  render();
})();
