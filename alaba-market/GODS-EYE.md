# GOD’s Eye operations

## Local startup

Use a single instance of node supervise.mjs from the application directory after npm run build. The supervisor runs the paper server on 127.0.0.1 port 3000, checks the worker every ten seconds and restarts only its own child after four consecutive missed checks. Provider outages and market closures do not trigger process restarts.

For automatic Windows recovery, use Task Scheduler with a trigger at sign-in for the account that runs MetaTrader. Set the program to the full path of node.exe and the argument to the quoted absolute path of supervise.mjs. Set Start in to the application directory. Select Run only when user is logged on, no elevation, delay 30 seconds, restart on failure after one minute and do not start a second instance. Disable the task duration limit. Test after a planned restart with no open positions. A sleeping workstation cannot collect ticks.

Use Python 3.12 and the MetaTrader5 package with the installed terminal. MT5_TERMINAL and MT5_GOLD_SYMBOL are optional process environment overrides. Defaults are the standard Windows terminal location and XAUUSDm. MT5_READ_ONLY is enabled by the supervisor. The adapter never calls trading functions. A configured external bridge takes precedence.

## Recovery and data quality

Review the panel’s recent checks. Strategy QA runs every 15 minutes. The separate npm run monitor command checks source changes, tests and an in-memory build. It does not deploy edits. Keep an offline backup of .paper-3000.json and .spot-bars.json while the server is stopped. Retained hashed assets keep existing tabs compatible across builds. Remove obsolete builds only during planned maintenance with tabs closed.

The MT5 import uses completed broker bid candles and tick volume before the first live observation. Live observations use mid prices and counts. Do not treat these as tick replay. The server paper ledger is separate from the browser journal. Missing intervals break the learning window. Never substitute fabricated ticks.

For cloud access, open Firebase Authentication settings for confident-rig-35gvv. Add only the local hostnames in use, localhost and 127.0.0.1, without port or protocol. Enable Google sign-in. Allow one minute for the next configuration check. Sign in on the same origin and confirm both listeners report server data. Verify an actual saved trade after reload before relying on writes.

## Forward evaluation

Freeze a strategy version and account settings for a prospective observation window. Record all signals, blocked reasons, open positions and closed outcomes. Keep imported history and training separate from later evaluation. Review at least 100 closed paper trades across at least 30 trading days as a first checkpoint, with separate session and regime breakdowns. Document broker commission, slippage and missing fills. Compare the untouched next window to the prior window. Use net expectancy, drawdown and losing streaks alongside win rate. Compare with independent broker statements before making profitability claims. Paper execution cannot establish actual broker fills.
