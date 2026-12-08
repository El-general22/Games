// Mole Hunt: a pass-the-phone word game. One phone, no accounts, no internet needed once loaded.
// Agents share a word, moles get a close one without knowing, the ghost gets no word at all.
import { CATEGORIES } from "../impostor/words.js";

const KEY = "mole-hunt";
const MIN = 3, MAX = 20;
const POINTS = { agent: 2, mole: 5, ghost: 6 };
const ROLE = { agent: "an Agent", mole: "a Mole", ghost: "the Ghost" };
const app = document.getElementById("app");

const fresh = () => ({ players: [], settings: { moles: 1, ghosts: 1, cat: "mixed", hint: true }, used: [], game: null, view: null });
let st;
try { st = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { st = fresh(); }
// Never reopen on someone's secret card after a reload.
if (st.game) st.game.show = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// Loose match for the ghost's guess: case, accents, spaces, "a/the" and plural s don't matter.
const norm = w => String(w || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/^(a|an|the)\s+/, "").replace(/[^a-z0-9]/g, "").replace(/s+$/, "");
const names = () => st.players.map(p => p.name);
const G = () => st.game;
const alive = () => G().order.filter(n => !G().out.includes(n));
const infiltrators = list => list.filter(n => G().roles[n] !== "agent");
const suggest = n => ({ moles: n <= 6 ? 1 : n <= 11 ? 2 : 3, ghosts: n >= 5 ? 1 : 0 });
const problem = () => {
  const n = st.players.length, s = st.settings, bad = s.moles + s.ghosts;
  if (n < MIN) return `Add at least ${MIN} players`;
  if (!bad) return "Pick at least one mole or ghost";
  if (bad * 2 >= n) return "Too many moles and ghosts for this many players";
  return "";
};

function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

function pickPair() {
  const cats = st.settings.cat === "mixed" ? Object.keys(CATEGORIES) : [st.settings.cat];
  let pool = cats.flatMap(c => CATEGORIES[c].pairs.map((p, i) => ({ c, i, p })));
  let left = pool.filter(x => !st.used.includes(`${x.c}_${x.i}`));
  if (!left.length) { st.used = st.used.filter(k => !pool.some(x => `${x.c}_${x.i}` === k)); left = pool; }
  const x = left[Math.floor(Math.random() * left.length)];
  st.used.push(`${x.c}_${x.i}`);
  const [a, b] = Math.random() < .5 ? x.p : [x.p[1], x.p[0]];
  return { agent: a, mole: b, cat: `${CATEGORIES[x.c].icon} ${CATEGORIES[x.c].name}` };
}

// Nobody without a real word opens a round: the ghost always hears a clue first.
function speakOrder(list) {
  const o = shuffle(list), i = o.findIndex(n => G().roles[n] !== "ghost");
  return i < 0 ? o : [...o.slice(i), ...o.slice(0, i)];
}

function deal() {
  const ns = shuffle(names()), s = st.settings, pair = pickPair(), roles = {};
  ns.forEach((n, i) => roles[n] = i < s.moles ? "mole" : i < s.moles + s.ghosts ? "ghost" : "agent");
  st.game = { roles, ...pair, order: names(), out: [], round: 1, dealt: 0, show: false, clue: [], guess: null, last: null, winner: null };
  st.game.clue = speakOrder(names());
  st.view = "deal";
}

// Who wins, if anyone, once someone is out.
function check() {
  const al = alive(), bad = infiltrators(al).length;
  if (!bad) return "agent";
  if (bad >= al.length - bad) return "bad";
  return null;
}

function finish(winner) {
  const g = G(); g.winner = winner;
  st.players.forEach(p => {
    const r = g.roles[p.name];
    if (winner === "agent" ? r === "agent" : winner === "ghost" ? r === "ghost" && p.name === g.guess?.by : r !== "agent") p.score = (p.score || 0) + POINTS[r];
  });
  st.view = "over";
}

const secretCard = n => {
  const g = G(), r = g.roles[n];
  if (r === "ghost") return `<div class="secret ghost"><small>${esc(n)}, you are</small><div class="w">the Ghost 👻</div>
    <p>You have <b>no word</b>. Listen to the others, work out their word, and give a clue that fits. If you're voted out, you get one guess at the word to win!</p>
    ${st.settings.hint ? `<p>Category: <b>${esc(g.cat)}</b></p>` : ""}</div>`;
  return `<div class="secret"><small>${esc(n)}, your word is</small><div class="w">${esc(g[r])}</div>
    <p>Most players share this word. A mole has a slightly different one, and might be you. Don't show anyone!</p></div>`;
};

function board(title, roles) {
  const g = G(), ps = [...st.players].sort((a, b) => (b.score || 0) - (a.score || 0));
  return `<div class="card"><h2>${title}</h2><ul class="board">${ps.map(p => {
    const out = g && g.out.includes(p.name), r = g?.roles[p.name];
    const tag = (roles || out) && r ? `<span class="tag ${r}">${r}</span>` : "";
    return `<li class="${out && !roles ? "out" : ""}"><span>${esc(p.name)}${tag}</span><b>${p.score || 0}</b></li>`;
  }).join("")}</ul></div>`;
}

const rules = () => `<div class="card"><details><summary>How to play</summary><ol>
  <li>Pass the phone around. Each player looks at their secret card alone.</li>
  <li>Most players are <b>Agents</b> and share a word. <b>Moles</b> got a close but different word (like <i>Coffee</i> and <i>Tea</i>) and <b>don't know</b> they're moles. The <b>Ghost</b> got no word at all, and knows it.</li>
  <li>In the order shown, everyone says one word or a short clue about their word, out loud. Too obvious helps the ghost; too vague looks suspicious.</li>
  <li>Then discuss and vote together (show of hands). Tap the player who's out: the phone reveals what they were.</li>
  <li>A ghost who is voted out gets <b>one guess</b> at the Agents' word. Right, and the ghost wins alone!</li>
  <li>Agents win when every mole and ghost is out (+${POINTS.agent} each). Moles and ghosts win together when they are as many as the agents left (+${POINTS.mole} per mole, +${POINTS.ghost} per ghost).</li></ol></details></div>`;

const V = {
  setup() {
    const s = st.settings, n = st.players.length, sg = suggest(n), p = problem();
    return `<div class="card"><h1 class="logo">Mole Hunt</h1><p class="sub">One phone, passed around the table</p>
      <label for="nm">Players (${n} of ${MAX})</label>
      <form class="add" id="addf"><input id="nm" maxlength="16" placeholder="Add a name" autocomplete="off" ${n >= MAX ? "disabled" : ""}><button class="btn small" type="submit" ${n >= MAX ? "disabled" : ""}>Add</button></form>
      <div class="names">${st.players.map((pl, i) => `<span>${esc(pl.name)}<button data-a="del" data-i="${i}" aria-label="Remove ${esc(pl.name)}">×</button></span>`).join("")}</div>
      <div class="row"><div><label for="mo">Moles</label><select id="mo" data-a="set">${[0, 1, 2, 3, 4].map(v => `<option ${v === s.moles ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div><label for="gh">Ghosts</label><select id="gh" data-a="set">${[0, 1, 2].map(v => `<option ${v === s.ghosts ? "selected" : ""}>${v}</option>`).join("")}</select></div></div>
      ${n >= MIN ? `<p class="hint">Suggested for ${n} players: ${plural(sg.moles, "mole")}${sg.ghosts ? ", 1 ghost" : ", no ghost"}</p>` : ""}
      <label for="ct">Words</label><select id="ct" data-a="set"><option value="mixed">🎲 Mixed</option>${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}" ${k === s.cat ? "selected" : ""}>${c.icon} ${c.name}</option>`).join("")}</select>
      <label class="check"><input type="checkbox" id="hn" data-a="set" ${s.hint ? "checked" : ""}> The ghost sees the category</label>
      <button class="btn" data-a="start" ${p ? "disabled" : ""}>Deal the cards</button>${p ? `<p class="hint">${p}</p>` : ""}
      ${st.players.some(pl => pl.score) ? `<button class="btn ghost" data-a="resetScores">Reset scores</button>` : ""}</div>
      ${rules()}${st.players.some(pl => pl.score) ? board("Scores") : ""}`;
  },

  deal() {
    const g = G(), n = g.order[g.dealt];
    if (!g.show) return `<div class="card pass"><p class="sub">Card ${g.dealt + 1} of ${g.order.length}</p><p>Pass the phone to</p><div class="who">${esc(n)}</div>
      <p class="hint">Nobody else looks!</p><button class="btn" data-a="show">I'm ${esc(n)}, show me</button></div>`;
    return `<div class="card">${secretCard(n)}<button class="btn green" data-a="hide">Got it, hide my card</button></div>`;
  },

  clues() {
    const g = G();
    return `<div class="card"><h1 class="logo">Mole Hunt</h1><p class="sub">Round ${g.round} · clues</p>
      <h2>Speaking order</h2><p class="hint" style="text-align:start;margin:0">Each player says one word or a short clue, out loud.</p>
      <ol class="order">${g.clue.filter(n => !g.out.includes(n)).map(n => `<li>${esc(n)}</li>`).join("")}</ol>
      <button class="btn" data-a="toVote">Everyone has spoken: vote</button>
      <button class="btn ghost" data-a="again">Another round of clues first</button>
      <button class="btn ghost" data-a="forgot">Someone forgot their word</button></div>${board(`Round ${g.round} · scores`)}`;
  },

  forgot() {
    return `<div class="card"><h2>Who needs to look again?</h2><div class="pick">${alive().map(n => `<button data-a="peek" data-n="${esc(n)}">${esc(n)}</button>`).join("")}</div>
      <button class="btn ghost" data-a="backClues">Back</button></div>`;
  },

  peek() {
    const g = G(), n = g.peek;
    if (!g.show) return `<div class="card pass"><p>Pass the phone to</p><div class="who">${esc(n)}</div><button class="btn" data-a="show">I'm ${esc(n)}, show me</button></div>`;
    return `<div class="card">${secretCard(n)}<button class="btn green" data-a="backClues">Got it, hide my card</button></div>`;
  },

  vote() {
    return `<div class="card"><h1 class="logo">Mole Hunt</h1><p class="sub">Round ${G().round} · vote</p>
      <h2>Who's out?</h2><p class="hint" style="text-align:start;margin:0">Discuss, vote with a show of hands, then tap the player with the most votes. A tie? Talk it out and vote again.</p>
      <div class="pick">${alive().map(n => `<button data-a="pickOut" data-n="${esc(n)}">${esc(n)}</button>`).join("")}</div>
      <button class="btn ghost" data-a="backClues">Back to clues</button></div>`;
  },

  confirm() {
    const n = G().pending;
    return `<div class="card pass"><p>Vote out</p><div class="who">${esc(n)}</div><p>and reveal what they were?</p>
      <button class="btn" data-a="eliminate">Yes, reveal</button><button class="btn ghost" data-a="toVote">Cancel</button></div>`;
  },

  out() {
    const g = G(), n = g.last, r = g.roles[n];
    let body = `<div class="emoji">${r === "agent" ? "😬" : r === "mole" ? "🎯" : "👻"}</div><div class="big">${esc(n)} was ${ROLE[r]}!</div>
      <div class="verdict ${r}">${r === "agent" ? "Oops, an innocent agent." : r === "mole" ? "Caught a mole! (Words are revealed at the end.)" : "Caught the ghost!"}</div>`;
    if (r === "ghost" && !g.guess) body += `<form id="gf"><label for="gw">${esc(n)}, one guess at the Agents' word:</label><input id="gw" maxlength="40" autocomplete="off" required placeholder="The word is…">
      <button class="btn" type="submit">Guess</button></form><button class="btn ghost" data-a="noGuess">No guess</button>`;
    else if (r === "ghost" && g.guess && g.guess.ok == null) body += `<p class="big" style="font-size:20px">“${esc(g.guess.text)}”</p><p style="text-align:center">Agents: is that your word, or close enough? Answer with a nod, <b>don't say the word</b>.</p>
      <div class="row"><button class="btn green" data-a="judge" data-ok="1">Count it</button><button class="btn ghost" data-a="judge" data-ok="0">Wrong</button></div>`;
    else {
      if (r === "ghost") body += `<p class="hint">Guessed “${esc(g.guess.text || "nothing")}”: wrong. The game goes on!</p>`;
      body += `<button class="btn" data-a="next">Next round of clues</button>`;
    }
    return `<div class="card">${body}</div>${board(`Round ${g.round} · scores`)}`;
  },

  over() {
    const g = G(), w = g.winner, ghost = names().filter(n => g.roles[n] === "ghost"), moles = names().filter(n => g.roles[n] === "mole");
    const title = w === "agent" ? "The Agents win!" : w === "ghost" ? `${esc(g.guess.by)} the Ghost wins!` : moles.length && ghost.length ? "Moles & ghosts win!" : moles.length ? (moles.length > 1 ? "The moles win!" : "The mole wins!") : "The ghost wins!";
    return `<div class="card"><div class="emoji">${w === "agent" ? "🎉" : w === "ghost" ? "👻" : "🕳️"}</div><div class="big">${title}</div>
      ${w === "ghost" ? `<p style="text-align:center">They guessed “${esc(g.guess.text)}” ✓</p>` : ""}
      <div class="words"><div class="agent"><small>Agents had</small><b>${esc(g.agent)}</b></div>
        ${moles.length ? `<div class="mole"><small>${moles.map(esc).join(", ")} (${moles.length > 1 ? "moles" : "mole"}) had</small><b>${esc(g.mole)}</b></div>` : ""}
        ${ghost.length ? `<div class="ghost"><small>${ghost.map(esc).join(", ")} (${ghost.length > 1 ? "ghosts" : "ghost"}) had</small><b>No word</b></div>` : ""}</div>
      <button class="btn" data-a="start">Play again, new words</button><button class="btn ghost" data-a="toSetup">Change players or settings</button></div>
      ${board("Scores", true)}`;
  },
};

function render() {
  if (!G() && st.view !== "setup") st.view = "setup";
  const typed = document.getElementById("gw")?.value || document.getElementById("nm")?.value || "";
  app.innerHTML = (V[st.view] || V.setup)() + (st.view === "setup" ? "" : `<p class="links"><a href="#" data-a="quit">Quit this game</a></p>`);
  const inp = document.getElementById("gw") || document.getElementById("nm");
  if (inp && typed && !inp.disabled) inp.value = typed;
  save();
}

const A = {
  set() {
    const s = st.settings;
    s.moles = +document.getElementById("mo").value; s.ghosts = +document.getElementById("gh").value;
    s.cat = document.getElementById("ct").value; s.hint = document.getElementById("hn").checked;
  },
  add() {
    const el = document.getElementById("nm"), n = el.value.trim().replace(/\s+/g, " ");
    if (!n) return;
    if (st.players.length >= MAX) return toast(`${MAX} players max`);
    if (names().some(x => x.toLowerCase() === n.toLowerCase())) return toast("That name is already in");
    st.players.push({ name: n, score: 0 }); el.value = "";
    // A suggestion that follows the group size, until the host picks something themselves.
    const sg = suggest(st.players.length); if (!st.settings.touched) { st.settings.moles = sg.moles; st.settings.ghosts = sg.ghosts; }
    render(); document.getElementById("nm")?.focus();
    return true;
  },
  del(el) { st.players.splice(+el.dataset.i, 1); },
  resetScores() { if (confirm("Reset everyone's score to 0?")) st.players.forEach(p => p.score = 0); },
  start() { if (problem()) return toast(problem()); deal(); },
  show() { G().show = true; },
  hide() { const g = G(); g.show = false; g.dealt++; if (g.dealt >= g.order.length) st.view = "clues"; },
  again() { const g = G(); g.round++; g.clue = speakOrder(alive()); window.scrollTo(0, 0); },
  forgot() { st.view = "forgot"; },
  peek(el) { const g = G(); g.peek = el.dataset.n; g.show = false; st.view = "peek"; },
  backClues() { G().show = false; st.view = "clues"; },
  toVote() { st.view = "vote"; },
  pickOut(el) { G().pending = el.dataset.n; st.view = "confirm"; },
  eliminate() {
    const g = G(), n = g.pending; if (!n || g.out.includes(n)) return;
    g.out.push(n); g.last = n; g.pending = null; g.guess = null; st.view = "out";
    if (g.roles[n] !== "ghost") { const w = check(); if (w) finish(w); }
  },
  guess() {
    const g = G(), t = document.getElementById("gw")?.value.trim(); if (!t) return;
    g.guess = { by: g.last, text: t, ok: norm(t) === norm(g.agent) ? true : null };
    if (g.guess.ok) finish("ghost");
  },
  noGuess() { const g = G(); g.guess = { by: g.last, text: "", ok: false }; A.afterGhost(); },
  judge(el) {
    const g = G(); g.guess.ok = el.dataset.ok === "1";
    if (g.guess.ok) finish("ghost"); else A.afterGhost();
  },
  afterGhost() { const w = check(); if (w) finish(w); },
  next() { const g = G(); g.round++; g.clue = speakOrder(alive()); st.view = "clues"; },
  toSetup() { st.game = null; st.view = "setup"; },
  quit() { if (confirm("Quit this game? Scores from finished games are kept.")) { st.game = null; st.view = "setup"; } },
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-a]"); if (!el || el.tagName === "SELECT" || el.type === "checkbox") return;
  e.preventDefault();
  const a = el.dataset.a; if (!A[a]) return;
  if (A[a](el) !== true) render();
});
document.addEventListener("change", e => {
  if (e.target.dataset.a !== "set") return;
  if (e.target.id === "mo" || e.target.id === "gh") st.settings.touched = true;
  A.set(); render();
});
document.addEventListener("submit", e => {
  e.preventDefault();
  if (e.target.id === "addf") A.add(); else if (e.target.id === "gf") { A.guess(); render(); }
});

render();
