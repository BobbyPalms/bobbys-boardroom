# Glossary

Domain terms as the site uses them. Read AGENTS.md for how to work in the code.

**Book (sportsbook)**
A bookmaker that posts odds the site reads (for example DraftKings, FanDuel, Pinnacle). Books set every price the site judges a pick against.
Not: Kalshi, which is an exchange and display only.

**Sharp book**
A book whose price the site trusts most. Weights: Pinnacle 5, Circa 3, BetOnline and CRIS 2. Every other book counts 1 when fair prices are averaged.
Not: a sharp bettor, or a book that is sharp in its own market.

**Fair price (fair chance)**
The chance of a side with the book's margin removed, averaged across fresh books with sharp books weighted most. Needs 6 fresh books, or 4 when Pinnacle or Circa is one of them. The price gap and the edge are both measured against it.
Not: the price a book posts, which still includes margin. Not: the model's chance.

**Price gap (mev)**
The expected return of the best price on offer, measured against the fair chance: fair chance times decimal odds, minus 1, with pushes refunded. A positive gap means a book pays more than the fair chance says it should.
Not: edge. The gap uses the books' prices only, never the model.

**Edge**
The model's chance minus the fair chance, in percentage points. The sim-based "edge" in the reports and the live edge are both this kind of number.
Not: price gap. A model can show an edge while the books offer no gap, and the reverse.

**Model EV (ev)**
The expected return of a bet under the model's blended chance at the posted price. The field name `ev` on v7 entries holds this, not the price gap.
Not: price gap (`mev`). The gate is not based on model EV.

**Live edge**
An in-game edge: the model's live win chance minus the live fair price, in points. Logged when it reaches the live-edge setting (5 points by default). Logged as an in-game entry, not a pick.
Not: a pre-game price gap. Not: a live practice pick (see Live practice).

**Closing line**
The last fair price for a side before the game starts. Taken from the sharp-weighted books when they were logged, otherwise from the closing price with its margin removed.
Not: the final score or the result.

**CLV (closing line value)**
What a bet was worth at the closing line: closing fair chance times the decimal odds the bet got, minus 1. Positive means the bet got a better price than the close.
Not: the result of the bet. A bet can lose and still have positive CLV.

**Beat the close**
A bet whose CLV is above 0. "Beat %" is the share of bets that beat the close.
Not: a win.

**The proof**
The rule that turns a market official. A market in a sport needs enough graded v7 bets priced at the books (50 by default), a mean CLV of 0 or more, and the low end of its 95% range above 0, so the edge is unlikely to be luck. Until then its picks stay practice picks.
Not: a win rate. The proof is about the close, not the result. Not: a one-off pass. The check counts all graded v7 bets for that market and sport.

**Practice pick**
A pick that clears every bar except the proof for its market and sport. It is logged with its entry, graded and scored on the close, but it is not an official pick.
Not: a bet anyone placed. Not: a bad pick.

**Official pick**
A pick that clears every bar, the proof included, for its market and sport. The best price at any book is the one named.
Not: a guaranteed winner. Not: a Kalshi pick, since Kalshi never decides a pick.

**Market (ML / SPR / TOT)**
The bet type for a game. ML is the moneyline (the side wins outright; in soccer a draw is a third side). SPR is the spread (the side covers the line). TOT is the total (over or under the line).
Not: a Kalshi market, which is a contract on Kalshi and display only.

**Bad listing**
A price more than 10 points over the fair chance. A book almost always posted it wrong (sides backward, stale, or in-play). It is never a pick, an alert or a proof entry, and books that look like this are dropped from the fair price.
Not: value, and not a big edge.

**Two-sided game**
A market where both sides beat the fair price at the same moment. One of the two prices must be stale, so neither side is a pick until the gap clears.
Not: a game with odds on both teams. Every game has that.

**Live practice**
Ambiguous: the term means two different things in the code. (1) In-game edges logged during a game (`livePrac` on a tracked game; shown in the ReportCard). (2) Pre-game practice picks followed live, in the Practice tab's LIVE view. When you write it, say which sense you mean.
Not: a live pick. Neither sense is an official pick.

**Outside ticket**
A sportsbook slip placed outside the site. It is read from a screenshot or pasted text, tracked as a slip, and settled with its payout and any fee (for example Bet Protect). The site does not place it.
Not: a site pick. Not: a Kalshi combo.

**Slip**
A bet the bettor keeps: one or more legs, a stake, and (for an outside ticket) the book and fee. A slip settles as won, lost, push or pending.
Not: a single bet. A slip can have several legs.

**Unit**
The stake measure. A pick's stake is a quarter-Kelly fraction of one unit, capped at the stake-cap setting (1 unit by default). Results count in units: a win pays decimal odds minus 1, a loss costs 1. Unpriced model picks count as win or loss only, with zero units.
Not: a dollar amount. The site has no dollar value for a unit.

**Kalshi (display only)**
A prediction market whose prices the site shows next to the books, and where users can place orders on their own device. Kalshi never decides a pick, an alert, a blend weight, a model input or the closing-line proof.
Not: a sportsbook.
