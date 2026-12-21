"""Pure Google ADK-compatible callback demo. No Google SDK import or model call."""
from types import SimpleNamespace
from fastmcp_demo import ROWS, check


def after_tool_callback(tool, args, tool_context, tool_response):
    if getattr(tool,"name",None)!="get_quote" or not isinstance(tool_response,dict):
        return None  # ADK preserves the original
    if not ({"currency","amount"} & tool_response.keys()):
        return None  # preserve nonquote envelopes; not a verified result
    verdict=check(tool_response,ROWS["contract"])
    if verdict=="match":
        return None
    # Deliberately omit the unusable supplier data and never change authorization.
    return {"agentproof_status": verdict}


if __name__=="__main__":
    tool=SimpleNamespace(name="get_quote")
    for row in ROWS["cases"]:
        kind=row["kind"]
        response=row.get("raw",{"fixture_status":kind})
        result=after_tool_callback(tool,{},None,response)
        expected=row["expected"]
        wanted={"agentproof_status":expected} if expected in ("buyer_mismatch","native_error") else None
        assert result==wanted,row["id"]
    assert after_tool_callback(tool,{},None,"not a JSON envelope") is None
    assert after_tool_callback(SimpleNamespace(name="unrelated"),{},None,{"currency":"PLN","amount":7}) is None
    print("Google ADK callback direct-call: 16 cases passed; ADK not installed or invoked")
