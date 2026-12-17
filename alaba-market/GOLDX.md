# GOLDX local terminal

Run `node supervise.mjs` from alaba-market after `npm run build`. Open http://127.0.0.1:3000. The supervisor restarts failed workers. Keep the terminal, supervisor and machine awake. The server manages one simulated account shared by the five engines.

## Operations

- A qualified research signal can still fail confirmation, spread, news, sample or risk checks. Open Outcomes to compare the setup ID with the fill and exit. The research and paper totals have different denominators.
- Select Enable alerts in each open dashboard session. Desktop alerts require browser permission. Audio depends on browser playback policy. There is no delivery service for closed browsers.
- Forecast targets are conditional. A stop at entry can still lose money after costs and gaps. Inspect execution logs and fills.
- Source selection changes the dashboard. The paper worker independently selects eligible data and stays with the position provider while open.
- Use the local demo reader with MT5 running, signed in to demo, with XAUUSDm visible. Set MT5_GOLD_SYMBOL for another visible gold symbol. Leave MT5_BRIDGE_URL unset for this mode. The upstream bridge modal is for a separate remote service.
- The local HTTPS mirror serves GET /health and /market/snapshot at https://127.0.0.1:3443. Supply X-Bridge-Token from the ignored .env.goldx file. Pin .env.goldx.crt in the client. The mirror has no trading or WebSocket route. A 401 indicates missing or incorrect authentication. A 503 indicates no fresh demo snapshot. Keep .env.goldx.key private.
- The local certificate lasts 365 days. For a new installation or rotation, generate a new TLS certificate and key with localhost and 127.0.0.1 subject alternative names, then replace the two certificate files and generate a fresh random MT5_BRIDGE_TOKEN of at least 32 characters in .env.goldx. Restart when flat and update clients.

## Optional AI audits

Set credentials only in the server .env. Use OPENAI_API_KEY and OPENAI_MODEL, GROQ_API_KEY and GROQ_MODEL, or OLLAMA_MODEL with the model installed on localhost port 11434. Select AUDIT_PROVIDER=openai, groq or ollama. On a failed audit the server tries other configured providers. Configure only providers permitted to receive the summary of validation failures, direction, status and regime. AUDIT_PROVIDER=local keeps these audits deterministic. No AI audit may issue orders or bypass validation.

## Release checks

### Local audit and paper observations

On this Windows installation, GOLDX uses the CPU build of Ollama in `%LOCALAPPDATA%\GOLDX\ollama-0.40.23` and the model store in `%LOCALAPPDATA%\GOLDX\models`. The supervisor starts the local service on loopback when needed. The binaries, model weights and local settings are outside Git. The ignored `.env` selects `AUDIT_PROVIDER=auto` and `OLLAMA_MODEL=smollm2:135m`. After changing provider settings, restart the server when the paper account is flat. Use **Check AI connections** to verify provider responses. The local model can select a recorded audit failure for review. Its response cannot approve a setup, change prices or place an order.

The approval journal in **Outcomes** tracks observed engine plans separately from the simulated account. Browser approvals are queued locally and retried when the server reconnects. Server monitoring needs a matching provider, symbol and fresh two-sided book. A missed entry expires after 60 seconds. A stop or TP1 crossing before entry invalidates the observation. Gaps remain marked incomplete. The app labels projected TP3 levels when the engine supplied only two targets. Use **Download full journal** to review all saved entries including earlier exits. The live panel summarizes open plans and the latest completed observation.

The paper selector now retests the chronological holdout with one extra spread of execution cost. It rejects late entries after breakeven or TP1, stop-risk increases over 15%, or entry drift beyond 20% of the original TP1 distance. A loss pause applies when at least two of the last three same-direction closes on the symbol occurred at a loss within an hour and the recent net result is negative. These are conservative filters pending forward validation. Keep observed approvals, paper fills and shadow simulations separate when calculating results.

### Verification commands

Run npm run lint, npm test, npm run build, and npm run test:browser. The browser test uses Edge and an isolated QA server. Check /api/eye and /api/paper for live status separately. Before considering demo order routing, add broker-side account checks, a duplicate-order guard and ticket reconciliation with the broker ledger.
