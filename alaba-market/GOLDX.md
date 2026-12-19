# GOLDX local terminal

Run `node supervise.mjs` from alaba-market after `npm run build`. Open http://127.0.0.1:3000. The supervisor restarts failed workers. Keep the terminal, supervisor and machine awake. The five engines share one paper account. A pinned MT5 demo can also receive automatic entries.

## Operations

- A qualified research signal can still fail confirmation, spread, news, sample or risk checks. Open Outcomes to compare the setup ID with the fill and exit. The research and paper totals have different denominators.
- Select Enable alerts in each open dashboard session. Desktop alerts require browser permission. Audio depends on browser playback policy. Windows background alerts run independently through the local supervisor. Mute Windows alerts separately in the demo panel.
- Forecast targets are conditional. A stop at entry can still lose money after costs and gaps. Inspect execution logs and fills.
- Source selection changes the dashboard. The paper worker independently selects eligible data and stays with the position provider while open.
- Use the local demo reader with MT5 running, signed in to demo, with XAUUSDm visible. Set MT5_GOLD_SYMBOL for another visible gold symbol. Leave MT5_BRIDGE_URL unset for this mode. The upstream bridge modal is for a separate remote service.
- The local HTTPS mirror serves GET /health and /market/snapshot at https://127.0.0.1:3443. Supply X-Bridge-Token from the ignored .env.goldx file. Pin .env.goldx.crt in the client. The mirror has no trading or WebSocket route. A 401 indicates missing or incorrect authentication. A 503 indicates no fresh demo snapshot. Keep .env.goldx.key private.
- The local certificate lasts 365 days. For a new installation or rotation, generate a new TLS certificate and key with localhost and 127.0.0.1 subject alternative names, then replace the two certificate files and generate a fresh random MT5_BRIDGE_TOKEN of at least 32 characters in .env.goldx. Restart when flat and update clients.

## Optional AI audits



## Release checks

### Local audit and paper observations

On this Windows installation, GOLDX uses the CPU build of Ollama in `%LOCALAPPDATA%\GOLDX\ollama-0.40.23` and the model store in `%LOCALAPPDATA%\GOLDX\models`. The supervisor starts the local service on loopback when needed. The binaries, model weights and local settings are outside Git. The ignored `.env` selects `AUDIT_PROVIDER=auto` and `OLLAMA_MODEL=smollm2:135m`. After changing provider settings, restart the server when the paper account is flat. Use **Check AI connections** to verify provider responses. The local model can select a recorded audit failure for review. Its response cannot approve a setup, change prices or place an order.

The approval journal in **Outcomes** tracks observed engine plans separately from the simulated account. Browser approvals are queued locally and retried when the server reconnects. Server monitoring needs a matching provider, symbol and fresh two-sided book. A missed entry expires after 60 seconds. A stop or TP1 crossing before entry invalidates the observation. Gaps remain marked incomplete. The app labels projected TP3 levels when the engine supplied only two targets. Use **Download full journal** to review all saved entries including earlier exits. The live panel summarizes open plans and the latest completed observation.

The paper selector now retests the chronological holdout with one extra spread of execution cost. It rejects late entries after breakeven or TP1, stop-risk increases over 15%, or entry drift beyond 20% of the original TP1 distance. A loss pause applies when at least two of the last three same-direction closes on the symbol occurred at a loss within an hour and the recent net result is negative. These are conservative filters pending forward validation. Keep observed approvals, paper fills and shadow simulations separate when calculating results.

### Verification commands

Run npm run lint, npm test, npm run build, and npm run test:browser. The browser test uses Edge and an isolated QA server. Check /api/eye and /api/paper for live status separately. Before considering demo order routing, add broker-side account checks, a duplicate-order guard and ticket reconciliation with the broker ledger.
Use OLLAMA_MODEL for local audit inference or AUDIT_PROVIDER=local for deterministic review.

## GOLDX demo launch

Keep MT5, Windows and the local supervisor running. The browser may close. The supervisor starts the quote reader and the separate demo gateway. The token-protected HTTPS mirror stays read-only.

1. On Windows use Python 3.12 with MetaTrader5 and install the toast dependencies with **py -3.12 -m pip install --target .goldx-notify windows-toasts==1.4.0**. Set GOLDX_TITLE, GOLDX_BODY and GOLDX_EVENT for one notification test and run **py -3.12 goldx_notify.py --register** once for the current Windows user.
2. With the intended demo account connected and no open gold exposure, run **py -3.12 goldx_demo.py --bind-demo**. This checks a hypothetical order and saves a fingerprint locally. Never copy the pin to a different account. Start the supervisor after building the dashboard.
3. Check the live account card. Pause demo blocks new submissions. Paper pause also blocks new entries. Neither control closes a broker position. Manage existing broker positions directly in MT5.
4. A validated MT5 paper entry must pass the evidence threshold (at least 30 matching historical outcomes), time, quote, news, cost and risk gates and receive independent confirmation. The broker request uses the minimum lot up to 0.01, the initial protective stop and TP1. The demo manager requests an entry stop at +1R and trails one initial risk unit behind price from +1.25R, without loosening the stop. Fees and slippage can still cause a loss. Broker and simulated exits are recorded separately. The desk records the submission result. Confirm fills and exit history in MT5. An ambiguous response should be reconciled in MT5 before resuming.
5. Check Activity for server alerts and delivery attempts. Retries run up to three times while the supervisor and Windows session are available. Browser-only forecasts and local previews need a running browser. The local paper, demo and notification files contain private data. Keep them out of source control.

## Research and recovery

The local terminal samples the first scored candidate in each eligible minute. An observation ends on a stop, TP1, 30-minute timeout, or a gap exceeding five seconds. The Performance panel excludes gaps and overlaps from comparison. Estimated charges apply to replay only. No observation is treated as a confirmed trade or broker authorization.

Refresh the local research report with **py -3.12 -B goldx_history.py** and **node --import tsx replay.mjs** in sequence. The server reads a successful report within a minute. Run this on a separate machine or outside busy sessions if memory is limited. The replay uses MT5 bid candles and bid/ask ticks with default research limits and no historical news or independent peer feed. The decision profile includes rejected levels, so its results cannot be interpreted as a strategy return. R is the initial price risk of one hypothetical trade. The target frequency is measured within 30 minutes. Lower Brier error means a closer probability estimate. No fitted score automatically changes the live qualification rule.

## Unattended Windows session

On this PC, Task Scheduler runs **GOLDX Demo Supervisor** when the configured user signs in. The worker is precompiled by **npm run build**. The supervisor falls back to the TypeScript entry if a source changed after compilation. The task restarts on failure, and the supervisor checks the worker pulse. Keep the user session signed in and the machine awake. To stop new orders, pause demo entries in GOLDX and check existing exposure directly in MT5 before maintenance. Closing the browser leaves the server active.

Private files in **%LOCALAPPDATA%/GOLDX/runtime** include desk.sqlite, study.sqlite and quotes.sqlite. The first database stores orders, one-time claims, alerts and daily WAT reports. Activity shows the most recent notifications and orders. The original desk and temporary journal remain migration sources only. Preserve the entire runtime directory and account pin. Never delete the databases to clear an order fault. Use the SQLite online backup API while running. A missing broker acknowledgement blocks resubmission while the reconciler searches exact order tags. Verify any unmatched exposure against MT5 before resuming.

The first session imports recent same-account broker ticks. Later recording runs about every two seconds and retains seven days. After an interruption the recorder requests up to 24 hours of missed ticks. Backfilled prices are research-only. Any remaining five-second quote gap blocks that path. Daily reports roll over at midnight in Lagos and update each minute. The Performance panel compares threshold alternatives and counts stop timing and reversals. These estimates cannot authorize execution.

**node stability.mjs --report** reads the current stability run. **node stability.mjs** continues the local 24-hour sample log if interrupted. Review missed intervals, stale responses, storage faults, and broker fills separately. The monitor never submits orders. Run **npm test** and **py -3.12 -B test_goldx_demo.py** for offline regression checks.
