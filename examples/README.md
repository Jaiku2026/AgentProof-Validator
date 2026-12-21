# AgentProof Validator: local SDK examples

These examples compare a fake quote accepted by its own output structure with the buyer's separate currency rule. A quote in the wrong currency is flagged before use. They do not execute a purchase, verify a supplier, or make a network request. They recognize one contract rule, exact equality for the quote's currency, and report other rules as unsupported.

## Run locally

Run from `examples/` inside this repository. Python 3.12 and Node 24 were used; the parent directory contains the validator. Tests without SDKs:

```sh
PYTHONPATH=.. python3 fastmcp_demo.py
node mastra_demo.mjs
PYTHONPATH=.. python3 adk_callback_demo.py
```

For the FastMCP and Mastra SDK runs, install the pinned public packages into a disposable local environment. Package installation needs network access; the demos, once installed, do not. No API key, account or paid service is required:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install fastmcp==3.4.16
npm install --no-audit --no-fund --save-exact @mastra/core@1.91.0 zod@4.6.7
PYTHONPATH=.. .venv/bin/python fastmcp_demo.py --sdk
node mastra_demo.mjs --sdk
```

- **FastMCP 3.4.16:** in-memory client/server, 28 local calls including two unrelated calls. No port or remote endpoint is required.
- **Mastra 1.91.0 and Zod 4.6.7:** 26 direct SDK tool calls; no model, agent server or provider account.
- **Google ADK callback:** 16 direct Python checks of an example callback; the actual Google ADK runtime was not run. It is an optional additional example, not a verified SDK integration.

The fixture's clarification test is illustrative; neither SDK test exercises real elicitation or authorization. Four valid quotes pass per SDK; four valid-looking wrong-currency quotes are caught by the buyer rule. These are synthetic inputs, not evidence of provider quality or production performance.

Upstream guides: [FastMCP middleware](https://github.com/PrefectHQ/fastmcp/blob/main/docs/servers/middleware.mdx), [Mastra tools](https://mastra.ai/docs/agents/tools), [Google ADK callbacks](https://github.com/google/adk-docs/blob/main/docs/callbacks/types-of-callbacks.md).