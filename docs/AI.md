# Optional local AI debrief

Replay, charts, studies, observations and training work without AI. The GitHub Pages demo is static and cannot run the local model proxy. Its AI button explains local setup if the endpoint is unavailable; no prewritten narrative is passed off as generated AI.

## Run locally

1. Build the site: `npm ci && npm run site`.
2. Install [Ollama](https://ollama.com/download) separately on your machine. Choose a model appropriate for your hardware and review its license. An example model is `qwen3:8b` (the proxy default); installing it may download several GB.
3. Start Ollama. If you choose that model, install it with `ollama pull qwen3:8b`.
4. Start the workspace:

```sh
python3 scripts/serve.py
```

Open http://127.0.0.1:4173. Click **Generate AI review** after observations appear. The proxy posts to fixed loopback `http://127.0.0.1:11434/api/chat`, without ambient HTTP proxies. It does not use any broker or cloud API keys. Stop the workspace with Ctrl+C.

Choose an already installed local model or another port:

```sh
MALKARI_OLLAMA_MODEL=your-installed-model MALKARI_REPLAY_PORT=4174 python3 scripts/serve.py
```

These are POSIX shell examples; PowerShell users can set `$env:MALKARI_OLLAMA_MODEL` and `$env:MALKARI_REPLAY_PORT` before starting Python.

Use a genuinely local model and your own trusted Ollama configuration for local processing. Choosing a cloud-backed model through an external runtime can change where processing happens; this application cannot audit your model runtime.

## Data path

Browser → same-origin `/api/review` → loopback Ollama → checked JSON → browser. Requests require JSON, are size-bounded, and the loopback proxy rejects mismatched browser Origin/Host. This is a local utility; it is not a publicly deployable authenticated service.

The proxy forwards only symbol, cutoff and up to 100 whitelisted observation rows. It excludes raw trade plans, bookmark notes, full market recordings and arbitrary extra fields. Observation reasons/source-derived text may still contain sensitive material supplied in an import. Review your inputs.

Each model finding must cite existing observation IDs. Unknown IDs, malformed JSON and oversized outputs are rejected. Empty evidence produces an explicit no-evidence response without invoking the model. Browser responses are discarded if the cursor/session changed during generation.

Server timeout: 60s; UI timeout: 65s. Slow/missing models, unsupported output, disconnected runtime or insufficient hardware leave deterministic replay available. An ID-valid explanation may still be wrong. Check the measured events yourself. Prompt instructions and schema checks do not eliminate prompt injection or hallucinations.

## Verification

Automated tests use a controlled model response to verify the adapter, input boundaries, citations and failure paths. They do not certify a particular model's financial reasoning or benchmark inference performance. Model weights are not bundled or downloaded automatically.

References: [Ollama chat API](https://docs.ollama.com/api/chat), [structured outputs](https://docs.ollama.com/capabilities/structured-outputs).
