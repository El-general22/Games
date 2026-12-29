// Spin the Bottle: the bottle spins on every phone and lands on someone, who picks Truth, Dare or Surprise.
// The others vote on whether they really did it (+1 point); skipping earns a chicken. The chosen player spins next.
// ?screen=CODE shows the bottle and the cards on a TV. The Firebase node "patate" is shared with Ding It! so the
// published rules apply unchanged (room codes are unique across both games).
import qrcode from "../bedoun-kalam/qrcode.js";
import { connect, NOW, INC } from "../bedoun-kalam/db.js";
import { TRUTH, DARE, LIKELY, EVERYONE, NY_TRUTH, NY_DARE } from "./cards.js?v=20261226";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const toArr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : [];
const pick = a => a[Math.floor(Math.random() * a.length)];
const QS = new URLSearchParams(location.search);
const LOCAL = QS.has("local");
const SCREEN = (QS.get("screen") || "").toUpperCase();
const KEY = k => (LOCAL ? "spl-" : "sp-") + k;
const MIN_PLAYERS = 3, MAX_PLAYERS = 16, SPIN_MS = 4200;

// Card lists. Each list has a fixed order, so "used" can store indexes; New Year's cards sit at the end and are skipped when the pack is off.
const LISTS = {
  truth: { all: [...TRUTH, ...NY_TRUTH], base: TRUTH.length },
  dare: { all: [...DARE, ...NY_DARE], base: DARE.length },
  likely: { all: LIKELY, base: LIKELY.length },
  all: { all: EVERYONE, base: EVERYONE.length },
};
const KIND = { truth: "🗣️ Truth", dare: "🔥 Dare", likely: "🎲 Who's most likely to…", all: "🎉 Everyone" };

// ---------- state ----------
let db, me;
let code = null, pub = null, picks = null, myPick = null, err = "", unsub = [], deciding = false, shownSpin = null;
const app = document.getElementById("app"), top = document.getElementById("top");
const ringEl = document.getElementById("ring"), namesEl = document.getElementById("names"), bottleEl = document.getElementById("bottle");
const R = p => `patate/${code}/${p}`;
const isHost = () => !!pub && pub.host === me;
function players() {
  const ps = Object.entries(pub?.players || {}).map(([id, p]) => ({ id, ...p }));
  const order = toArr(pub?.order), rank = id => { const i = order.indexOf(id); return i < 0 ? 1e6 : i; };
  return ps.sort((a, b) => rank(a.id) - rank(b.id) || (a.joinedAt || 0) - (b.joinedAt || 0));
}
const online = () => players().filter(p => p.online !== false);
const nameOf = id => pub?.players?.[id]?.name || "?";
const spinning = () => !!pub?.spin && db.now() < (pub.spin.at || 0) + SPIN_MS;
const card = () => pub?.card || null;
const myVoteOf = () => myPick && card() && myPick.k === card().k ? myPick.v : null;
const nyOn = () => pub?.cfg?.ny !== false;
const fill = (t, x) => esc(t).replace(/\{p\}/g, `<b>${esc(nameOf(x))}</b>`);

// ---------- views ----------
const logo = sub => `<div class="logo">🍾 Spin the Bottle<small>${sub}</small></div>`;
function scores(title = "Scores") {
  const rs = players().sort((a, b) => (b.score || 0) - (a.score || 0) || (a.chicken || 0) - (b.chicken || 0));
  return `<section class="panel"><h3>${title}</h3><ul class="table">${rs.map((p, i) => `<li class="${p.id === me ? "me" : ""}"><span class="r">${i + 1}</span>
    <span>${esc(p.name)}${p.id === me ? " (you)" : ""}${p.online === false ? ' <span class="wait">· offline</span>' : ""}</span>
    <span class="ch">${p.chicken ? `🐔×${p.chicken}` : ""}</span><span class="n">${p.score || 0}</span></li>`).join("")}</ul></section>`;
}
const rules = () => `<section class="panel rules"><details><summary>How to play</summary><ol>
  <li>Sit in a circle. In the lobby, the host puts the names in seating order so the bottle points at the right people.</li>
  <li>Whoever's turn it is taps <b>Spin</b>. The bottle spins on every phone and stops on someone. It's fair: everyone gets picked before anyone gets picked twice.</li>
  <li>The chosen player picks <b>Truth</b>, <b>Dare</b> or <b>🎲 Surprise</b> (a group vote or something everyone does).</li>
  <li>For truths and dares, the others vote on their phones: did they really do it? Yes wins 1 point. Too scared? Tap <b>Chicken out</b> and take a 🐔.</li>
  <li>The chosen player spins next. Play as long as you like; the scores keep going.</li>
  </ol></details></section>`;
const roomLink = () => location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "room=" + code;
const tvHome = () => "../tv/" + (LOCAL ? "?local=1" : "");
const screenLink = () => location.origin + location.pathname + "?" + (LOCAL ? "local=1&" : "") + "screen=" + code;

function lastHtml() {
  const l = pub.last; if (!l) return "";
  const who = esc(nameOf(l.to));
  if (l.chicken) return `<div class="banner no">🐔 ${who} chickened out!</div>`;
  if (l.t === "likely") return `<div class="banner">${l.win?.length ? `🏆 Most likely to ${esc(l.q)}: <b>${toArr(l.win).map(id => esc(nameOf(id))).join(" & ")}</b>` : "Nobody voted!"}</div>`;
  if (l.t === "all") return "";
  return l.ok ? `<div class="banner ok">✅ ${who} did it! +1 (${l.yes} yes, ${l.no} no)</div>` : `<div class="banner no">❌ The group says no (${l.yes} yes, ${l.no} no)</div>`;
}
function cardBox() {
  const c = card(); if (!c) return "";
  const q = c.t === "likely" ? `Who's most likely to ${esc(c.q)}?` : fill(c.q, c.x);
  return `<div class="prompt ${c.t}"><small>${c.t === "likely" || c.t === "all" ? KIND[c.t].split(" ")[0] + " Surprise" : KIND[c.t]}${c.ny ? " · 🎆 New Year" : ""}${c.t === "truth" || c.t === "dare" ? ` for ${esc(nameOf(c.to))}` : ""}</small><p>${q}</p></div>`;
}
function voteCount() {
  const c = card(); if (!c) return "";
  const n = Object.values(picks || {}).filter(v => v && v.k === c.k).length;
  return isHost() ? `<p class="hint">${n} vote${n === 1 ? "" : "s"} in</p>` : "";
}

function playHtml() {
  const myVote = myVoteOf();
  const turn = pub.turn, c = card(), s = pub.spin;
  if (pub.ph === "spin") {
    const mine = turn === me, canHelp = isHost() && !mine;
    return `${lastHtml()}<p class="big">${mine ? "Your turn to spin!" : `${esc(nameOf(turn))}'s turn to spin`}</p>
      ${mine ? `<button class="btn huge gold" data-a="spin">🍾 Spin!</button>` : canHelp ? `<button class="btn ghost wide" data-a="spin">Spin for ${esc(nameOf(turn))}</button>` : ""}`;
  }
  if (spinning()) return `<p class="big">Spinning…</p>`;
  if (pub.ph === "choose") {
    const mine = s.to === me;
    return `<p class="big">🍾 ${mine ? "It's you!" : `${esc(nameOf(s.to))}!`}</p>
      ${mine || isHost() ? `<p class="hint">${mine ? "Pick one:" : `Waiting for ${esc(nameOf(s.to))}, or pick for them:`}</p>
        <div class="row3"><button class="btn truth" data-a="choose" data-id="truth"><span>🗣️</span>Truth</button><button class="btn dare" data-a="choose" data-id="dare"><span>🔥</span>Dare</button><button class="btn sur" data-a="choose" data-id="sur"><span>🎲</span>Surprise</button></div>`
      : `<p class="hint">Truth, dare or surprise? ${esc(nameOf(s.to))} is choosing…</p>`}`;
  }
  // ph === "card"
  const target = c.to === me;
  let act = "";
  if (c.t === "truth" || c.t === "dare") {
    if (target) act = `<p class="hint">Do it! The others will vote.</p><button class="btn ghost wide" data-a="chicken">🐔 Chicken out</button>`;
    else act = `<p class="hint">${c.t === "truth" ? "Was that an honest answer?" : "Did they really do it?"}</p><div class="row"><button class="btn green" data-a="vote" data-id="1" ${myVote === 1 ? 'aria-pressed="true"' : ""}>👍 Yes${myVote === 1 ? " ✓" : ""}</button><button class="btn hot" data-a="vote" data-id="0">👎 No${myVote === 0 ? " ✓" : ""}</button></div>`;
    if (isHost()) act += `${voteCount()}<button class="btn ghost wide" data-a="close">Count the votes now</button>`;
  } else if (c.t === "likely") {
    act = `<p class="hint">Vote for someone (you can pick yourself):</p><div class="votes">${online().map(p => `<button data-a="vote" data-id="${p.id}" aria-pressed="${myVote === p.id}">${esc(p.name)}</button>`).join("")}</div>`;
    if (isHost()) act += `${voteCount()}<button class="btn ghost wide" data-a="close">Show the result now</button>`;
  } else {
    act = target || isHost() ? `<button class="btn huge green" data-a="close">✓ Done, next spin</button>` : `<p class="hint">When you're done, ${esc(nameOf(c.to))} taps Done.</p>`;
  }
  return `${cardBox()}${act}`;
}

const VIEWS = {
  join: () => `<div class="card">${logo("Truth, dare and surprises for your party")}
    <form id="jf"><label for="nm">Your name</label><input id="nm" maxlength="14" autocomplete="off" value="${esc(store.get(KEY("name")) || "")}">
    <button class="btn gold wide" data-a="create" type="button">Create a game</button>
    <p class="hint">or join a game</p><label for="cd">Game code</label><input id="cd" maxlength="6" autocomplete="off" style="text-transform:uppercase" value="${esc(QS.get("room") || "")}">
    <button class="btn wide" type="submit">Join</button></form>${err ? `<p class="err">${esc(err)}</p>` : ""}</div>${rules()}`,

  lobby: () => {
    const ps = players(), n = ps.length;
    const problem = n < MIN_PLAYERS ? `You need at least ${MIN_PLAYERS} players` : "";
    return `<div class="stage"><div class="card">${logo(isHost() ? "Everyone joins on their phone" : "Waiting for players")}
      <label>Game code</label><div class="code">${code}</div>${shareBlock(roomLink())}
      <label>Players in seating order (${n} of ${MAX_PLAYERS})</label>
      ${isHost() ? `<p class="hint" style="text-align:start;margin:0">Go around the circle: use ↑ to put the names in the order you're sitting.</p>` : ""}
      <ol class="seats">${ps.map((p, i) => `<li class="${p.online === false ? "off" : ""}"><span>${esc(p.name)}${p.id === pub.host ? " 👑" : ""}${p.id === me ? " (you)" : ""}</span>
        ${isHost() ? `${i > 0 ? `<button data-a="move" data-id="${p.id}" aria-label="Move ${esc(p.name)} up">↑</button>` : ""}${p.id !== me ? `<button class="x" data-a="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">×</button>` : ""}` : ""}</li>`).join("")}</ol>
      ${isHost() ? `<button class="toggle" data-a="ny" aria-pressed="${nyOn()}">🎆 New Year's Eve cards <b>${nyOn() ? "On" : "Off"}</b></button>
        <button class="btn huge gold" data-a="start" ${problem ? "disabled" : ""}>Start</button>${problem ? `<p class="hint">${problem}</p>` : ""}
        <p class="hint">📺 On a TV, tablet or laptop, open <b>${esc(location.host)}/tv</b>, pick this game and type <b>${code}</b>. It never shows answers.</p>`
      : `<p class="hint">${esc(nameOf(pub.host))} will start the game</p>`}</div>
      ${rules()}${ps.some(p => p.score || p.chicken) ? scores("Last game") : ""}</div>`;
  },

  play: () => `<div class="stage"><div class="card">${playHtml()}</div>${scores()}${isHost() ? `<button class="btn ghost wide" data-a="lobby" style="margin:0">Back to the lobby</button>` : ""}</div>`,

  screen: () => {
    if (!pub) return `<div class="card">${logo("No game with this code")}<p class="hint">The game may have ended, or the code is wrong.</p><a class="btn wide" href="${tvHome()}">📺 Enter another code</a></div>`;
    if (pub.status === "lobby") return `<div class="stage"><div class="card">${logo("Scan to join")}<div class="code">${code}</div>${shareBlock(roomLink())}</div></div>`;
    const c = card();
    let body = "";
    if (pub.ph === "spin") body = `${lastHtml()}<p class="big">${esc(nameOf(pub.turn))}'s turn to spin</p>`;
    else if (spinning()) body = `<p class="big">Spinning…</p>`;
    else if (pub.ph === "choose") body = `<p class="big">🍾 ${esc(nameOf(pub.spin.to))}!</p><p class="hint">Truth, dare or surprise?</p>`;
    else if (c) body = cardBox();
    return `<div class="stage"><div class="card">${body}</div>${scores()}</div>`;
  },
};

// ---------- the ring ----------
// Seats go clockwise from the top. The bottle's neck points up at 0°, so it points at seat i when turned 360·i/n degrees.
const seatAngle = (i, n) => 360 * i / n;
function drawRing(view) {
  const show = !!pub && (view === "play" || (view === "screen" && pub.status === "play"));
  ringEl.hidden = !show; document.querySelector(".game").classList.toggle("on", show);
  if (!show) return;
  const ps = players(), n = ps.length, s = pub.spin, hit = s && !spinning() && pub.ph !== "spin" ? s.to : null;
  ringEl.classList.toggle("small", n > 9);
  const html = ps.map((p, i) => { const a = seatAngle(i, n) * Math.PI / 180;
    return `<div class="seat ${p.id === hit ? "hit" : ""} ${pub.ph === "spin" && p.id === pub.turn ? "turn" : ""} ${p.online === false ? "off" : ""}" style="left:${50 + 41 * Math.sin(a)}%;top:${50 - 41 * Math.cos(a)}%">${esc(p.name)}</div>`; }).join("");
  if (namesEl.dataset.html !== html) { namesEl.dataset.html = html; namesEl.innerHTML = html; }
  const key = s ? s.k : "none";
  if (shownSpin !== key) {
    const fresh = s && db.now() < s.at + SPIN_MS;
    bottleEl.classList.toggle("go", !!fresh && shownSpin !== null);
    bottleEl.style.transform = `rotate(${s ? s.rot : 0}deg)`;
    if (fresh && shownSpin !== null) buzz(40);
    shownSpin = key;
  }
}

function render() {
  let view;
  if (SCREEN) view = "screen";
  else if (!(code && pub && pub.players?.[me])) view = "join";
  else view = pub.status === "play" ? "play" : "lobby";
  document.body.classList.toggle("screen", !!SCREEN);
  top.innerHTML = SCREEN ? `<span>📺 Screen · game <b>${esc(SCREEN)}</b></span><a href="${tvHome()}">Change game</a>` : view === "join" ? "" : `<span>Game <b>${code}</b> · ${esc(nameOf(me))}</span><button data-a="leave">Leave</button>`;
  const typed = { nm: document.getElementById("nm")?.value, cd: document.getElementById("cd")?.value };
  const html = (VIEWS[view] || VIEWS.join)();
  if (app.dataset.html !== html) {
    const open = [...document.querySelectorAll("details")].map(d => d.open);
    app.dataset.html = html; app.innerHTML = html;
    document.querySelectorAll("details").forEach((d, i) => { if (open[i]) d.open = true; });
    for (const [id, v] of Object.entries(typed)) { const el = document.getElementById(id); if (el && v != null) el.value = v; }
  }
  if (db) drawRing(view);
  if (!SCREEN && isHost() && pub?.status === "play") referee();
}
setInterval(() => { if (db) render(); }, 250);

// ---------- the host's phone counts the votes ----------
function voters() {
  const c = card(); if (!c) return [];
  return online().filter(p => c.t === "likely" || p.id !== c.to).map(p => p.id);
}
function referee() {
  const c = card();
  if (deciding || pub.ph !== "card" || !c || c.t === "all") return;
  const got = Object.entries(picks || {}).filter(([, v]) => v && v.k === c.k).map(([id]) => id);
  if (voters().length && voters().every(id => got.includes(id))) { deciding = true; run(() => finish()).finally(() => setTimeout(() => { deciding = false; }, 500)); }
}
function finish() {
  const c = card(); if (!c || pub.ph !== "card") return;
  const vs = Object.entries(picks || {}).filter(([id, v]) => v && v.k === c.k && pub.players?.[id]).map(([, v]) => v.v);
  const ch = { "pub/ph": "spin", "pub/turn": c.to, "pub/card": null };
  if (c.t === "truth" || c.t === "dare") {
    const yes = vs.filter(v => v === 1).length, no = vs.filter(v => v === 0).length, ok = yes >= no;
    ch["pub/last"] = { to: c.to, t: c.t, ok, yes, no };
    if (ok) ch[`pub/players/${c.to}/score`] = INC(1);
  } else if (c.t === "likely") {
    const n = {}; vs.forEach(id => { if (pub.players?.[id]) n[id] = (n[id] || 0) + 1; });
    const best = Math.max(0, ...Object.values(n));
    ch["pub/last"] = { to: c.to, t: "likely", q: c.q, win: best ? Object.keys(n).filter(id => n[id] === best) : [] };
  } else ch["pub/last"] = { to: c.to, t: "all" };
  return up(ch);
}

// ---------- data ----------
const up = ch => {
  if (LOCAL) { const ks = Object.keys(ch); ks.forEach(k => ks.forEach(o => { if (o !== k && o.startsWith(k + "/")) throw new Error(`overlapping paths: ${k} / ${o}`); })); }
  return db.update(`patate/${code}`, ch);
};
async function enter(c, name) {
  store.set(KEY("name"), name);
  const room = await db.get(`patate/${c}/pub`);
  if (!room || room.kind !== "spin") { err = "No game with this code. Check it and try again."; render(); return; }
  const mine = room.players?.[me];
  if (!mine && Object.keys(room.players || {}).length >= MAX_PLAYERS) { err = `This game is full (${MAX_PLAYERS} players max)`; render(); return; }
  await db.update(`patate/${c}/pub/players/${me}`, mine ? { name, online: true } : { name, score: 0, chicken: 0, hits: 0, online: true, joinedAt: NOW });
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
    if (prev && v.ph === "spin" && v.turn === me && (prev.ph !== "spin" || prev.turn !== me)) buzz(200);
    render();
  }));
  if (SCREEN) return;
  unsub.push(db.watch(`patate/${c}/picks/${me}`, v => { myPick = v; render(); }));
  // picks/ (everyone's votes) is readable only by the host; for everyone else this listener is refused.
  unsub.push(db.watch(`patate/${c}/picks`, v => { picks = v; render(); }));
}
function leave(msg = "") {
  unsub.forEach(u => u && u()); unsub = [];
  if (code && pub?.status === "lobby" && pub.players?.[me] && !isHost()) db.update(R("pub/players"), { [me]: null });
  code = null; pub = null; picks = null; myPick = null; shownSpin = null; err = msg; store.set(KEY("room"), null); render();
}
const newCode = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

function qrSvg(url) { try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag(5, 0); } catch { return ""; } }
const shareBlock = url => `<div class="qrbox"><div class="qr">${qrSvg(url)}</div><small>Scan to join</small>
  ${SCREEN ? "" : `<button class="btn ghost" type="button" data-a="share" data-id="${esc(url)}">📲 Share the link</button>`}</div><p class="hint" style="overflow-wrap:anywhere">${esc(url)}</p>`;
async function shareLink(url) {
  try { if (navigator.share) { await navigator.share({ url }); return; } } catch (e) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); toast("Link copied!"); } catch { prompt("", url); }
}

// Draws a card nobody has had yet in this room (the list starts over once it runs out).
function draw(t) {
  const L = LISTS[t], used = pub.used?.[t] || {};
  const ok = i => i < L.base || nyOn();
  let pool = L.all.map((_, i) => i).filter(i => ok(i) && !used[i]), reset = false;
  if (!pool.length) { pool = L.all.map((_, i) => i).filter(ok); reset = true; }
  const i = pick(pool);
  return { i, reset, q: L.all[i], ny: i >= L.base };
}

const A = {
  share(url) { return shareLink(url); },
  async create() {
    const name = document.getElementById("nm").value.trim();
    if (!name) { err = "Type your name first"; render(); return; }
    let c = newCode();
    while (await db.get(`patate/${c}/pub/host`)) c = newCode();
    await db.update(`patate/${c}`, { "pub/host": me, "pub/kind": "spin", "pub/createdAt": NOW, "pub/status": "lobby", "pub/cfg": { ny: true } });
    await enter(c, name);
  },
  async join() {
    const name = document.getElementById("nm").value.trim(), c = document.getElementById("cd").value.trim().toUpperCase();
    if (!name) { err = "Type your name first"; render(); return; }
    if (!c) { err = "No game with this code. Check it and try again."; render(); return; }
    await enter(c, name);
  },
  kick(id) { if (isHost() && pub.status === "lobby") return up({ [`pub/players/${id}`]: null, "pub/order": players().map(p => p.id).filter(x => x !== id) }); },
  move(id) {
    if (!isHost()) return;
    const ids = players().map(p => p.id), i = ids.indexOf(id);
    if (i > 0) [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
    return up({ "pub/order": ids });
  },
  ny() { if (isHost()) return up({ "pub/cfg/ny": !nyOn() }); },
  start() {
    if (!isHost() || players().length < MIN_PLAYERS) return;
    const ch = { "pub/status": "play", "pub/ph": "spin", "pub/turn": me, "pub/card": null, "pub/last": null, "pub/order": players().map(p => p.id) };
    players().forEach(p => { ch[`pub/players/${p.id}/score`] = 0; ch[`pub/players/${p.id}/chicken`] = 0; ch[`pub/players/${p.id}/hits`] = 0; });
    return up(ch);
  },
  spin() {
    if (pub.ph !== "spin" || (pub.turn !== me && !isHost())) return;
    // Fair: pick among the players chosen the fewest times, never the spinner.
    const ps = players(), cands = online().filter(p => p.id !== pub.turn);
    if (!cands.length) { toast("Nobody else is online!"); return; }
    const low = Math.min(...cands.map(p => p.hits || 0)), to = pick(cands.filter(p => (p.hits || 0) === low)).id;
    const n = ps.length, i = ps.findIndex(p => p.id === to), wobble = (Math.random() - 0.5) * (180 / n) * 0.6;
    const prev = pub.spin?.rot || 0, rot = Math.ceil(prev / 360) * 360 + 360 * 4 + seatAngle(i, n) + wobble;
    return up({ "pub/ph": "choose", "pub/spin": { to, rot, at: db.now(), k: Math.random().toString(36).slice(2, 8) }, [`pub/players/${to}/hits`]: INC(1), "pub/last": null, "pub/card": null });
  },
  choose(t) {
    const s = pub.spin; if (pub.ph !== "choose" || !s || (s.to !== me && !isHost())) return;
    if (t === "sur") t = Math.random() < 0.6 ? "likely" : "all";
    const d = draw(t), others = online().filter(p => p.id !== s.to);
    const ch = { "pub/ph": "card", "pub/card": { t, q: d.q, ny: d.ny, to: s.to, x: others.length ? pick(others).id : s.to, k: Math.random().toString(36).slice(2, 8) } };
    if (d.reset) ch[`pub/used/${t}`] = { [d.i]: true }; else ch[`pub/used/${t}/${d.i}`] = true;
    return up(ch);
  },
  async vote(v) {
    const c = card(); if (!c || pub.ph !== "card") return;
    const val = c.t === "likely" ? v : +v;
    myPick = { k: c.k, v: val }; render();
    await db.update(R(`picks/${me}`), { k: c.k, v: val });
  },
  chicken() {
    const c = card(); if (!c || c.to !== me || pub.ph !== "card") return;
    return up({ "pub/ph": "spin", "pub/turn": me, "pub/card": null, "pub/last": { to: me, chicken: true }, [`pub/players/${me}/chicken`]: INC(1) });
  },
  close() { const c = card(); if (c && (isHost() || (c.t === "all" && c.to === me))) return finish(); },
  lobby() { if (isHost() && confirm("Go back to the lobby? Scores are kept until you start again.")) return up({ "pub/status": "lobby" }); },
  leave() { leave(); },
};

function buzz(ms) { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch {} }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  e.preventDefault();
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
    if (room?.kind === "spin" && room.players?.[me]) { await db.update(`patate/${saved}/pub/players/${me}`, { online: true }); db.onLeave(`patate/${saved}/pub/players/${me}/online`, false); listen(saved); }
    else store.set(KEY("room"), null);
  } catch (e) { console.error(e); store.set(KEY("room"), null); }
  render();
})();
