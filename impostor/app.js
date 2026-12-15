import qrcode from "../bedoun-kalam/qrcode.js";
import { connect, NOW, INC } from "../bedoun-kalam/db.js";
import { CATEGORIES } from "./words.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const KEY = k => (LOCAL ? "iml-" : "im-") + k;
const MAX_PLAYERS = 20, MIN_PLAYERS = 3;
const suggestImps = n => n <= 6 ? 1 : n <= 12 ? 2 : 3;
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const POINTS = { civ: 1, imp: 3 };

// ---------- state ----------
let db, me;
let code = null, pub = null, sec = null, mst = null, err = "", unsub = [], peek = false, peekT = null;
const app = document.getElementById("app"), top = document.getElementById("top");

const S = () => pub?.settings || {};
const R = p => `impostor/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
const players = () => Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const inRound = () => players().filter(p => p.inRound);
const alive = () => inRound().filter(p => p.alive !== false);
const nameOf = id => pub?.players?.[id]?.name || "?";
const order = () => toArr(pub?.order).filter(id => pub.players?.[id]?.alive !== false && pub.players?.[id]?.inRound);
const speaker = () => order()[pub?.turn ?? 0];
const MODE = () => S().mode || (S().tell ? "told" : "classic");
const MODES = { classic: "Close word, not told", told: "Close word, told", spy: "No word: they're spies", mix: "Both: impostors and spies" };
const SPIES = () => MODE() === "mix" ? (S().spies || 1) : 0;
// Which players are spies (no word). Spy mode: every impostor. Mixed: the extra ones.
const spiesOf = m => m?.spies || (MODE() === "spy" ? m?.imps || {} : {});
// Loose match for a spy's guess: case, accents, spaces, "a/the" and a final s don't matter.
const norm = w => String(w || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^(a|an|the)\s+/, "").replace(/[^a-z0-9]/g, "").replace(/s+$/, "");
const amAlive = () => !!pub?.players?.[me]?.inRound && pub.players[me].alive !== false;

// ---------- pieces ----------
const logo = sub => `<div class="logo"><bdi class="ar" dir="rtl" lang="ar">في حد غريب في وسطينا!</bdi><small>${sub || ""}</small></div>`;
const shell = (inner, cls = "") => `<div class="card ${cls}"><div class="ticket">${inner}</div></div>`;
const mask = '<div class="mask" aria-hidden="true">🕵️</div>';

function wordCard() {
  if (!sec) return "";
  if (!peek) return `<button class="peek" data-a="peek">🂠 Tap to see your word<small>Make sure nobody is looking at your screen</small></button>`;
  if (sec.spy) return `<div class="wordcard imp" data-a="peek"><small>You are</small><div class="w">a spy 🕵️</div>
    <p>You have <b>no word</b>. Listen to the clues, work out the secret word, and give a clue that fits. If you get voted out, you get one guess at the word to steal the win!</p>
    ${pub.cat ? `<p>Category: <b>${esc(pub.cat)}</b></p>` : ""}<small>Hides itself in a few seconds, or tap it</small></div>`;
  return `<div class="wordcard ${sec.imp ? "imp" : ""}" data-a="peek"><small>Your word</small><div class="w">${esc(sec.word)}</div>
    ${sec.imp ? `<p>🤫 You are the impostor. Everyone else has a different word. Blend in!</p>` : MODE() === "mix" ? `<p>Most players have this word. Some have a slightly different one (maybe you!) and the spies have no word at all.</p>` : MODE() === "spy" ? `<p>You are not a spy. The spies don't know this word: give clues they can't use, and catch them.</p>` : MODE() === "told" ? `<p>You are not the impostor. Find who doesn't share your word.</p>` : `<p>Most players have this word. One or more have a slightly different one, maybe you.</p>`}
    <small>Hides itself in a few seconds, or tap it</small></div>`;
}
function board(title) {
  const ps = players().sort((a, b) => (b.score || 0) - (a.score || 0) || (a.joinedAt || 0) - (b.joinedAt || 0));
  return `<section class="panel"><h3>${title}</h3><ol class="lb">${ps.map((p, k) => `<li class="${p.alive === false && p.inRound && pub.status !== "lobby" ? "out" : ""}"><span class="rk">${k + 1}</span>
    <span class="nm">${esc(p.name)}${p.id === me ? " (you)" : ""}${p.id === pub.host ? " 👑" : ""}${p.revealed && pub.status !== "lobby" ? ` <span class="tag ${p.revealed !== "civ" ? "imp" : ""}">${p.revealed === "spy" ? "spy" : p.revealed === "imp" ? "impostor" : MODE() === "spy" ? "not a spy" : "not impostor"}</span>` : ""}${p.online === false ? ' <span class="sub">· offline</span>' : ""}</span>
    <span class="pt">${p.score || 0}</span></li>`).join("")}</ol></section>`;
}
function rules() {
  return `<details class="panel rules"><summary><h3>How to play</h3></summary><ol>
    ${MODE() === "mix" ? `<li>Most players share a secret word. The impostor${S().imps > 1 ? "s" : ""} got a close but different one (like <i>Coffee</i> and <i>Tea</i>) and aren't told. The spy${SPIES() > 1 ? "s" : ""} got <b>no word</b>, just the category, and know it.</li>
    <li>A spy never speaks first. If a spy is voted out, they get <b>one guess</b> at the word: right, and impostors and spies win together!</li>`
    : MODE() === "spy" ? `<li>Everyone gets the same secret word on their phone, except the spies: they get <b>no word</b>, just the category, and know they are spies.</li>
    <li>Spies must work out the word from the others' clues and bluff a clue that fits. A spy never speaks first.</li>
    <li>If a spy is voted out, they get <b>one guess</b> at the word. A right guess and the spies steal the win!</li>`
    : `<li>Everyone gets a secret word on their phone. Most players share the same word. The impostor${S().imps > 1 ? "s" : ""} got a different but close one (like <i>Coffee</i> and <i>Tea</i>).</li>
    <li>${MODE() === "told" ? "Impostors are told they are the impostor." : "Nobody is told if they are the impostor. You only find out from the others' clues!"}</li>`}
    <li>In turn, each player says <b>one word or a short clue</b> about their word, out loud. Not too obvious (or the impostor catches on), not too vague (or you look suspicious).</li>
    <li>After a round of clues, everyone votes on their phone for who they think is the impostor. The most voted player is out and we see if they were the impostor. A tie means nobody is out.</li>
    <li>Then another round of clues, then another vote, until all the impostors are out (<b>everyone else wins, +${POINTS.civ} point each</b>) or there are as many impostors as other players left (<b>impostors win, +${POINTS.imp} points each</b>).</li></ol></details>`;
}
function hostSettings() {
  const s = S(), n = players().length;
  return `<div class="row"><div><label for="ni">Impostors</label><select id="ni" data-a="set">${[1, 2, 3, 4].map(v => `<option ${v === s.imps ? "selected" : ""}>${v}</option>`).join("")}</select></div>
    ${MODE() === "mix" ? `<div><label for="ns">Spies</label><select id="ns" data-a="set">${[1, 2, 3].map(v => `<option ${v === SPIES() ? "selected" : ""}>${v}</option>`).join("")}</select></div>` : ""}
    </div><div class="row"><div><label for="ct">Words</label><select id="ct" data-a="set"><option value="mixed">🎲 Mixed</option>${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}" ${k === s.cat ? "selected" : ""}>${c.icon} ${c.name}</option>`).join("")}</select></div></div>
    <p class="hint">Suggested for ${n || "?"} players: ${MODE() === "mix" ? `${suggestImps(n) + 1} in all, for example ${plural(suggestImps(n), "impostor")} and 1 spy` : plural(suggestImps(n), "impostor")}</p>
    <label>What do impostors get?</label><div class="modes">${Object.entries(MODES).map(([k, l]) => `<button class="tog" data-a="mode" data-id="${k}" aria-pressed="${MODE() === k}">${l}</button>`).join("")}</div>
    <p class="hint">${MODE() === "mix" ? "Impostors get a close word and aren't told. Spies get no word, only the category, and one guess if voted out." : MODE() === "spy" ? "Spies get no word, only the category. If voted out, one guess at the word to steal the win." : MODE() === "told" ? "Impostors get a close word and know they're the impostor." : "Impostors get a close word and don't know they're the impostor."}</p>`;
}

// ---------- views ----------
const V = {
  join: () => `<div class="stage" style="max-width:520px;margin:0 auto">${shell(`${mask}${logo("One of you has a different word")}
    <form id="jf"><label for="nm">Your name</label><input id="nm" value="${esc(store.get(KEY("name")) || "")}" maxlength="16" autocomplete="nickname" required>
    <label for="cd">Room code (to join a friend)</label><input id="cd" value="${esc(QS.get("room") || "")}" placeholder="e.g. KFRT7" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;text-align:center">
    <div class="row" style="margin-top:14px"><button class="btn" type="submit" data-a="join">Join room</button><button class="btn ghost" type="button" data-a="create">Create a room</button></div>
    ${err ? `<div class="err">${esc(err)}</div>` : ""}</form>`)}</div>`,

  lobby: () => {
    const ps = players(), n = ps.length, s = S();
    const problem = n < MIN_PLAYERS ? `Need at least ${MIN_PLAYERS} players` : ((s.imps || 1) + SPIES()) * 2 >= n ? "Too many impostors for this many players" : "";
    const link = location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
    return `<div class="stage two">${shell(`${logo("Waiting for players")}
      <label>Room code, share it</label><div class="code">${code}</div>${shareBlock(link)}
      <label>Players (${n} of ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.id === me ? "me" : ""} ${p.online === false ? "off" : ""}">${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${isHost() && p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">×</button>` : ""}</span>`).join("")}</div>
      ${isHost() ? `${hostSettings()}<button class="btn green" data-a="start" style="width:100%;margin-top:14px" ${problem ? "disabled" : ""}>Deal the words</button>${problem ? `<p class="hint">${problem}</p>` : ""}`
        : `<p class="hint">${esc(nameOf(pub.host))} will start the game · ${plural(s.imps || 1, "impostor")}${SPIES() ? ` + ${plural(SPIES(), "spy")}` : ""} · ${s.cat && s.cat !== "mixed" ? CATEGORIES[s.cat].name : "mixed words"} · ${MODES[MODE()]}</p>`}`)}
      <div style="display:grid;gap:20px">${rules()}${players().some(p => p.score) ? board("Scores") : ""}</div></div>`;
  },

  clues: () => {
    const o = order(), t = pub.turn ?? 0, done = t >= o.length, sp = speaker();
    let main;
    if (!amAlive()) main = `<p class="deadnote">You're out 👻 Watch and listen, no hints!</p>`;
    else if (done) main = `<div class="wait"><div class="big">Everyone has spoken</div><p>${isHost() ? "Another round of clues, or time to vote?" : `Waiting for ${esc(nameOf(pub.host))} to open the vote`}</p></div>`;
    else if (sp === me) main = `<div class="wait"><div class="big">Your turn! 🎤</div><p>Say one word or a short clue about your word, out loud.</p><button class="btn green big" data-a="spoke">I'm done</button></div>`;
    else main = `<div class="wait"><div class="big">${esc(nameOf(sp))} is talking</div><p>Listen carefully. Does their clue fit your word?</p></div>`;
    return `<div class="stage two">${shell(`${logo(`Round ${pub.round} · clues ${pub.clueRound > 1 ? `(again, ×${pub.clueRound})` : ""}`)}${pub.cat ? `<p class="catline">Category: <b>${esc(pub.cat)}</b></p>` : ""}${main}
      <ol class="order">${o.map((id, k) => `<li class="${k < t ? "done" : k === t ? "now" : ""}">${esc(nameOf(id))}${id === me ? " (you)" : ""}</li>`).join("")}</ol>
      ${isHost() ? `<div class="row" style="margin-top:12px">${done ? `<button class="btn ghost" data-a="moreclues">Another round of clues</button><button class="btn" data-a="vote">Start the vote</button>` : `<button class="btn ghost" data-a="spoke">Skip ${esc(nameOf(sp))}</button><button class="btn ghost" data-a="vote">Vote now</button>`}</div>` : ""}
      ${amAlive() ? wordCard() : ""}`)}${board(`Round ${pub.round} · scores`)}</div>`;
  },

  vote: () => {
    const al = alive(), votes = pub.votes || {}, mine = votes[me], voted = al.filter(p => votes[p.id]).length;
    return `<div class="stage two">${shell(`${logo(`Round ${pub.round} · vote`)}
      ${amAlive() ? `<p class="who">Who is the impostor?</p><div class="chips">${al.filter(p => p.id !== me).map(p => `<button class="chip ${mine === p.id ? "on" : ""}" data-a="cast" data-id="${p.id}">${esc(p.name)}</button>`).join("")}</div>
        <p class="hint">${mine ? `You voted for <b>${esc(nameOf(mine))}</b>. Tap again to change.` : "Votes stay secret until everyone has voted."}</p>` : `<p class="deadnote">You're out 👻 You don't vote.</p>`}
      <div class="meter"><i style="width:${voted / Math.max(1, al.length) * 100}%"></i></div><p class="hint">${voted} of ${al.length} voted</p>
      ${isHost() ? `<button class="btn ghost" data-a="close" style="width:100%;margin-top:10px">Close the vote now</button>` : ""}
      ${amAlive() ? wordCard() : ""}`)}${board(`Round ${pub.round} · scores`)}</div>`;
  },

  reveal: () => {
    const r = pub.result || {};
    const tally = Object.entries(r.tally || {}).sort((a, b) => b[1] - a[1]);
    return `<div class="stage two">${shell(`${logo(`Round ${pub.round} · result`)}<div class="wait">
      ${r.out ? `<div class="big">${esc(nameOf(r.out))} is out…</div><div class="verdict ${r.imp ? "imp" : ""}">${r.spy ? "🎯 …and was a spy!" : r.imp ? "🎯 …and was an impostor!" : "😬 …and was NOT an impostor"}</div>`
        : `<div class="big">It's a tie!</div><p>Nobody is out this time.</p>`}
      ${tally.length ? `<ul class="tally">${tally.map(([id, c]) => `<li><span>${esc(nameOf(id))}</span><b>${plural(c, "vote")}</b></li>`).join("")}</ul>` : ""}
      ${isHost() ? `<button class="btn green" data-a="moreclues" style="width:100%;margin-top:14px">Next round of clues</button>` : `<p class="hint">Waiting for ${esc(nameOf(pub.host))} to continue</p>`}</div>`)}${board(`Round ${pub.round} · scores`)}</div>`;
  },

  guess: () => {
    const g = pub.guess || {}, mine = g.by === me, r = pub.result || {};
    let body;
    if (g.text == null) body = mine
      ? `<div class="big">You're caught! 🕵️</div><p>One guess at the secret word. Get it right and the spies win.</p>
         <form id="gf"><input id="gw" maxlength="40" autocomplete="off" placeholder="The secret word is…" required><button class="btn green big" type="submit" data-a="guess" style="margin-top:10px">Guess</button></form>`
      : `<div class="big">${esc(nameOf(g.by))} was a spy!</div><p>They get one guess at the secret word… 🤞</p>`;
    else body = `<div class="big">${esc(nameOf(g.by))} guesses:</div><div class="verdict">“${esc(g.text)}”</div>
      ${isHost() ? `<p>The word was <b>${esc(mst?.civWord)}</b>${norm(g.text) === norm(mst?.civWord) ? " · looks like a match ✓" : ""}</p><div class="row"><button class="btn green" data-a="judge" data-id="1">Right, spies win</button><button class="btn ghost" data-a="judge" data-id="0">Wrong</button></div>`
        : `<p>Waiting for ${esc(nameOf(pub.host))} to check it…</p>`}`;
    return `<div class="stage two">${shell(`${logo(`Round ${pub.round} · last chance`)}<div class="wait">${body}
      ${isHost() && g.text == null && !mine ? `<button class="btn ghost" data-a="judge" data-id="0" style="width:100%;margin-top:14px">They gave up / no guess</button>` : ""}</div>`)}${board(`Round ${pub.round} · scores`)}</div>`;
  },

  over: () => {
    const e = pub.end || {}, imps = toArr(e.imps), sps = toArr(e.spies), mix = sps.length && sps.length < imps.length;
    const who = mix ? "Impostors & spies" : e.spy ? (imps.length > 1 ? "Spies" : "Spy") : imps.length > 1 ? "Impostors" : "Impostor";
    return `<div class="stage two">${shell(`${logo(`Round ${pub.round} · over`)}<div class="wait"><div class="crown">${e.winner === "imp" ? "🕵️" : "🎉"}</div>
      <div class="big">${e.winner === "imp" ? mix ? "Impostors & spies win!" : (e.spy ? (imps.length > 1 ? "The spies win!" : "The spy wins!") : imps.length > 1 ? "The impostors win!" : "The impostor wins!") : "Everyone else wins!"}</div>
      <p>${who}: <b>${imps.map(id => esc(nameOf(id)) + (mix && sps.includes(id) ? " (spy)" : "")).join(", ")}</b> · ${e.winner === "imp" ? `+${POINTS.imp} points${imps.length > 1 ? " each" : ""}` : `+${POINTS.civ} point for everyone else`}</p>
      <div class="pair ${mix ? "three" : ""}"><div><small>Most players had</small><b>${esc(e.civWord)}</b></div>${mix
        ? `<div class="imp"><small>Impostors had</small><b>${esc(e.impWord)}</b></div><div class="imp"><small>Spies had</small><b>No word</b></div>`
        : `<div class="imp"><small>${who} had</small><b>${e.impWord ? esc(e.impWord) : "No word"}</b></div>`}</div>
      ${e.guess ? `<p class="hint">${esc(nameOf(e.guess.by))} guessed “${esc(e.guess.text || "…")}” ${e.guess.ok ? "✓ and stole the win!" : "✗"}</p>` : ""}
      ${isHost() ? `<div class="row" style="margin-top:14px"><button class="btn green" data-a="start">Next round, new words</button><button class="btn ghost" data-a="lobby">Change settings</button></div>` : `<p class="hint">${esc(nameOf(pub.host))} can start the next round</p>`}</div>`)}
      ${board("Scores")}</div>`;
  },
};

function render() {
  const inRoom = code && pub && pub.players?.[me];
  let view = !inRoom ? "join" : pub.status;
  // Players who joined mid-round wait in the lobby view until the next deal.
  if (inRoom && view !== "lobby" && view !== "over" && !pub.players[me].inRound) view = "spectate";
  top.innerHTML = view === "join" ? "" : `<span>Room <b>${code}</b> · ${esc(nameOf(me))}</span><button data-a="leave">Leave</button>`;
  document.body.dataset.phase = view;
  const typed = document.getElementById("gw")?.value, focused = document.activeElement?.id === "gw";
  const html = view === "spectate" ? `<div class="stage two">${shell(`${logo("Round in progress")}<div class="wait"><div class="big">You'll join next round</div><p>Watch and enjoy, you're in from the next deal.</p></div>`)}${board("Scores")}</div>` : (V[view] || V.join)();
  if (app.dataset.html !== html) {
    app.dataset.html = html; app.innerHTML = html;
    const g = document.getElementById("gw");
    if (g && typed) { g.value = typed; if (focused) g.focus(); }
  }
  if (isHost() && pub?.status === "vote") autoClose();
}

// ---------- actions ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");
const up = ch => {
  if (LOCAL) { const ks = Object.keys(ch); ks.forEach(k => ks.forEach(o => { if (o !== k && o.startsWith(k + "/")) throw new Error(`overlapping paths: ${k} / ${o}`); })); }
  return db.update(`impostor/${code}`, ch);
};
let closing = false;
function autoClose() {
  const al = alive(), votes = pub.votes || {};
  if (closing || !al.length || !al.every(p => votes[p.id])) return;
  closing = true;
  Promise.resolve(A.close()).catch(e => { console.error(e); toast("That didn't work. Check your connection."); }).finally(() => setTimeout(() => { closing = false; }, 800));
}

async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`impostor/${c}/pub`);
  if (!room) { err = "No room with that code. Check it."; render(); return; }
  const mine = room.players?.[me];
  if (!mine && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = `This room is full (${MAX_PLAYERS} players max).`; render(); return; }
  await db.update(`impostor/${c}/pub/players/${me}`, mine ? { name, online: true } : { name, score: 0, online: true, joinedAt: NOW });
  db.onLeave(`impostor/${c}/pub/players/${me}/online`, false);
  listen(c);
}
function listen(c) {
  unsub.forEach(u => u && u()); unsub = [];
  code = c; err = ""; store.set(KEY("room"), c);
  history.replaceState(null, "", location.pathname + (LOCAL ? "?local=1" : ""));
  unsub.push(db.watch(`impostor/${c}/pub`, v => {
    const prev = pub; pub = v;
    if (!v) { leave("The room was closed."); return; }
    if (prev?.players?.[me] && !v.players?.[me]) { leave("You were removed from the room."); return; }
    if (v.players?.[me]?.online === false) db.update(`impostor/${c}/pub/players/${me}`, { online: true });
    if (prev && v.status === "clues" && speaker() === me && (prev.turn !== v.turn || prev.status !== "clues")) buzz();
    render();
  }));
  unsub.push(db.watch(`impostor/${c}/secret/${me}`, v => { sec = v; render(); }));
  // master/ (who the impostors are, both words) is readable only by the host; see database.rules.json
  unsub.push(db.watch(`impostor/${c}/master`, v => { mst = v; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me] && !isHost()) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; sec = null; mst = null; err = msg; store.set(KEY("room"), null); render();
}

function pickPair() {
  const cat = S().cat && CATEGORIES[S().cat] ? S().cat : shuffle(Object.keys(CATEGORIES))[0];
  const used = new Set(Object.keys(pub.used || {}));
  let pool = CATEGORIES[cat].pairs.map((_, i) => i).filter(i => !used.has(`${cat}_${i}`)), reset = false;
  if (!pool.length) { pool = CATEGORIES[cat].pairs.map((_, i) => i); reset = true; }
  const i = pool[Math.floor(Math.random() * pool.length)];
  const [a, b] = shuffle(CATEGORIES[cat].pairs[i]);
  return { civ: a, imp: b, key: `${cat}_${i}`, reset, catName: `${CATEGORIES[cat].icon} ${CATEGORIES[cat].name}` };
}
// A spy never opens a round of clues.
function speakOrder(ids, spies) {
  if (ids.every(id => spies[id])) return ids;
  const i = ids.findIndex(id => !spies[id]);
  return [...ids.slice(i), ...ids.slice(0, i)];
}
function endCh(ch, win, extra = {}) {
  ch["pub/status"] = "over";
  ch["pub/end"] = { winner: win, imps: Object.keys(mst.imps), civWord: mst.civWord, impWord: mst.impWord || null, spies: Object.keys(spiesOf(mst)), spy: MODE() === "spy", ...extra };
  inRound().forEach(p => { if (!!mst.imps[p.id] === (win === "imp")) ch[`pub/players/${p.id}/score`] = INC(win === "imp" ? POINTS.imp : POINTS.civ); });
}
// After someone is out: everyone else wins when no impostor is left; impostors win when they are as many as the others.
function outcome(outId) {
  const imps = mst.imps || {}, left = alive().filter(p => p.id !== outId);
  const ni = left.filter(p => imps[p.id]).length;
  return ni === 0 ? "civ" : ni >= left.length - ni ? "imp" : null;
}

// QR code + share button for the room link, so people join by scanning a phone.
function qrSvg(url) { try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag(5, 0); } catch { return ""; } }
const shareBlock = url => `<div class="qrbox"><div class="qr">${qrSvg(url)}</div><small>Scan to join</small>
  <button class="btn ghost" type="button" data-a="share" data-id="${esc(url)}">📲 Share the link</button></div><p class="hint" style="overflow-wrap:anywhere;direction:ltr">${esc(url)}</p>`;
async function shareLink(url) {
  try { if (navigator.share) { await navigator.share({ url }); return; } } catch (e) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); toast("Link copied!"); } catch { prompt("", url); }
}

const A = {
  share(url) { return shareLink(url); },
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "Type your name first"; render(); return; }
    let c = newCode();
    while (await db.get(`impostor/${c}/pub/host`)) c = newCode();
    await db.update(`impostor/${c}`, { "pub/host": me, "pub/createdAt": NOW, "pub/status": "lobby", "pub/round": 0, "pub/settings": { imps: 1, cat: "mixed", mode: "classic" } });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "Type your name first"; render(); return; }
    if (!c) { err = "Type the room code, or create a room"; render(); return; }
    await enter(c, name);
  },
  set() {
    const ns = document.getElementById("ns");
    return db.update(R("pub/settings"), { imps: +document.getElementById("ni").value, cat: document.getElementById("ct").value, ...(ns ? { spies: +ns.value } : {}) });
  },
  mode(m) { return db.update(R("pub/settings"), { mode: m, tell: null }); },
  kick(id) { return db.update(R("pub/players"), { [id]: null }); },
  start() {
    const ps = players(), ids = shuffle(ps.map(p => p.id)), n = ids.length, k = Math.min(S().imps || 1, Math.ceil(n / 2) - 1);
    if (n < MIN_PLAYERS || k < 1) return;
    // Mixed: k impostors with the close word plus some spies, all within the cap.
    const sp = MODE() === "spy" ? k : Math.min(SPIES(), Math.max(0, Math.ceil(n / 2) - 1 - 1)), ki = MODE() === "spy" ? 0 : Math.max(1, Math.min(k, Math.ceil(n / 2) - 1 - sp));
    const pair = pickPair(), imps = Object.fromEntries(ids.slice(0, ki + sp).map(id => [id, true])), spies = Object.fromEntries(ids.slice(ki, ki + sp).map(id => [id, true])), spy = sp > 0;
    const ch = { "pub/status": "clues", "pub/round": (pub.round || 0) + 1, "pub/clueRound": 1, "pub/turn": 0, "pub/order": speakOrder(shuffle(ids), spies), "pub/votes": null, "pub/result": null, "pub/end": null, "pub/guess": null,
      "pub/cat": spy ? pair.catName : null, master: { imps, spies: spy ? spies : null, civWord: pair.civ, impWord: ki ? pair.imp : null } };
    if (pair.reset) ch["pub/used"] = { [pair.key]: true }; else ch[`pub/used/${pair.key}`] = true;
    ps.forEach(p => { ch[`pub/players/${p.id}/inRound`] = true; ch[`pub/players/${p.id}/alive`] = true; ch[`pub/players/${p.id}/revealed`] = null;
      ch[`secret/${p.id}`] = spies[p.id] ? { spy: true, imp: true } : { word: imps[p.id] ? pair.imp : pair.civ, imp: !!(imps[p.id] && MODE() === "told") }; });
    return up(ch);
  },
  spoke() {
    if (pub.status !== "clues" || (speaker() !== me && !isHost())) return;
    return db.update(R("pub"), { turn: (pub.turn || 0) + 1 });
  },
  moreclues() {
    const o = order(), start = Math.floor(Math.random() * o.length);
    return up({ "pub/status": "clues", "pub/turn": 0, "pub/clueRound": pub.status === "clues" ? (pub.clueRound || 1) + 1 : 1, "pub/order": speakOrder([...o.slice(start), ...o.slice(0, start)], spiesOf(mst)), "pub/votes": null, "pub/result": null });
  },
  vote() { return up({ "pub/status": "vote", "pub/votes": null }); },
  cast(id) {
    if (pub.status !== "vote" || !amAlive()) return;
    return db.update(R("pub/votes"), { [me]: pub.votes?.[me] === id ? null : id });
  },
  close() {
    if (pub.status !== "vote") return;
    const al = alive().map(p => p.id), votes = pub.votes || {}, tally = {};
    al.forEach(v => { const t = votes[v]; if (t && al.includes(t)) tally[t] = (tally[t] || 0) + 1; });
    const max = Math.max(0, ...Object.values(tally)), top = Object.keys(tally).filter(id => tally[id] === max);
    if (!max || top.length > 1) return up({ "pub/status": "reveal", "pub/result": { out: null, tally } });
    const out = top[0], imp = !!mst.imps?.[out], spy = !!spiesOf(mst)[out], win = outcome(out);
    const ch = { "pub/result": { out, imp, spy, tally }, [`pub/players/${out}/alive`]: false, [`pub/players/${out}/revealed`]: spy ? "spy" : imp ? "imp" : "civ" };
    // A caught spy gets one guess at the word before anything else happens.
    if (spy) { ch["pub/status"] = "guess"; ch["pub/guess"] = { by: out }; return up(ch); }
    if (!win) { ch["pub/status"] = "reveal"; return up(ch); }
    endCh(ch, win);
    return up(ch);
  },
  guess() {
    const t = document.getElementById("gw")?.value.trim();
    if (!t || pub.status !== "guess" || pub.guess?.by !== me) return;
    return db.update(R("pub/guess"), { text: t });
  },
  judge(ok) {
    if (pub.status !== "guess") return;
    const g = pub.guess || {}, ch = {}, extra = { guess: { by: g.by, text: g.text || null, ok: ok === "1" } };
    if (ok === "1") { endCh(ch, "imp", extra); return up(ch); }
    const win = outcome(g.by);
    if (win) endCh(ch, win, extra); else ch["pub/status"] = "reveal";
    return up(ch);
  },
  lobby() { return up({ "pub/status": "lobby", "pub/votes": null, "pub/result": null }); },
  peek() { peek = !peek; clearTimeout(peekT); if (peek) peekT = setTimeout(() => { peek = false; render(); }, 6000); render(); },
  leave() { leave(); },
};
function buzz() { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(200); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.tagName === "SELECT" || b.disabled || (b.type === "submit" && b.form)) return;
  e.preventDefault();
  run(() => A[b.dataset.a]?.(b.dataset.id));
});
document.addEventListener("change", e => { if (e.target.dataset.a === "set") run(() => A.set()); });
document.addEventListener("submit", e => { e.preventDefault(); run(() => e.target.id === "gf" ? A.guess() : A.join()); });

let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true; document.body.classList.add("busy");
  try { await fn(); }
  catch (e) { console.error(e); toast(/permission|denied/i.test(String(e?.code || e?.message)) ? "The database refused this. The site owner needs to publish the updated Firebase rules (database.rules.json)." : "That didn't work. Check your connection and try again."); }
  finally { busy = false; document.body.classList.remove("busy"); }
}
function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "alert"); document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 9000);
}

(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = shell(`${logo("Can't connect")}<p class="hint">Check your internet connection and try again.</p>`); return; }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) try {
    const room = await db.get(`impostor/${saved}/pub`);
    if (room?.players?.[me]) { await db.update(`impostor/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`impostor/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  } catch (e) { console.error(e); store.set(KEY("room"), null); }
  render();
})();
