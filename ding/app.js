// Ding It! A picture-word puzzle (rebus) shows up on every screen; players hit the bell on their phone
// when they think they have it. The first to ding says the answer out loud and the quizmaster judges.
// The quizmaster (room creator) sees the answer and does not play. ?screen=CODE opens a big-screen view for a TV.
// The Firebase node keeps the name "patate" (from an earlier game) so the published rules apply unchanged.
import qrcode from "../bedoun-kalam/qrcode.js";
import { connect, NOW, INC } from "../bedoun-kalam/db.js";
import { COUNTRIES, BRANDS } from "./packs.js?v=20261226";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const SCREEN = (QS.get("screen") || "").toUpperCase();
const KEY = k => (LOCAL ? "dgl-" : "dg-") + k;
const MIN_PLAYERS = 2, MAX_PLAYERS = 12; // not counting the quizmaster
const ROUNDS = [10, 15, 20], TIMES = [30, 60, 90];

// ---------- puzzles ----------
// Each one is drawn with plain text and a few layout helpers (see .rb in style.css).
const O = (a, b) => `<span class="ov"><span>${a}</span><span>${b}</span></span>`;
const S = (c, t) => `<span class="${c}">${t}</span>`;
const V = t => S("vt", [...t].map(c => `<span>${c}</span>`).join(""));
const GROW = t => [...t].map((c, i, a) => `<span style="font-size:${(0.6 + i * 0.8 / (a.length - 1)).toFixed(2)}em">${c}</span>`).join("");
const PUZZLES = [
  { a: "Try to understand", h: `TRY ${O("STAND", "2")}` },
  { a: "I understand", h: O("STAND", "I") },
  { a: "Mind over matter", h: O("MIND", "MATTER") },
  { a: "Head over heels", h: O("HEAD", "HEELS") },
  { a: "Man overboard", h: O("MAN", "BOARD") },
  { a: "Six feet underground", h: O("GROUND", S("sm", "FEET FEET FEET<br>FEET FEET FEET")) },
  { a: "Backward glance", h: "ECNALG" },
  { a: "Long underwear", h: O("WEAR", "LONG") },
  { a: "Reading between the lines", h: S("lines", "READING") },
  { a: "Tricycle", h: "CYCLE CYCLE CYCLE" },
  { a: "History repeats itself", h: "HISTORY HISTORY HISTORY" },
  { a: "Life after death", h: "DEATH LIFE" },
  { a: "Feeling under the weather", h: O("WEATHER", "FEELING") },
  { a: "Go for it", h: "GO IT IT IT IT" },
  { a: "Growing pains", h: `<span>${GROW("PAINS")}</span>` },
  { a: "You're under arrest", h: O("ARREST", "YOU'RE") },
  { a: "Undercover agent", h: O("COVER", "AGENT") },
  { a: "Paradise", h: "DICE DICE" },
  { a: "Banana split", h: `BAN${S("gap", "")}ANA` },
  { a: "Just in case", h: S("box", "JUST") },
  { a: "Travel over the seven seas", h: O("TRAVEL", "C C C C C C C") },
  { a: "Somewhere over the rainbow", h: O("SOMEWHERE", "RAINBOW") },
  { a: "Excuse me", h: "XQQME" },
  { a: "Scrambled eggs", h: "GSGE" },
  { a: "One in a million", h: "MILL1ON" },
  { a: "Big business", h: S("huge", "BUSINESS") },
  { a: "Just between you and me", h: "YOU JUST ME" },
  { a: "Paradox", h: "DOC DOC" },
  { a: "Robin Hood", h: "HOROBOD" },
  { a: "Split level", h: `LE${S("gap", "")}VEL` },
  { a: "Time after time", h: "TIME TIME" },
  { a: "Sleeping on the job", h: O("SLEEPING", "JOB") },
  { a: "High chair", h: S("up", "CHAIR") },
  { a: "Back to back", h: "KCAB BACK" },
  { a: "He's beside himself", h: "HE'S HIMSELF" },
  { a: "Misunderstood", h: O("STOOD", "MIS") },
  { a: "Age before beauty", h: "AGE BEAUTY" },
  { a: "Think outside the box", h: `THINK ${S("box", "&emsp;&emsp;")}` },
  { a: "Eggs over easy", h: O("EGGS", "EASY") },
  { a: "Skating on thin ice", h: O("SKATING", S("thin", "ICE")) },
  { a: "Repeat after me", h: "ME REPEAT" },
  { a: "Downtown", h: V("TOWN") },
  { a: "Hole in one", h: "HO1LE" },
  { a: "Broken heart", h: `HE${S("gap", "")}ART` },
  { a: "Upside down", h: S("rot", "UPSIDE") },
  { a: "Three degrees below zero", h: O("0", S("sm", "B.A. &nbsp;M.A. &nbsp;PhD")) },
  { a: "Good afternoon", h: "NOON GOOD" },
  { a: "Lean on me", h: O("LEAN", "ME") },
  { a: "Double check", h: "CHECK CHECK" },
  { a: "Tea for two", h: "1 T 3 4 5" },
  { a: "Small world", h: S("tiny", "WORLD") },
  { a: "Once upon a time", h: O("ONCE", "TIME") },
  { a: "Pie in the sky", h: "SKPIEY" },
  { a: "Hand in hand", h: "HANHANDD" },
  { a: "Mixed feelings", h: "FLEESGIN" },
  { a: "Little by little", h: "LITTLE LITTLE" },
  { a: "Side by side", h: "SIDE SIDE" },
  { a: "Split personality", h: `PERSON${S("gap", "")}ALITY` },
  { a: "Bad spelling", h: "SPELNIG" },
  { a: "All in all", h: "AALLLL" },
  { a: "Three blind mice", h: "MCE MCE MCE" },
  { a: "Stand up", h: V("DNATS") },
  { a: "Water under the bridge", h: O("BRIDGE", "WATER") },
  { a: "Sitting on the fence", h: O("SITTING", "FENCE") },
  { a: "Pain in the neck", h: "NEPAINCK" },
  { a: "Hole in the wall", h: "WAHOLELL" },
  { a: "Search high and low", h: `${S("up", "SEARCH")} ${S("dn", "SEARCH")}` },
  { a: "Square meal", h: S("box", "MEAL") },
  { a: "Round of applause", h: S("circ", "APPLAUSE") },
  { a: "Circle of friends", h: S("circ", "FRIENDS") },
  { a: "Two peas in a pod", h: "POPEAPEAD" },
  { a: "Mother-in-law", h: "MOTLAWHER" },
  { a: "Ice cube", h: "<span>ICE<sup>3</sup></span>" },
  { a: "Fork in the road", h: "ROFORKAD" },
  { a: "Man in the moon", h: "MOMANON" },
  { a: "Gone with the wind", h: "WIGONEND" },
  { a: "A drop in the ocean", h: "OCDROPEAN" },
  { a: "Fall in love", h: "LOFALLVE" },
  { a: "Mixed nuts", h: "TUNS" },
  { a: "Wait a minute", h: S("tiny", "WAIT") },
  { a: "Tall story", h: S("tall", "STORY") },
  { a: "Wide awake", h: S("wide", "AWAKE") },
  { a: "Waterfall", h: V("WATER") },
  { a: "Upper class", h: S("up", "CLASS") },
  { a: "Lowlife", h: S("dn", "LIFE") },
  { a: "Sunrise", h: V("NUS") },
  { a: "Three little pigs", h: S("tiny", "PIG PIG PIG") },
  { a: "Tripod", h: "POD POD POD" },
  { a: "Triangle", h: "ANGLE ANGLE ANGLE" },
  { a: "Double trouble", h: "TROUBLE TROUBLE" },
  { a: "Unfinished business", h: "BUSINES" },
  { a: "Calm before the storm", h: "CALM STORM" },
  { a: "Broken promise", h: `PROM${S("gap", "")}ISE` },
  { a: "Eye for an eye", h: "I 4 I" },
  { a: "Forever", h: "4EVER" },
  { a: "Before you know it", h: "B4 U NO IT" },
  { a: "Too good to be true", h: "2 GOOD 2 B TRUE" },
  { a: "See you later", h: "C U L8R" },
  { a: "In between jobs", h: "JOB IN JOB" },
  { a: "World without end", h: "WORL" },
  { a: "Crossword", h: S("strike", "WORD") },
  { a: "No way", h: S("strike", "WAY") },
].map(p => ({ c: "gen", ...p }));

// Countries and brands: emoji and letters that sound out the name. No logos, only words and everyday emoji.
const C = (col, t) => `<span style="color:${col}">${t}</span>`;
PUZZLES.push(...[
  { a: "Turkey", h: "🦃" },
  { a: "Iceland", h: "🧊 LAND" },
  { a: "Chile", h: "🌶️" },
  { a: "Wales", h: "🐋 🐋" },
  { a: "Japan", h: "JA 🍳" },
  { a: "Iran", h: "I 🏃" },
  { a: "Norway", h: "🚫 WAY" },
  { a: "Togo", h: "2 GO" },
  { a: "Spain", h: "S 🤕" },
  { a: "Germany", h: "🦠 ANY" },
  { a: "Panama", h: "🍳 A MA" },
  { a: "Canada", h: "🥫 A DA" },
  { a: "Bahrain", h: "BAH 🌧️" },
  { a: "Ireland", h: "😠 LAND" },
  { a: "Holland", h: "🕳️ LAND" },
  { a: "Kuwait", h: "Q ⏳" },
  { a: "Oman", h: "O 👨" },
  { a: "Nepal", h: "🦵 PAL" },
  { a: "Thailand", h: "👔 LAND" },
  { a: "Taiwan", h: "👔 1" },
  { a: "Belgium", h: "🔔 GUM" },
  { a: "Ukraine", h: "U 🏗️" },
  { a: "Uganda", h: "U 🪿" },
  { a: "Haiti", h: "👋 🍵" },
  { a: "Sweden", h: "🍬 DEN" },
  { a: "Egypt", h: "🥚 YPT" },
  { a: "Cuba", h: "Q 🐑" },
  { a: "Tonga", h: "👅 A" },
  { a: "Brunei", h: "🍺 🐴" },
  { a: "Qatar", h: "🐱 TAR" },
  { a: "Malta", h: "MALT A" },
].map(p => ({ c: "country", ...p })), ...[
  { a: "Apple", h: "🍎" },
  { a: "Shell", h: "🐚" },
  { a: "Starbucks", h: "⭐ 🦌🦌" },
  { a: "Facebook", h: "😀 📖" },
  { a: "Snapchat", h: "🫰 💬" },
  { a: "YouTube", h: "U 🧪" },
  { a: "Microsoft", h: S("tiny", "SOFT") },
  { a: "Burger King", h: "🍔 👑" },
  { a: "Red Bull", h: C("#d61f26", "BULL") },
  { a: "Dove", h: "🕊️" },
  { a: "Firefox", h: "🔥 🦊" },
  { a: "Bluetooth", h: C("#1f5fd6", "TOOTH") },
  { a: "Windows", h: "🪟 🪟" },
  { a: "KitKat", h: "🧰 🐱" },
  { a: "Milky Way", h: "🥛 WAY" },
  { a: "Lego", h: "🦵 O" },
  { a: "WhatsApp", h: "❓ APP" },
  { a: "Subway", h: O("&nbsp;", "WAY") },
  { a: "Pizza Hut", h: "🍕 🛖" },
  { a: "Mango", h: "🥭" },
  { a: "Airbnb", h: "💨 🛏️ 🍳" },
  { a: "PayPal", h: "💸 👫" },
  { a: "Netflix", h: "🥅 🎬" },
  { a: "Monster", h: "👹" },
  { a: "BlackBerry", h: "⚫ 🫐" },
  { a: "Sprite", h: "🧚" },
  { a: "Orange", h: "🍊" },
  { a: "Galaxy", h: "🌌" },
  { a: "Carrefour", h: "🚗 4" },
  { a: "Mini", h: S("sm", "🚗") },
].map(p => ({ c: "brand", ...p })), ...COUNTRIES.map(p => ({ c: "country", ...p })), ...BRANDS.map(p => ({ c: "brand", ...p })));
const CATS = { gen: "💬 Sayings", country: "🌍 Countries", brand: "🏷️ Brands", mix: "🎲 Mix" };

// ---------- state ----------
let db, me;
let code = null, pub = null, mst = null, picks = null, myPick = null, err = "", unsub = [], deciding = false;
const app = document.getElementById("app"), top = document.getElementById("top");
const R = p => `patate/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
const players = () => Object.entries(pub?.players || {}).filter(([id]) => id !== pub.host).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const ranked = () => players().sort((a, b) => (b.score || 0) - (a.score || 0) || (a.joinedAt || 0) - (b.joinedAt || 0));
const nameOf = id => pub?.players?.[id]?.name || "?";
const puzzle = () => PUZZLES[pub?.pz] || PUZZLES[0];
const locked = () => pub?.locked || {};
const active = () => players().filter(p => p.online !== false && !locked()[p.id]);
const iDinged = () => myPick && myPick.g === pub?.game && myPick.q === pub?.q;
const cfg = () => ({ n: pub?.cfg?.n || 15, sec: pub?.cfg?.sec || 60, cat: CATS[pub?.cfg?.cat] ? pub.cfg.cat : "gen" });
const secsLeft = () => !pub || pub.reveal ? 0 : pub.buzz || pub.ends == null ? Math.ceil((pub.left || 0) / 1000) : Math.min(cfg().sec, Math.max(0, Math.ceil((pub.ends - db.now()) / 1000)));

// ---------- views ----------
const logo = sub => `<div class="logo">🔔 Ding It!<small>${sub}</small></div>`;
const board = (big = "") => `<div class="rb ${big}">${puzzle().h}</div>`;
const meta = () => `<div class="meta"><span>${CATS[puzzle().c]} · ${pub.q} of ${pub.n}</span>${pub.reveal ? "" : `<span class="timer" id="timer">${secsLeft()}</span>`}</div>`;
function scores(title = "Scores") {
  const rs = ranked();
  return `<section class="panel"><h3>${title}</h3><ul class="table">${rs.map((p, i) => `<li class="${p.id === me ? "me" : ""} ${pub.buzz === p.id ? "on" : ""}"><span class="r">${i + 1}</span>
    <span>${esc(p.name)}${p.id === me ? " (you)" : ""}${pub.buzz === p.id ? " 🔔" : ""}${pub.status === "play" && locked()[p.id] && !pub.reveal ? ' <span class="wait">· out this round</span>' : ""}${p.online === false ? ' <span class="wait">· offline</span>' : ""}</span>
    <span class="n">${p.score || 0}</span></li>`).join("") || `<li><span></span><span class="wait">No players yet</span><span></span></li>`}</ul></section>`;
}
function status() {
  if (pub.reveal) {
    return `<div class="answer"><small>${pub.got ? `${esc(nameOf(pub.got))} got it! +1` : "Nobody got it"}</small>${esc(puzzle().a)}</div>`;
  }
  if (pub.buzz) return `<div class="banner hot">🔔 ${pub.buzz === me ? "You dinged first! Say your answer out loud." : `${esc(nameOf(pub.buzz))} dinged first!`}</div>`;
  return "";
}
const rules = () => `<section class="panel rules"><details><summary>How to play</summary><ol>
  <li>One person creates the game and is the <b>quizmaster</b>: their phone shows the answer, so they don't play. Everyone else joins with the code or the QR code.</li>
  <li>A word puzzle appears on every phone (and on the TV, if you open the screen view). The way the words are placed is the clue: <b>STAND over I</b> reads "I understand". Pick a category in the lobby: sayings, countries, brands, or a mix. Countries and brands are mostly emoji that sound out the name: <b>🦠 ANY</b> is Germany. Others give a clue (🗼 🥖 🧀), the capital city, or the name with its vowels missing (🚗 T_Y_T_ is Toyota).</li>
  <li>Know it? Hit the <b>bell</b>. The first one to ding says the answer out loud.</li>
  <li>The quizmaster taps ✓ or ✗. Right: +1 point. Wrong: you're out for this puzzle and the next person who dinged gets a go.</li>
  <li>The clock pauses while someone answers. When it runs out, the answer is shown and nobody scores.</li>
  </ol></details></section>`;
const roomLink = () => location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
const tvHome = () => "../tv/" + (LOCAL ? "?local=1" : "");
const screenLink = () => location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "screen=" + code;

const VIEWS = {
  join: () => `<div class="card">${logo("Picture-word puzzles. First to ding answers!")}
    <form id="jf"><label for="nm">Your name</label><input id="nm" maxlength="16" autocomplete="off" value="${esc(store.get(KEY("name")) || "")}">
    <button class="btn amber wide" data-a="create" type="button">Create a game (you'll be the quizmaster)</button>
    <p class="hint">or join a game</p><label for="cd">Game code</label><input id="cd" maxlength="6" autocomplete="off" style="text-transform:uppercase" value="${esc(QS.get("room") || "")}">
    <button class="btn wide" type="submit">Join</button></form>${err ? `<p class="err">${esc(err)}</p>` : ""}</div>${rules()}`,

  lobby: () => {
    const ps = players(), n = ps.length, c = cfg();
    const problem = n < MIN_PLAYERS ? `You need at least ${MIN_PLAYERS} players besides the quizmaster` : "";
    return `<div class="stage two"><div class="card">${logo(isHost() ? "You're the quizmaster" : "Waiting for players")}
      <label>Game code</label><div class="code">${code}</div>${shareBlock(roomLink())}
      <label>Players (${n} of ${MAX_PLAYERS})</label><div class="players">${ps.map(p => `<span class="${p.online === false ? "off" : ""}">${esc(p.name)}${isHost() ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">×</button>` : ""}</span>`).join("") || '<span class="off">Nobody yet</span>'}</div>
      ${isHost() ? `<label>Category</label><div class="seg">${Object.entries(CATS).map(([k, v]) => `<button data-a="cfg" data-id="cat:${k}" aria-pressed="${c.cat === k}">${v}</button>`).join("")}</div>
        <label>Puzzles</label><div class="seg">${ROUNDS.map(r => `<button data-a="cfg" data-id="n:${r}" aria-pressed="${c.n === r}">${r}</button>`).join("")}</div>
        <label>Time per puzzle</label><div class="seg">${TIMES.map(t => `<button data-a="cfg" data-id="sec:${t}" aria-pressed="${c.sec === t}">${t} s</button>`).join("")}</div>
        <button class="btn huge red" data-a="start" ${problem ? "disabled" : ""}>Start</button>${problem ? `<p class="hint">${problem}</p>` : ""}
        <p class="hint">📺 On a TV, tablet or laptop, open <b>${esc(location.host)}/tv</b>, pick this game and type <b>${code}</b>. It never shows answers.</p>`
      : `<p class="hint">${esc(nameOf(pub.host))} (quizmaster) will start the game · ${CATS[c.cat]} · ${c.n} puzzles, ${c.sec} s each</p>`}</div>
      <div style="display:grid;gap:18px">${rules()}${ps.some(p => p.score) ? scores("Last game") : ""}</div></div>`;
  },

  host: () => {
    const a = puzzle().a, last = pub.q >= pub.n;
    return `<div class="stage two"><div class="card">${meta()}${board()}
      ${pub.reveal ? "" : `<div class="answer secret"><small>Answer (only you see this)</small>${esc(a)}</div>`}
      ${status()}
      ${pub.reveal ? `<button class="btn huge ${last ? "red" : ""}" data-a="next">${last ? "🏆 Final scores" : "Next puzzle →"}</button>`
      : pub.buzz ? `<p class="hint">Did ${esc(nameOf(pub.buzz))} say it?</p><div class="row"><button class="btn green" data-a="judge" data-id="1">✓ Right</button><button class="btn red" data-a="judge" data-id="0">✗ Wrong</button></div>`
      : `<p class="hint">Waiting for a ding… ${active().length} player${active().length === 1 ? "" : "s"} still in.</p><button class="btn ghost wide" data-a="reveal">Show the answer (nobody scores)</button>`}
      </div><div style="display:grid;gap:18px">${scores()}<button class="btn ghost wide" data-a="lobby" style="margin:0">End the game</button></div></div>`;
  },

  play: () => {
    const out = locked()[me], mine = iDinged();
    const can = !pub.reveal && !out && !mine;
    const why = pub.reveal ? "" : out ? "You're out for this one. Wait for the next puzzle." : mine && pub.buzz !== me ? "You dinged! You're in line if they get it wrong." : "";
    return `<div class="stage two"><div class="card">${meta()}${board()}${status()}
      ${pub.reveal ? `<p class="hint">Next puzzle coming…</p>` : `<button class="ding" data-a="ding" ${can ? "" : "disabled"}><span>🔔</span>DING!</button>${why ? `<p class="hint">${why}</p>` : ""}`}
      </div>${scores()}</div>`;
  },

  over: () => {
    const rs = ranked(), best = rs[0]?.score || 0, w = rs.filter(p => (p.score || 0) === best && best > 0);
    return `<div class="stage two"><div class="card">${logo("Game over")}<div class="crown">🏆</div>
      <p class="big">${w.length ? `${w.map(p => esc(p.name)).join(" & ")} win${w.length > 1 ? "" : "s"}!` : "Nobody scored!"}</p>
      ${best ? `<p class="hint">${best} point${best > 1 ? "s" : ""}</p>` : ""}
      ${isHost() ? `<button class="btn huge red" data-a="start">Play again</button><button class="btn ghost wide" data-a="lobby">Back to the lobby</button>` : `<p class="hint">${esc(nameOf(pub.host))} can start a new game</p>`}</div>
      ${scores("Final scores")}</div>`;
  },

  screen: () => {
    if (!pub) return `<div class="card">${logo("No game with this code")}<p class="hint">The game may have ended, or the code is wrong.</p><a class="btn wide" href="${tvHome()}">📺 Enter another code</a></div>`;
    if (pub.status === "lobby") return `<div class="stage two"><div class="card">${logo("Scan to join, or go to the link")}
      <div class="code">${code}</div>${shareBlock(roomLink())}</div>${scores("Players")}</div>`;
    if (pub.status === "over") return VIEWS.over();
    return `<div class="stage two"><div class="card">${meta()}${board("lg")}${status()}</div>${scores()}</div>`;
  },
};

function render() {
  let view;
  if (SCREEN) view = "screen";
  else if (!(code && pub && pub.players?.[me])) view = "join";
  else if (pub.status === "play") view = isHost() ? "host" : "play";
  else view = pub.status;
  document.body.classList.toggle("screen", !!SCREEN);
  top.innerHTML = SCREEN ? `<span>📺 Screen · game <b>${esc(SCREEN)}</b></span><a href="${tvHome()}">Change game</a>` : view === "join" ? "" : `<span>Game <b>${code}</b> · ${esc(nameOf(me))}${isHost() ? " · quizmaster" : ""}</span><button data-a="leave">Leave</button>`;
  const typed = { nm: document.getElementById("nm")?.value, cd: document.getElementById("cd")?.value };
  const html = (VIEWS[view] || VIEWS.join)();
  if (app.dataset.html !== html) {
    const open = [...document.querySelectorAll("details")].map(d => d.open);
    app.dataset.html = html; app.innerHTML = html;
    document.querySelectorAll("details").forEach((d, i) => { if (open[i]) d.open = true; });
    for (const [id, v] of Object.entries(typed)) { const el = document.getElementById(id); if (el && v != null) el.value = v; }
  }
  if (!SCREEN && isHost() && pub?.status === "play") referee();
}

// The clock is drawn every 250 ms without re-rendering the page.
setInterval(() => {
  const el = document.getElementById("timer");
  if (el && pub) { const s = secsLeft(); el.textContent = s; el.classList.toggle("low", s <= 10); }
  if (!SCREEN && isHost() && pub?.status === "play") referee();
}, 250);

// ---------- the quizmaster's phone runs the game ----------
// Gives the floor to the earliest ding that is still allowed, and ends the puzzle when time runs out or everyone is out.
function referee() {
  if (deciding || pub.reveal) return;
  if (pub.buzz) {
    if (!pub.players?.[pub.buzz] || pub.players[pub.buzz].online === false) act(() => up({ [`pub/locked/${pub.buzz}`]: true, "pub/buzz": null, "pub/ends": db.now() + (pub.left || 0), "pub/left": null }));
    return;
  }
  const lk = locked();
  const cands = Object.entries(picks || {}).filter(([id, p]) => p && p.g === pub.game && p.q === pub.q && !lk[id] && pub.players?.[id] && id !== pub.host).sort((a, b) => a[1].t - b[1].t);
  if (cands.length) {
    const left = Math.max(0, (pub.ends ?? db.now()) - db.now());
    act(() => up({ "pub/buzz": cands[0][0], "pub/left": left, "pub/ends": null }));
    return;
  }
  if ((pub.ends != null && db.now() >= pub.ends) || !active().length) act(() => up({ "pub/reveal": true, "pub/got": null, "pub/ends": null, "pub/left": 0 }));
}
function act(fn) { deciding = true; Promise.resolve().then(fn).catch(e => { console.error(e); }).finally(() => setTimeout(() => { deciding = false; render(); }, 300)); }

function nextPuzzle(ch, q, game) {
  // Puzzles come from a shuffled deck kept by the quizmaster, so nothing repeats until the whole bank has been used.
  // One deck per category; switching category starts a fresh deck.
  const cat = cfg().cat;
  let order = mst?.cat === cat ? toArr(mst.order) : [], pos = mst?.cat === cat ? mst.pos || 0 : 0;
  if (!order.length || pos >= order.length) { order = shuffle(PUZZLES.map((p, i) => [p, i]).filter(([p]) => cat === "mix" || p.c === cat).map(([, i]) => i)); pos = 0; }
  ch["master"] = { cat, order, pos: pos + 1 };
  Object.assign(ch, { "pub/q": q, "pub/pz": order[pos], "pub/buzz": null, "pub/locked": null, "pub/reveal": false, "pub/got": null, "pub/left": null, "pub/ends": db.now() + cfg().sec * 1000 + 1500, "pub/game": game });
  return ch;
}

// ---------- data ----------
const up = ch => {
  if (LOCAL) { const ks = Object.keys(ch); ks.forEach(k => ks.forEach(o => { if (o !== k && o.startsWith(k + "/")) throw new Error(`overlapping paths: ${k} / ${o}`); })); }
  return db.update(`patate/${code}`, ch);
};
async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`patate/${c}/pub`);
  if (!room || room.kind) { err = "No game with this code. Check it and try again."; render(); return; }
  const mine = room.players?.[me];
  if (!mine && Object.keys(room.players || {}).length > MAX_PLAYERS) { err = `This game is full (${MAX_PLAYERS} players max)`; render(); return; }
  await db.update(`patate/${c}/pub/players/${me}`, mine ? { name, online: true } : { name, score: 0, online: true, joinedAt: NOW });
  db.onLeave(`patate/${c}/pub/players/${me}/online`, false);
  listen(c);
}
function listen(c) {
  unsub.forEach(u => u && u()); unsub = [];
  code = c; err = "";
  if (!SCREEN) { store.set(KEY("room"), c); history.replaceState(null, "", location.pathname + (LOCAL ? "?local=1" : "")); }
  unsub.push(db.watch(`patate/${c}/pub`, v => {
    const prev = pub; pub = v;
    if (SCREEN) { render(); return; }
    if (!v) { leave("The game was closed"); return; }
    if (prev?.players?.[me] && !v.players?.[me]) { leave("You were removed from the game"); return; }
    if (v.players?.[me]?.online === false) db.update(R(`pub/players/${me}`), { online: true });
    if (prev && v.buzz && prev.buzz !== v.buzz && v.buzz === me) buzz(300);
    else if (prev && v.status === "play" && (prev.q !== v.q || prev.game !== v.game)) buzz(80);
    render();
  }));
  if (SCREEN) return;
  unsub.push(db.watch(`patate/${c}/picks/${me}`, v => { myPick = v; render(); }));
  // master/ and picks/ are readable only by the quizmaster (see database.rules.json); for everyone else these are refused.
  unsub.push(db.watch(`patate/${c}/master`, v => { mst = v; }));
  unsub.push(db.watch(`patate/${c}/picks`, v => { picks = v; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me] && !isHost()) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; mst = null; picks = null; myPick = null; err = msg; store.set(KEY("room"), null); render();
}
const newCode = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

// QR code + share button for the room link, so people join by scanning.
function qrSvg(url) { try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag(5, 0); } catch { return ""; } }
const shareBlock = url => `<div class="qrbox"><div class="qr">${qrSvg(url)}</div><small>Scan to join</small>
  ${SCREEN ? "" : `<button class="btn ghost" type="button" data-a="share" data-id="${esc(url)}">📲 Share the link</button>`}</div><p class="hint" style="overflow-wrap:anywhere">${esc(url)}</p>`;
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
    while (await db.get(`patate/${c}/pub/host`)) c = newCode();
    await db.update(`patate/${c}`, { "pub/host": me, "pub/createdAt": NOW, "pub/status": "lobby", "pub/game": 0, "pub/cfg": { n: 15, sec: 60 } });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "Type your name first"; render(); return; }
    if (!c) { err = "No game with this code. Check it and try again."; render(); return; }
    await enter(c, name);
  },
  kick(id) { if (isHost() && pub.status === "lobby") return up({ [`pub/players/${id}`]: null }); },
  cfg(kv) { if (!isHost()) return; const [k, v] = kv.split(":"); return up({ [`pub/cfg/${k}`]: k === "cat" ? v : +v }); },
  start() {
    if (!isHost() || players().length < MIN_PLAYERS) return;
    const game = (pub.game || 0) + 1, ch = { "pub/status": "play", "pub/n": cfg().n };
    players().forEach(p => ch[`pub/players/${p.id}/score`] = 0);
    return up(nextPuzzle(ch, 1, game));
  },
  async ding() {
    if (!pub || pub.status !== "play" || pub.reveal || locked()[me] || iDinged()) return;
    myPick = { g: pub.game, q: pub.q, t: Date.now() }; render();
    await db.update(R(`picks/${me}`), { g: pub.game, q: pub.q, t: NOW });
  },
  judge(ok) {
    if (!isHost() || !pub.buzz || pub.reveal) return;
    const id = pub.buzz;
    if (+ok) return up({ [`pub/players/${id}/score`]: INC(1), "pub/got": id, "pub/reveal": true, "pub/buzz": null, "pub/ends": null, "pub/left": 0 });
    return up({ [`pub/locked/${id}`]: true, "pub/buzz": null, "pub/ends": db.now() + (pub.left || 0), "pub/left": null });
  },
  reveal() { if (isHost() && !pub.reveal) return up({ "pub/reveal": true, "pub/got": null, "pub/buzz": null, "pub/ends": null, "pub/left": 0 }); },
  next() {
    if (!isHost() || !pub.reveal) return;
    if (pub.q >= pub.n) return up({ "pub/status": "over" });
    return up(nextPuzzle({}, pub.q + 1, pub.game));
  },
  lobby() { if (isHost() && (pub.status !== "play" || confirm("End this game and go back to the lobby?"))) return up({ "pub/status": "lobby" }); },
  leave() { leave(); },
};

function buzz(ms) { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  e.preventDefault();
  if (b.dataset.a === "ding") return A.ding().catch(err => { console.error(err); toast("That didn't go through. Check your connection."); });
  run(() => A[b.dataset.a]?.(b.dataset.id));
});
document.addEventListener("submit", e => { e.preventDefault(); if (e.target.id === "jf") run(() => A.join()); });

let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true; document.body.classList.add("busy");
  try { await fn(); }
  catch (e) { console.error(e); toast(/permission|denied/i.test(String(e?.code || e?.message)) ? "The database said no. The site owner needs to publish the Firebase rules (database.rules.json)." : "That didn't work. Check your connection and try again."); }
  finally { busy = false; document.body.classList.remove("busy"); }
}
function toast(msg) {
  let el = document.getElementById("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "alert"); document.body.appendChild(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; }, 9000);
}

(async () => {
  try { db = await connect(); me = db.uid; }
  catch (e) { console.error(e); app.innerHTML = `<div class="card">${logo("Can't connect")}<p class="hint">Check your connection and try again.</p></div>`; return; }
  if (SCREEN) {
    // Keep the TV, tablet or laptop awake while it shows the game.
    let lock = null;
    const awake = async () => { try { if (document.visibilityState === "visible" && !lock) { lock = await navigator.wakeLock?.request("screen"); lock?.addEventListener("release", () => { lock = null; }); } } catch {} };
    document.addEventListener("visibilitychange", awake); awake();
    listen(SCREEN); render(); return;
  }
  const saved = store.get(KEY("room"));
  if (saved && !QS.get("room")) try {
    const room = await db.get(`patate/${saved}/pub`);
    if (room?.players?.[me]) { await db.update(`patate/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`patate/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  } catch (e) { console.error(e); store.set(KEY("room"), null); }
  render();
})();
