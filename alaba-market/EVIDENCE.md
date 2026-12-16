# Spot evidence and operations

Open Validation > Live Audit Report. Use Export observed signals and ticks to inspect the signal IDs, sources and timestamps. Keep exports private. Paper results, replay outcomes and broker statements are separate.

## Closed broker fills

Import fills accepts a JSON array with one row per closed fill from one USD account. Use unique string tickets, epoch milliseconds, positive commission and fees, and signed swap. Gross P&L excludes all three adjustments. Only import settled fills. Example values below are fictional.

```json
[{"ticket":"example-1","symbol":"XAUUSD","currency":"USD","closedAt":1741000000123,"grossUsd":25,"commissionUsd":2,"swapUsd":-1,"feesUsd":0}]
```

The report counts strictly positive net fills and estimates peak-to-trough drawdown on cumulative closed P&L in timestamp order. Partial fills are separate observations. It cannot authenticate a statement or measure open drawdown. Reconcile the resulting total against the broker. This summary disappears on reload.

## Historical bid and ask

Import ticks accepts a JSON array. Match each closed signal by exported ID, feed symbol and provider. Each observation contains UTC epoch milliseconds, bid and ask, in that order. Use strictly increasing timestamps. The first and last observations must be within five seconds of the endpoints and inside the window. Supply real observations only.

```json
[{"id":"replace-with-id","symbol":"OANDA:XAUUSD","provider":"TradingView (OANDA:XAUUSD)","path":[[1741000000000,2900.10,2900.30],[1741000001000,2900.12,2900.32]]}]
```

The file limit is 32 MB. Imported paths are labelled and used only for replay. Replay evaluates quotes in order, never interpolates prices, and cannot determine what happened between observations. A recorded signal can be hypothetical even when a quote is genuine. The selector requires a recorded executable entry. Tick histories are stored in this browser's IndexedDB for up to 200 signals. The local storage fallback only holds summaries and the latest observation. Deleting signals, eviction and clearing site data can remove history. Export regularly.

## Qualification and recovery

The central paper router compares outcomes within engine, provider, instrument, direction and regime. It uses at most 60 non-overlapping outcomes in the previous 90 days, a minimum of 30, and at least five in the four-hour UTC session. The most recent third is evaluated separately. Both segments must have positive average R after modelled commission and slippage and a 2.58 standard-error deduction. This is a screening heuristic. Repeated evaluation and selection mean it cannot establish a 99% success probability. Independently evaluate any change on later unseen fills.

A live candidate still needs opposing price checks, a fresh calendar, 25 consecutive closed one-minute bars, directional momentum, capital limits, current Decision Engine approval and successful application QA. A server cold start needs time to collect bars. Quote counts measure observed activity only. Traded dollar volume and order-book depth require separate verified sources. The daemon's independent volume gate stays closed without that evidence.

Run the server with npm run dev for development or npm run build followed by npm start with NODE_ENV set to production. Set SPOT_RECORD_ALWAYS=1 to collect quotes while no browser is connected. The server stores up to 1,500 buckets per symbol and interval in .spot-bars.json every minute. Use one writer per working directory. GET /api/health reports fresh source counts and archive status. An invalid archive is ignored and preserved for review. Move it aside after investigation to resume snapshots. Poll timestamps are observation times when the provider supplies no exchange timestamp.

The open app checks freshness every second, retries failed hydration and journal subscriptions, and runs the acceptance suite on startup and every 15 minutes. npm run check runs TypeScript, regression tests, and an in-memory build once. npm run monitor checks project files every minute, repeats checks on change or failure and hourly, and prints results. Keep this separate foreground process running for continuous checks. It never deploys changes, rewrites code or submits orders. It is not installed as a Windows service. npm run test:browser needs a production build and Microsoft Edge.

## Broker guard

External dispatch requires explicit confirmation, an independent server book and BROKER_CONTRACT_JSON in the server environment. Missing configuration blocks dispatch. Populate the fields below from the connected account and current contract. The numbers are illustrative only. The profile is static and cannot confirm current buying power or outstanding broker positions.

```json
{"symbol":"XAUUSD","currency":"USD","feed":"MT5:XAUUSD","balance":10000,"equity":9800,"riskPercent":0.5,"leverage":100,"maxSpread":0.35,"contractSize":100,"minLotSize":0.01,"maxLotSize":1,"lotStep":0.01,"commissionPerLot":7,"defaultSlippage":0.15}
```

The bridge supports two-decimal prices and lot sizes. Confirm broker rules and actual execution independently. A successful webhook response only acknowledges delivery. No live account synchronization or fill guarantee is implied.
