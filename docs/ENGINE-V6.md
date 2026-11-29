# Engine v6 (2026-11-28): the blender and the Kalshi price log

Women's college hoops (CBBW) and the NHL keep their v4 picks. The blender still runs, shows and logs for them.

## The Kalshi price log (from this run on, every run)
- `scripts/track.mjs` pulls every open market in the Kalshi series our sports trade on (game winner, spread, total; every
  soccer league Kalshi lists) each run, about every 5 minutes.
- Each logged game is matched to its Kalshi event (`src/kalshilog.js` → `snapGame`). The snapshot holds bid/ask for both
  sides (and the tie), every spread and total line Kalshi lists, and the event code.
- `data/kalshi/prices/<SPORT>/<YYYY-MM>.json`: per game, the first snapshot, the last one before the start (Kalshi's
  close), the number of snapshots and a history of moneyline moves (up to 200 points). It's committed every run and kept
  in the repo, not shipped with the site.
- `data/kalshi/now.json`: the latest snapshot of every game that hasn't started. The page reads it as a technique.

## The blender (`src/blender.js`)
Each game gets six answers: Sportsbooks (power no-vig), Kalshi (mid price), the 10K sim, Elo (margin of victory, seeded
from last season), Pythagorean (log5 on points for and against) and sharp money (the price nudged toward the sharp side).
- **Pooling:** geometric (log-odds) with per-sport weights. Start: books 85, Kalshi 15, the sim at its learned v5
  weight; Elo, Pythagorean and sharp money vote only.
- **Learning** (`learnBlend`, run by the tracker every run once 150 games have every answer logged): weights are fitted
  on the older 70% and kept only if the blend beat the books alone on the newest 30%. They're shrunk by n/(n+300).
- **Kalshi price shopping:** every bet is also priced at Kalshi's ask plus fee. When that pays more than the books, the
  bet is taken (and graded) at Kalshi's price.
- **The vote:** each technique says whether it rates the bet above the price paid. A pick needs at least 60% of them and
  no more than a third against. Kalshi sits out when the bet is bought from it.

## Evidence (scripts/backtest/techbt.py; walk-forward on data/track, Nov 3-28, first 60% fit, rest tested)
| Sport | Games | Books | 10K sim | Elo | Pythagorean | Free-weight blend |
|---|---|---|---|---|---|---|
| CBB | 817 | 0.5518 | 0.5813 | 0.6443 | 0.6480 | 0.5568 (worse) |
| CFB | 189 | 0.4621 | 0.4966 | 0.5237 | 0.5577 | 0.4870 (worse) |
| NBA | 136 | 0.6283 | 0.6556 | 0.6533 | 0.6033 | 0.6283 (books only) |
| NHL | 133 | 0.7066 | 0.7059 | 0.7467 | 0.7550 | 0.7059 |
| Soccer | 1,106 | 0.6235 | 0.6693 | 0.6672 | 0.6641 | 0.6235 (books only) |
Log loss, lower is better. No technique reliably beat the books, and when sim, Elo and Pythagorean all agreed against the
market, that side won at the market's rate (1,336 sides, lift -0.3 pts). So the books start with the weight and the
others earn theirs; the vote is a safety check, and the real edge to look for is Kalshi's price against the books.

## More sims?
No. The sim's moneyline, spread and total prices come from its exact score distribution (priceGame), not from counting
runs. 10,000 runs already pin a 50% chance to ±0.5 points (one standard error), far inside the 2% EV bar. More runs
would only make the page slower.
