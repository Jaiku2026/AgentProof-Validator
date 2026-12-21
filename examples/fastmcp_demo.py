"""Read-only FastMCP example. All provider data is synthetic."""
import asyncio
import json
import sys
from pathlib import Path
from validator import validate_buyer_contract

ROWS = json.loads(Path(__file__).with_name("fixtures.json").read_text())

def native(raw):
    return isinstance(raw, dict) and set(raw)=={"currency","amount"} and isinstance(raw["currency"], str) and type(raw["amount"]) is int and 0 <= raw["amount"] <= 9007199254740991

def check(raw, contract):
    try:
        diagnostic = validate_buyer_contract(json.dumps(contract, ensure_ascii=True, allow_nan=False))
    except (ValueError,TypeError):
        return "unsupported_contract"
    if (not diagnostic["valid"] or set(contract)!={"version","operation","format","rules"}
        or contract["operation"]!="get_quote" or contract["format"]!="json" or len(contract["rules"])!=1):
        return "unsupported_contract"
    rule = contract["rules"][0]
    if set(rule)!={"path","op","value"} or rule["path"]!="/currency" or rule["op"]!="equals" or not isinstance(rule["value"], str):
        return "unsupported_contract"
    if not native(raw):
        return "native_error"
    return "match" if raw["currency"]==rule["value"] else "buyer_mismatch"

def fixtures():
    actual=[]
    for row in ROWS["cases"]:
        got = (row["kind"] if row["kind"]!="result" else check(row["raw"],ROWS["contract"]))
        assert got == row["expected"], row["id"]
        actual.append(got)
    unsupported=dict(ROWS["contract"], maxAgeSeconds=5)
    assert check(ROWS["cases"][0]["raw"],unsupported) == "unsupported_contract"
    print(f"FastMCP example, pure: {len(actual)} cases + 1 unsupported-contract assertion")

async def sdk_smoke():
    from fastmcp import FastMCP, Client
    from fastmcp.exceptions import ToolError
    from fastmcp.server.middleware import Middleware
    class BuyerGuard(Middleware):
        async def on_call_tool(self, context, call_next):
            result = await call_next(context)  # let native errors propagate
            if context.message.name != "get_quote":
                return result
            structured = result.structured_content
            if structured is None:  # no attempt to interpret a text or clarification envelope
                return result
            verdict=check(structured,ROWS["contract"])
            if verdict != "match":
                raise ToolError(verdict)
            return result
    async def observe(enabled):
        app=FastMCP("read-only fictitious quotes")
        if enabled:
            app.add_middleware(BuyerGuard())
        @app.tool(name="get_quote")
        def get_quote(case_id: str) -> dict:
            row=next(row for row in ROWS["cases"] if row["id"]==case_id)
            if row["kind"] == "provider_error":
                raise ToolError("fixture_provider_error")
            if row["kind"] != "result":
                raise ToolError("use pure fixture for unsupported envelope")
            if not native(row["raw"]):
                raise ToolError("native_error")
            return row["raw"]
        @app.tool
        def not_a_quote() -> str:
            return "keep original"
        async with Client(app) as client:  # documented in-memory transport, no server port
            got=[]
            for row in ROWS["cases"]:
                if row["kind"] == "clarification":
                    continue
                try:
                    result=await client.call_tool("get_quote",{"case_id":row["id"]})
                    assert result.data == row["raw"]
                    got.append("match")
                except ToolError as e:
                    for label in ["fixture_provider_error","buyer_mismatch","native_error"]:
                        if label in str(e):
                            got.append("provider_error" if label=="fixture_provider_error" else label)
                            break
                    else:
                        raise
            assert (await client.call_tool("not_a_quote",{})).data == "keep original"
            return got
    cases=[row for row in ROWS["cases"] if row["kind"]!="clarification"]
    assert await observe(False) == ["match" if row["expected"]=="buyer_mismatch" else row["expected"] for row in cases]
    assert await observe(True) == [row["expected"] for row in cases]
    print(f"FastMCP SDK in-memory: {len(cases)*2} paired calls + 2 unrelated calls passed; native elicitation not run")

if __name__=="__main__":
    fixtures()
    if "--sdk" in sys.argv:
        asyncio.run(sdk_smoke())
