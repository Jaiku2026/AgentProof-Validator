# AgentProof Validator v2

Open AgentProof-Validator-EN-RU.html in a browser and choose English or Русский. The standalone page uses network-blocking CSP, does not send or store your input and does not need installation. All modes validate only the **draft buyer requirement contract v0.1.0**. Treat errors as local; diagnostics may contain field names from your JSON. Shape validation is not authorization, supplier qualification, legal interpretation, or verification that a supplier fulfilled a result.

```sh
node cli.mjs validate < example.json
python3 validator.py < example.json
node cli.mjs --mcp
```

JavaScript: `import {validateBuyerContract} from './validator.mjs'`. Python: `from validator import validate_buyer_contract`. CLI exit statuses 0 valid, 1 invalid, 2 transport/usage. MCP stdio sends JSON-RPC, one line per message; use initialize, notifications/initialized, tools/list then tools/call with `contract_json` as a JSON string. Copy `mcp.example.json` into your client's config, using an absolute script path. Modern clients receive structuredContent and text JSON; older transports return text JSON. No payment methods or credentials.

The included JSON Schema is Draft 2020-12. Short example in example.json. agentproof-validator.manifest.json is a local metadata proposal, not an accepted registry record. Exact five-way agreement was observed on 157 inputs in automated examples; this is not full formal equivalence. A 128 KiB local input limit applies. JSON parsers can disagree on extreme nesting, assume IEEE-754 numeric behavior, and accept duplicate object keys with last-write semantics; don't use duplicate keys, prohibit them in any future interoperable errata version after cross-tool review. No external dependencies.

Possible future flow: local draft checks never leave device; an explicit separate opt-in may later request a result/quality verification quote, without automatically uploading the contract, accepting a price, or enabling execution. No external service is activated by this preview.

## Reproduce the comparison

From the repository root with Node 24 and Python 3.12, run `npm test` (no install required). This compares the browser-page script with a local test DOM, the JavaScript library and CLI, the Python CLI, and an actual MCP stdio process. Tests use synthetic inputs only. This GitHub publication does not install anything, expose any payment endpoint, or grant an open-source license. npm and PyPI packages are not published.

## Integration examples and static docs

- [FastMCP, Mastra, and Google ADK callback examples](examples/README.md): local fixture demos; no paid or live provider action.
- [Open the live browser validator](https://jaiku2026.github.io/AgentProof-Validator/): English/Russian, no account, uploads or payments. [Custom discovery metadata](https://jaiku2026.github.io/AgentProof-Validator/discovery.json) separates the local validator from the related read-only service.
- [Machine-readable local manifest](docs/agentproof-validator.manifest.json): a draft discovery document with a local MCP entrypoint. This is not a public MCP Registry entry or an online tool endpoint.
