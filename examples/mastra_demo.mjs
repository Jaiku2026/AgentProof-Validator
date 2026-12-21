// Mastra createTool example. All provider data is synthetic; it does not call a model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const kit=process.env.AF_VALIDATOR_JS;
const {validateBuyerContract}=await import(kit ? pathToFileURL(kit) : new URL("../validator.mjs",import.meta.url));
const table=JSON.parse(await readFile(new URL("./fixtures.json",import.meta.url),"utf8"));
function exactKeys(v, keys){
  return !!v && typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join("|")===[...keys].sort().join("|");
}
function native(raw){
  return exactKeys(raw,["currency","amount"])&&typeof raw.currency==="string"&&Number.isSafeInteger(raw.amount)&&raw.amount>=0;
}
function check(raw,contract){
  if(!validateBuyerContract(JSON.stringify(contract)).valid||
     !exactKeys(contract,["version","operation","format","rules"])||
     contract.operation!=="get_quote"||contract.format!=="json"||contract.rules.length!==1) return "unsupported_contract";
  const rule=contract.rules[0];
  if(!exactKeys(rule,["path","op","value"])||rule.path!=="/currency"||rule.op!=="equals"||typeof rule.value!=="string") return "unsupported_contract";
  if(!native(raw))return "native_error";
  return raw.currency===rule.value?"match":"buyer_mismatch";
}
for(const row of table.cases) assert.equal(row.kind==="result"?check(row.raw,table.contract):row.kind,row.expected,row.id);
assert.equal(check(table.cases[0].raw,{...table.contract,maxAgeSeconds:5}),"unsupported_contract");
console.log(`Mastra example, pure: ${table.cases.length} cases + 1 unsupported-contract assertion`);
if(process.argv.includes("--sdk")){
  const [{createTool},{z}]=await Promise.all([import("@mastra/core/tools"), import("zod")]);
  const outputSchema=z.object({currency:z.string(),amount:z.number().int().nonnegative()}).strict();
  const make=(guard)=>createTool({
    id:guard?"get_quote_guarded":"get_quote",
    description:"Returns a synthetic read-only quote for a local fixture.",
    inputSchema:z.object({case_id:z.string()}), outputSchema,
    execute:async({case_id})=>{
      const row=table.cases.find(x=>x.id===case_id);
      if(!row||row.kind!=="result")throw new Error(row?.kind??"missing_fixture");
      const native=outputSchema.safeParse(row.raw);
      if(!native.success)throw new Error("native_error");
      if(guard){
        const decision=check(native.data,table.contract);
        if(decision!=="match") throw new Error(decision);
      }
      return native.data;
    }
  });
  const fixtures=table.cases.filter(r=>r.kind!=="clarification");
  for(const guard of [false,true]){
    const tool=make(guard);
    for(const row of fixtures){
      const expected=(!guard&&row.expected==="buyer_mismatch")?"match":row.expected;
      if(expected==="match")assert.deepEqual(await tool.execute({case_id:row.id},{}),row.raw);
      else {
        let failure=null;
        try {
          const outcome=await tool.execute({case_id:row.id},{});
          if(outcome?.error === true) failure=JSON.stringify(outcome);
        } catch(e) { failure=String(e); }
        assert.equal(typeof failure,"string",row.id);
        assert.match(failure,new RegExp(expected),row.id);
      }
    }
  }
  console.log(`Mastra SDK createTool.execute: ${fixtures.length*2} paired calls passed; no agent/model runtime`);
}
