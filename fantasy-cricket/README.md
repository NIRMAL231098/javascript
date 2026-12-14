# Fantasy Cricket XI Builder

Pick the best 11 out of the 22 players in a match. Plain HTML/CSS/JS, no install or build step.

**Run it:** open `fantasy-cricket/index.html` in a browser.

## What it does
1. **Load players**: you have four ways to get the 22 players in:
   - **Live data** from [CricketData.org](https://cricketdata.org) (free API key): *Current matches* → *Load 22 from match* pulls both squads with career stats, and the **live player search** looks up any player as you type.
   - **Upload an image** (screenshot or photo of the playing XIs): the names are read in your browser (Tesseract.js), you check and fix them, and if an API key is set each player's stats are fetched. You can also drag the image onto the page or paste it with Ctrl+V.
   - Load the built-in sample match (fictional players).
   - Add players by hand, or import JSON/CSV.
2. **Rank**: each player gets an expected-fantasy-points score from batting average, strike rate, wickets per match, economy, catches, recent form and the pitch type. Search the pool as you type, filter by role or team, sort by any column, and click any cell to edit it.
3. **Pick the best XI**: finds the highest-scoring valid 11 under the credit cap, the role limits (WK / BAT / AR / BOWL) and the max-per-team limit. 🔒 forces a player in and ✕ keeps a player out. The top two scorers become Captain and Vice-captain.

Your data, rules and API key are saved in the browser (localStorage).

## Files
- `scoring.js`: scoring formula and the best-XI optimiser (pure JS, also loads in Node)
- `app.js`: UI, live search and API calls
- `lineup.js`: turns text read from a team-sheet image into players (names, teams, roles)
- `sample-players.js`: sample match data
