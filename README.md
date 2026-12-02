# Games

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
2. Realtime Database → Rules → paste the contents of `bedoun-kalam/database.rules.json` → Publish.
   Only the actor can read their own current title (`rooms/{code}/secret/{uid}`).
3. Authentication → Settings → Authorized domains → add `games.consult-gherio.fr`.

### Hosting
GitHub Pages: Settings → Pages → Deploy from a branch → pick the branch and `/ (root)`.
Custom domain: `games.consult-gherio.fr` (the `CNAME` file at the repo root; don't delete it).
The game is at `https://games.consult-gherio.fr/bedoun-kalam/` (the bare domain redirects there).

### Testing locally without Firebase
Serve the folder (`python3 -m http.server`) and open `http://localhost:8000/bedoun-kalam/?local=1` in several tabs of the same browser.
