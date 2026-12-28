# Boundless Deriv Combined Digit Analyzer (demo only)

## Render settings
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`

Deploy these three files together: `server.js`, `package.json`, and `index.html`.

Optional environment variables: `DERIV_SYMBOL` (default `1HZ100V`) and `DERIV_APP_ID` (default `1089`).

## What it combines
- Your embedded 2,239-tick CSV transition matrix: current digit -> historically most common follower.
- Recent live Deriv transition counts and two-digit pair follower statistics.
- NexTrader-style local indicators calculated from the same live feed: digit frequencies, even/odd and 0–4/5–9 splits, streaks, average/mode, pair heatmap, and hot/cold digit counts.
- A 30-second manual review window. No trades are placed.

## Important limitations
- This does not import NexTrader's private AI recommendation or proprietary confidence. No public endpoint for those values has been verified. The app computes its own analogous statistics and labels the combined ranking as a heuristic, not a calibrated probability.
- The CSV model is based on 1HZ100V; using it on another market is only a reference comparison.
- The Render server collects ticks while it is awake, even when the browser tab is closed. Tick history is in server memory and is lost on service restart/sleep; Render free services may sleep. It cannot guarantee uninterrupted history.
- Use demo mode only. Historical digit transitions do not guarantee a next-digit edge.
