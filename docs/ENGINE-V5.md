# Engine v5 (2026-11-28): pick rules

Women's college hoops (CBBW) and the NHL keep engine v4 exactly as it was (`V4_KEEP` in `src/boardroom.jsx`).
Every other sport gets these changes.

## What changed
1. **No-vig prices by the power method** (`devigPower` in `src/power.js`, used through `fairPrices`). Proportional no-vig
   overrated longshots: sides it priced at 6% won 2.4% of 466 tries. The power method scored better on log loss in 6 of
   7 sports with prices (CBB 0.4937 vs 0.4958, NFL 0.5298 vs 0.5355, Soccer 0.9273 vs 0.9291 ...).
2. **Pick bar** (`pickBar`): an official pick needs EV of at least 2%, and a moneyline side the market gives 30%+
   (about +233 or shorter). A +EV bet under the bar shows as "Under the pick bar" with the reason.
3. **Benched markets** (`learnFrom` → `bench`, `lines`): the sim's side of every graded spread and total is counted;
   a market under 50% at the top of a 90% range over 100+ lines gets no official picks until it recovers.
   On Nov 28 data that benches NBA totals (sim side 76-98) and nothing else.

## Evidence (data/track, 7,152 graded games, Nov 3-28)
- Moneyline picks at +250 or longer: 382 bets, -133 units. Spreads/totals picks lost about the vig (48.8-49.0%).
- Walk-forward (fit on the first 60% of days, tested on the rest): the best sim weight next to the market was 0 in
  CBB, CFB, NBA, NFL and NHL. The sim's disagreements with the price carry no edge, so the bar has to be high.
- Replay of every tracked game through the old and new rules (the play's own logged result and units), sports other
  than CBBW/NHL: old -76.3u on 570 picks, v5 -5.5u on 245 (-13.6u on 257 before NBA totals were benched). Rules were chosen on this same data, and the spread/total
  replay moves the logged pull to the new price, so treat it as a check on the direction, not a forecast.

## Not done / next
- A real edge needs a price the books don't have: Kalshi's price against the power no-vig book consensus is the
  obvious next pick source (no price history is logged yet, so it can't be backtested).
- Closing-line value per pick is still not tracked.
