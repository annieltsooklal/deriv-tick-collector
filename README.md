# Deriv Tick Collector (demo only)

## Render configuration
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`

Optional environment variables:
- `DERIV_SYMBOL` (default `1HZ100V`)
- `DERIV_APP_ID` (default `1089`)

## Important
This is a statistical monitor only. It does not place trades and does not guarantee accurate predictions or profits. The recent sample frequency is not evidence of a next-digit edge. Tick history is stored in memory and is lost if the service restarts or sleeps. Render free services may sleep and are not guaranteed to collect ticks continuously. Use demo mode only.
