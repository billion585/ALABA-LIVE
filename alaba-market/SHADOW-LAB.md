# Shadow lab and optional AI

Open the server paper desk and expand **Shadow lab**. The service samples one rejected decision at a time when paper analysis reaches the validator. It skips paused entries, open positions, missing history, stale quotes, news blocks and earlier safety checks. Its hypothetical direction comes from the last closed M1 body. It does not reproduce a rejected engine's proposed order.

Each observation uses the current ask for a buy or bid for a sell and marks the opposite side on subsequent samples. One R is the median range of the latest 25 closed minutes. The model charges the configured slippage and round-trip commission and caps gains at 1.5R. Adverse gaps can exceed 1R. Sampling runs on the server loop, so moves between samples are unknown. A gap over five seconds invalidates a path. The rolling archive holds up to 1,500 paths and checkpoints every 15 samples and at start and close. Export before older records roll off.

The delayed comparison requires both sides to advance on two consecutive observations in the first 15 seconds. It exits by the original observation deadline or earlier bracket closure. Untriggered entries earn zero for the paired comparison. Results are estimates. Newest-third evaluation is rolling and cannot serve as an untouched final test. A research shortlist requires 60 samples over five UTC dates and positive mean minus two standard errors on both partitions. Twenty recent outcomes averaging zero or less suspend the group. These are screening rules. No result changes an order or overrides a live gate.

## Market audit

The local deterministic report works without credentials. Set one provider in a server-only .env beside package.json and restart the supervised service when flat. Never paste keys into chat or use a VITE_ prefix. Use **Validation** then **Run market audit** on a fresh quote. The report shows the responding model, or LOCAL on fallback. The configured marker checks settings only.

- For local inference install [Ollama](https://ollama.com/download/windows), pull a model that fits your computer, check its exact tag with ollama list, then set AUDIT_PROVIDER=ollama and OLLAMA_MODEL to that tag. Use a locally installed model, avoiding cloud tags.
- For hosted inference create a key in the [Groq console](https://console.groq.com/keys). Set AUDIT_PROVIDER=groq, GROQ_API_KEY and GROQ_MODEL to a model available in the account. Check the [plan limits](https://console.groq.com/docs/rate-limits) before use.
- For [OpenAI](https://platform.openai.com/api-keys) set AUDIT_PROVIDER=openai, OPENAI_API_KEY and OPENAI_MODEL to an available Responses API text model. API usage may incur a charge.
- Set AUDIT_PROVIDER=local to keep the market audit deterministic. Leaving the selector blank preserves the older selection logic. Separate Gemini tools have their own settings.

The selected provider receives validation status, regime, bias and failed gate names on an audit request. The adapters omit balances, account IDs and quote paths. Generated text can be wrong. Review the underlying gates. No language model has trading authority.
