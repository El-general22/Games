# Games

## بدون كلام (`bedoun-kalam/`)

A multiplayer charades game with Egyptian movie titles, played on everyone's phone.

- One player creates a room and shares the 5-letter code (or the link shown in the lobby).
- Each turn, the movie title appears only on the actor's phone, along with the number of words. Everyone else sees the timer and blank word boxes.
- The actor taps the name of whoever guesses right. That player gets 1 point and the turn ends right away. The actor can skip a hard movie; if time runs out, nobody scores and the movie is revealed.
- After each turn everyone sees the turn summary and the leaderboard. The most correct guesses wins.
- Up to 20 players per room. In the lobby the room owner picks **individual** or **team** mode. In team mode, players are split randomly into 2–4 colour teams (reshuffle any time before starting). Teams take turns; one member acts, only their team guesses, and a correct guess scores for the team. Acting rotates through each team's members.

### Files
| File | What it does |
|---|---|
| `bedoun-kalam/index.html`, `style.css` | Page and styling |
| `bedoun-kalam/app.js` | Game logic and screens |
| `bedoun-kalam/db.js` | Firebase Realtime Database + anonymous auth (and a `?local=1` test mode) |
| `bedoun-kalam/movies.js` | 500 Egyptian movies (1990–2026). Add or remove titles freely |
| `bedoun-kalam/database.rules.json` | Security rules to paste into Firebase |

### Firebase setup
1. Authentication → Sign-in method → enable **Anonymous**.
2. Realtime Database → Rules → paste the contents of `bedoun-kalam/database.rules.json` → Publish.
   Only the actor can read their own current movie (`rooms/{code}/secret/{uid}`).
3. Authentication → Settings → Authorized domains → add `games.consult-gherio.fr`.

### Hosting
GitHub Pages: Settings → Pages → Deploy from a branch → pick the branch and `/ (root)`.
Custom domain: `games.consult-gherio.fr` (the `CNAME` file at the repo root; don't delete it).
The game is at `https://games.consult-gherio.fr/bedoun-kalam/` (the bare domain redirects there).

### Testing locally without Firebase
Serve the folder (`python3 -m http.server`) and open `http://localhost:8000/bedoun-kalam/?local=1` in several tabs of the same browser.
