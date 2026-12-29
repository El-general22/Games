# Gherio Party Games

Party games for a group of friends, each player on their own phone. The site root (`index.html`) lists them. All games share the Firebase layer in `bedoun-kalam/db.js` and the rules in `bedoun-kalam/database.rules.json`. ذئاب القرية and في حد غريب في وسطينا! have their own stylesheets.

The folder names are the old game names and stay as they are so that existing links and Firebase data keep working.

## TV screen (`tv/`)

One address to keep open on a TV, tablet or laptop: pick a game (Ding It! or Spin the Bottle), type the 5-letter room code with the on-screen keypad (works with a TV remote's arrows and OK button, or a keyboard), and the page opens that game's `?screen=CODE` view. If the code belongs to the other game, it goes there anyway. Screen views have a "Change game" button back to this page and keep the device awake (Wake Lock) while open.

## Spin the Bottle (`spin/`)

A clean truth-or-dare party game in English for 3–16 players, written for a group of Egyptian friends.

- Lobby: the host puts the names in seating order (↑ buttons) so the bottle points at the right people, and can switch the 🎆 New Year's Eve cards on or off.
- Whoever's turn it is taps Spin: the bottle spins on every phone (and on the TV view at `?screen=CODE`) and stops on someone. It is fair: it picks among the players chosen the fewest times, never the spinner.
- The chosen player picks 🗣️ Truth, 🔥 Dare or 🎲 Surprise (a "Who's most likely to…" vote, or something everyone does). For truths and dares the others vote 👍/👎: yes (or a tie) gives +1; 🐔 Chicken out counts a chicken. The chosen player spins next.
- Cards are in `spin/cards.js` (80 truths, 60 dares, 52 "most likely", 16 everyone, 14 + 10 New Year's). `{p}` is replaced by another player's name. Cards don't repeat in a room until a list runs out.
- Data shares the Firebase node `patate` with Ding It! (rooms carry `pub/kind: "spin"`), so the published rules apply unchanged. Votes go to `picks/{uid}`, read only by the host, whose phone counts them.

## Ding It! (`ding/`)

A buzzer quiz in English with picture-word puzzles (rebuses): the way words are placed is the clue (STAND over I = "I understand"). 2–12 players plus a quizmaster.

- The room creator is the quizmaster: their phone shows the answer and the ✓ Right / ✗ Wrong buttons, so they don't play. Settings: 10, 15 or 20 puzzles; 30, 60 or 90 s each.
- Every phone shows the puzzle and a big bell. `?screen=CODE` opens a read-only view for a TV or laptop (big puzzle, timer, who dinged, scores, QR to join); it never shows the answer before it is revealed.
- The first ding gets the floor (server timestamps decide). Right: +1 and the answer is shown. Wrong: that player is out for this puzzle and the next person who dinged gets a go. The clock pauses while someone answers; when it runs out, or everyone is out, the answer is shown and nobody scores.
- Categories, chosen in the lobby: 💬 Sayings (102), 🌍 Countries (150), 🏷️ Brands (300), or 🎲 Mix. Some countries and brands are emoji that sound out the name (🦠 ANY = Germany, 🔥 🦊 = Firefox); the rest are in `ding/packs.js`: countries with a picture clue or their capital, brands with what they make and the name without vowels (🚗 T_Y_T_). No logos. The sayings and sound-alikes are in `PUZZLES` at the top of `ding/app.js`, each drawn with text and a few CSS helpers (over/under line, box, vertical, raised, upside down, sizes). They are dealt from a shuffled deck so nothing repeats until the bank is used up.
- Data reuses the Firebase node `patate` (from an earlier game) so the published rules apply unchanged: dings go to `picks/{uid}` (written by that player, read by the quizmaster), the quizmaster's phone picks the earliest one and writes `pub/buzz`; the deck order is in `master` (quizmaster only).

## قيوطة و قمبيز (`otobis/`)

The letter-and-categories folk game for 2–20 players, each on their own phone. The host picks the language in the lobby: Arabic, French or English (interface, categories and letters follow it; the join screen has its own switch).

- Settings: language, time per round (60–180 s), categories (15 to choose from, at least 3; 8 on by default).
- Each round draws a letter not used yet in this room (common letters only). Everyone fills the boxes; answers are saved as they type.
- The first player with every box filled can stop the bus for everyone; otherwise the timer stops the round (the host's phone does it, or anyone's a few seconds later if the host is gone).
- Checking: everyone sees every answer. Answers that don't start with the letter are rejected automatically (Arabic: hamza forms, ة/ه, ى/ي and a leading ال are handled; French/English: accents and a leading article are ignored). The host taps ✓/✗ to overrule any answer.
- Points per category: 20 if you're the only one with a good answer, 10 for an answer nobody else wrote, 5 when someone wrote the same word. Scores add up over rounds.
- `otobis/{code}/ans/{uid}` is written only by that player and readable by others only once the round has stopped, so nobody can copy during play.

## في حد غريب في وسطينا! (`impostor/`)

Played in English.

A word game in English for 3–20 players. The room creator plays too.

- Each round, most players get the same secret word on their phone (behind a "tap to see" card); the impostors get a close but different word (Coffee / Tea). Which word of the pair goes to the impostors is random.
- Settings: number of impostors (a suggestion is shown), word category (8 categories, ~170 pairs in `impostor/words.js`, or mixed), and what impostors get: a close word without being told (default, they work it out from the others' clues), a close word and told, **no word at all** (spy mode), or both together (mixed: the host picks how many close-word impostors and how many spies).
- Spy mode: spies get no word, only the category (shown to everyone), and know they are spies. A spy never speaks first. When a spy is voted out they type one guess at the word; the host sees it next to the real word (with a hint when it matches) and rules it right or wrong. A right guess and the spies win (+3 points each); otherwise the game goes on as usual.
- Mixed mode: impostors (close word, not told) and spies (no word, told) play on the same side. Both count as impostors for the win, both score +3 when they win, and only spies get the guess when caught.
- Clues: a random speaking order; each player says one word or a short clue out loud and taps "I'm done". The host can skip someone, run another round of clues, or open the vote.
- Vote: everyone still in votes on their phone; the vote closes by itself when everyone has voted (or the host closes it). The most voted player is out and the room sees whether they were an impostor; a tie means nobody is out.
- Everyone else wins when all impostors are out (+1 point each); impostors win when they are as many as the others (+3 points each). Scores add up over rounds, and each new round deals new words. Players who join mid-round play from the next one.
- Only the host's client can read `impostor/{code}/master` (who the impostors are and both words) and write each player's `secret`. The host's screen never shows it, but they could dig it out of the browser tools, so pick someone you trust.

## ذئاب القرية (`loup-garou/`)

Played in French.

A hidden-role werewolf game led by a narrator ("meneur"), entirely in French.

- The narrator creates the game ("Je suis le meneur") and does not play. Players join with the code (5–20 players).
- In the lobby the narrator picks the number of wolves (a suggestion is shown), whether a dead player's role is revealed, and the optional roles:
  - **Voyante**: checks one player a night.
  - **Protecteur**: protects one player a night, never the same one twice in a row.
  - **Apothicaire**: one healing and one poison potion for the whole game; she is shown the wolves' victim each night.
  - **Curieux**: may peek during the wolves' turn; if spotted, the wolves can pick him.
  - **Filou**: the deck gets two extra cards; on the first night he sees them and may swap his card for one (must take a wolf if both are wolves). Keeping his card makes him a villager.
  - **Forgeron**: once per game, during the vote, taps a button on his phone to reveal himself and stop the vote; nobody is eliminated that day.
  - **Chasseur**: takes someone with him when he dies.
- Each player's role is secret on their own phone, behind a "tap to see" card. Wolves see their fellow wolves. The Voyante's card keeps a record of her checks.
- The narrator's phone shows a step-by-step script: the line to say aloud at each step ("À dire : …"), and buttons to record what the wolves, Protecteur and Voyante pointed at. It also shows every player's role and whether they're alive, the full rules, and a private log. Night order: the village sleeps, Filou (first night), Protecteur, Voyante, wolves, Apothicaire, dawn. Roles that are dead or left out of the deal are still called, so nobody can tell. A night can have several deaths (wolves and poison).
- Day: the morning news shows on every phone. The narrator starts a discussion timer, players vote from their phones, and the narrator sees the live tally and eliminates the top choice (or nobody).
- The win is checked after every death. At the end everyone sees the real roles and the story of the game.
- Data lives under `wolves/{code}`. Only the narrator can read `wolves/{code}/master` (all roles and night choices), and only the narrator can write each player's `secret`.

## U-Act-It (`bedoun-kalam/`)

Played in Arabic.

A multiplayer charades game with Egyptian movies, plays, songs and TV series, played on everyone's phone.

- One player creates a room and shares the 5-letter code (or the link shown in the lobby).
- In the lobby the room owner picks which of the 4 categories (the coloured strips on the card) are in play: أفلام, مسرحيات, أغاني, مسلسلات. Each turn picks a random enabled category, then an unused item from it.
- The title appears only on the actor's phone. Everyone else sees the category, the number of words, and the timer.
- The actor taps the name of whoever guesses right. That player gets 1 point and the turn ends right away. The actor can skip a hard one; if time runs out, nobody scores and the answer is revealed.
- After each turn everyone sees the turn summary and the leaderboard. The most correct guesses wins.
- **Big screen (optional):** the lobby has a "📺 افتح الشاشة الكبيرة" link (`?screen=CODE`). Open it on a laptop or TV: it shows a QR code to join, the room code, then the category and word count, a large timer, turn progress, the leaderboard, and a feed of what happened each turn. It is view-only and never shows the answer before the turn ends.
- Up to 20 players per room. In the lobby the room owner picks **individual** or **team** mode. In team mode, players are split randomly into 2–4 colour teams (reshuffle any time before starting). Teams take turns; one member acts, only their team guesses, and a correct guess scores for the team. Acting rotates through each team's members.

### Files
| File | What it does |
|---|---|
| `bedoun-kalam/index.html`, `style.css` | Page and styling |
| `bedoun-kalam/app.js` | Game logic and screens |
| `bedoun-kalam/db.js` | Firebase Realtime Database + anonymous auth (and a `?local=1` test mode) |
| `bedoun-kalam/movies.js` | 500 Egyptian movies (1990–2026) |
| `bedoun-kalam/plays.js`, `songs.js`, `series.js` | 150 plays, 150 songs, 150 series. Add or remove titles freely in any of the four files |
| `bedoun-kalam/qrcode.js` | QR code generator for the big screen (qrcode-generator 1.4.4, MIT, by Kazuhiko Arase) |
| `bedoun-kalam/database.rules.json` | Security rules to paste into Firebase |

### Firebase setup
1. Authentication → Sign-in method → enable **Anonymous**.
2. Realtime Database → Rules → paste the contents of `bedoun-kalam/database.rules.json` → Publish (re-publish whenever this file changes; it covers both games).
   Only the actor can read their own current title (`rooms/{code}/secret/{uid}`).
3. Authentication → Settings → Authorized domains → add `games.consult-gherio.fr`.

### Hosting
GitHub Pages: Settings → Pages → Deploy from a branch → pick the branch and `/ (root)`.
Custom domain: `games.consult-gherio.fr` (the `CNAME` file at the repo root; don't delete it).
The games are at `https://games.consult-gherio.fr/bedoun-kalam/` and `https://games.consult-gherio.fr/loup-garou/`; the bare domain shows a menu of both.

### Testing locally without Firebase
Serve the folder (`python3 -m http.server`) and open `http://localhost:8000/bedoun-kalam/?local=1` (or `/loup-garou/?local=1`) in several tabs of the same browser.
