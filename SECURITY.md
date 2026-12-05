# Security and data boundaries

This is a local research workspace. No login, broker execution, credential store or public multi-user backend is included. The optional Python server binds only to 127.0.0.1. Do not expose it to the internet or repurpose it as a hosted inference gateway.

- Browser imports are validated before replacing the recording. Limits constrain input rows/text but do not guarantee real-time performance on every device or hostile-input immunity.
- Labels and model output are escaped before HTML rendering. No model-produced HTML or tool commands are executed.
- The optional proxy rejects browser cross-origin calls and unknown citation IDs, whitelists request fields, caps sizes and uses timeouts. It is a local utility, not comprehensive service protection.
- Model prompts/schema checks do not eliminate prompt injection, hallucinations, or incorrect interpretations. Valid references do not prove truth.
- The model has no broker/OS execution tools. Imported plan/notes are excluded from AI packets; observation text and symbol may still be sensitive.
- Use an actually local model and trusted runtime if you require local inference. The application cannot audit Ollama plugins, cloud-backed models or the operator's machine.
- No automatic persistence or upload. Explicit downloads/screenshots/reviews can contain sensitive trade details. Source labels in imports are not verified.
- No-hindsight mode is not an exam sandbox. The full recording is in memory and can be inspected with developer tools.
- Public examples must be synthetic or redistribution-permitted. Never add real tokens, PANs, account identifiers, credentials, private statements or licensed market data to Git.

The secret-pattern scan is heuristic, not proof of absence. Report a vulnerability privately through GitHub's private reporting feature if available; never include secrets in public issues.
