# Games

Party games for a group of friends, each player on their own phone. The site root (`index.html`) lists them. Mole Hunt runs on one phone and needs no Firebase. All games share the Firebase layer in `bedoun-kalam/db.js` and the rules in `bedoun-kalam/database.rules.json`. Loup-Garou and Impostor have their own stylesheets.

## Mole Hunt (`mole-hunt/`)

A pass-the-phone word game in English for 3–20 players, on **one phone**: no room code, no Firebase, nothing to set up. Everything is saved in the phone's browser (`localStorage`), so a reload keeps the game and the scores.

- Setup: type the players' names, pick the number of moles (0–4) and ghosts (0–2) (a suggestion follows the group size), the word category (shares `impostor/words.js`) and whether the ghost sees the category.
- Deal: the phone shows "Pass the phone to NAME", that player taps to see their card, then hides it. **Agents** share a word, **moles** get a close one and are not told, the **ghost** gets no word and knows it.
- Clues: a speaking order (the ghost never goes first), "another round of clues" and "someone forgot their word" (re-show one card).
- Vote: the table votes by show of hands and taps the player who is out; the phone reveals their role (words stay hidden until the end).
- A caught ghost types one guess. An exact match (ignoring case, "the", plural) wins at once; otherwise the agents nod or shake their heads ("Count it" / "Wrong"). A right guess: the ghost wins alone (+6).
- Agents win when every mole and ghost is out (+2 each); moles and ghosts win together when they are as many as the agents left (+5 per mole, +6 per ghost).

## Impostor (`impostor/`)

A word game in English for 3–20 players. The room creator plays too.

- Each round, most players get the same secret word on their phone (behind a "tap to see" card); the impostors get a close but different word (Coffee / Tea). Which word of the pair goes to the impostors is random.
- Settings: number of impostors (a suggestion is shown), word category (8 categories, ~170 pairs in `impostor/words.js`, or mixed), and what impostors get: a close word without being told (default, they work it out from the others' clues), a close word and told, **no word at all** (spy mode), or both together (mixed: the host picks how many close-word impostors and how many spies).
- Spy mode: spies get no word, only the category (shown to everyone), and know they are spies. A spy never speaks first. When a spy is voted out they type one guess at the word; the host sees it next to the real word (with a hint when it matches) and rules it right or wrong. A right guess and the spies win (+3 points each); otherwise the game goes on as usual.
- Mixed mode: impostors (close word, not told) and spies (no word, told) play on the same side. Both count as impostors for the win, both score +3 when they win, and only spies get the guess when caught.
- Clues: a random speaking order; each player says one word or a short clue out loud and taps "I'm done". The host can skip someone, run another round of clues, or open the vote.
- Vote: everyone still in votes on their phone; the vote closes by itself when everyone has voted (or the host closes it). The most voted player is out and the room sees whether they were an impostor; a tie means nobody is out.
- Everyone else wins when all impostors are out (+1 point each); impostors win when they are as many as the others (+3 points each). Scores add up over rounds, and each new round deals new words. Players who join mid-round play from the next one.
- Only the host's client can read `impostor/{code}/master` (who the impostors are and both words) and write each player's `secret`. The host's screen never shows it, but they could dig it out of the browser tools, so pick someone you trust.

## Loup-Garou (`loup-garou/`)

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

## بدون كلام (`bedoun-kalam/`)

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
