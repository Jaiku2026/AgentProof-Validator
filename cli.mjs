import { once } from 'node:events';
import { stdin, stdout, stderr } from 'node:process';
import { TextDecoder } from 'node:util';
import { validateBuyerContract } from './validator.mjs';

const MAX_CONTRACT_BYTES = 131072;
const MAX_FRAME_BYTES = 1048576;
const CURRENT = '2025-11-25';
const SUPPORTED = new Set([CURRENT, '2025-06-18', '2025-03-26', '2024-11-05']);
const hasStructured = version => version===CURRENT || version==='2025-06-18';
const TOOL_NAME = 'validate_buyer_contract';
const decode = b => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (o,k) => Object.hasOwn(o,k);
const errorResult = keyword => ({ valid:false, errors:[{path:'', keyword}] });
const tool = {
  name: TOOL_NAME, title:'Validate a buyer contract',
  description:'Validate JSON text against the AgentProof draft buyer contract locally. Checks schema only; no provider evaluation, payment, or execution.',
  inputSchema:{ type:'object', properties:{contract_json:{type:'string', description:'UTF-8 JSON text, at most 131072 bytes.'}}, required:['contract_json'], additionalProperties:false },
  outputSchema:{type:'object', properties:{valid:{type:'boolean'},errors:{type:'array',items:{type:'object',properties:{path:{type:'string'},keyword:{type:'string'},property:{type:'string'}},required:['path','keyword'],additionalProperties:false}}},required:['valid','errors'],additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
};
const send = async obj => { if (!stdout.write(JSON.stringify(obj)+'\n')) await once(stdout,'drain'); };

async function readContract() {
  let n=0; const parts=[];
  for await (const part of stdin) {
    n+=part.length;
    if(n>MAX_CONTRACT_BYTES)return errorResult('inputSize');
    parts.push(part);
  }
  let text;
  try{text=decode(Buffer.concat(parts,n));}catch{return errorResult('encoding');}
  return validateBuyerContract(text);
}
async function* frames() {
  let parts=[], n=0, oversized=false;
  for await(const chunk of stdin){
    for(let start=0;start<chunk.length;){
      const nl=chunk.indexOf(10,start), stop=nl<0?chunk.length:nl;
      if(!oversized){
        const part=chunk.subarray(start,stop);n+=part.length;
        if(n>MAX_FRAME_BYTES){oversized=true;parts=[];} else if(part.length)parts.push(part);
      }
      if(nl>=0){
        yield oversized?null:Buffer.concat(parts,n);
        parts=[];n=0;oversized=false;
      }
      start=nl<0?chunk.length:nl+1;
    }
  }
  if(oversized||n)yield oversized?null:Buffer.concat(parts,n);
}

export async function serve() {
  let phase=0;
  let activeVersion=CURRENT;
  const fail=(id,code,message)=>send({jsonrpc:'2.0',id,error:{code,message}});
  const ok=(id,result)=>send({jsonrpc:'2.0',id,result});
  for await(const frame of frames()){
    if(frame===null){await fail(null,-32700,'Frame exceeds the local size limit');continue;}
    if(frame.length===0)continue;
    let msg;try{msg=JSON.parse(decode(frame));}catch{await fail(null,-32700,'Invalid JSON-RPC frame');continue;}
    if(!object(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string'){
      await fail(null,-32600,'Invalid JSON-RPC request');continue;
    }
    const hasId=own(msg,'id'),id=msg.id;
    if(!hasId){
      if(msg.method==='notifications/initialized'&&phase===1)phase=2;
      continue;
    }
    if(typeof id!=='string'&&!Number.isSafeInteger(id)){await fail(null,-32600,'Invalid request ID');continue;}
    if(msg.method==='initialize'){
      if(phase!==0||!object(msg.params)||typeof msg.params.protocolVersion!=='string'){
        await fail(id,-32602,'Expected initialize protocolVersion');continue;
      }
      activeVersion=SUPPORTED.has(msg.params.protocolVersion)?msg.params.protocolVersion:CURRENT;
      phase=1;
      await ok(id,{protocolVersion:activeVersion,capabilities:{tools:{}},serverInfo:{name:'agentproof-contract-validator',version:'0.2.0'}});
    } else if(msg.method==='ping'){
      await ok(id,{});
    } else if(phase!==2){
      await fail(id,-32002,'Complete MCP initialization first');
    } else if(msg.method==='tools/list'){
      if(!hasStructured(activeVersion)){
        const {name,description,inputSchema}=tool; await ok(id,{tools:[{name,description,inputSchema}]});
      }else await ok(id,{tools:[tool]});
    } else if(msg.method==='tools/call'){
      const p=msg.params,a=p?.arguments;
      if(!object(p)||p.name!==TOOL_NAME||!object(a)||Object.keys(a).length!==1||!own(a,'contract_json')||typeof a.contract_json!=='string'){
        await fail(id,-32602,'Expected validate_buyer_contract and a contract_json string');continue;
      }
      const result=validateBuyerContract(a.contract_json);
      const envelope={content:[{type:'text',text:JSON.stringify(result)}],isError:false};
      if(hasStructured(activeVersion))envelope.structuredContent=result;
      await ok(id,envelope);
    } else {
      await fail(id,-32601,'Method not found');
    }
  }
}
try {
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--mcp') await serve();
  else if(args.length===0||(args.length===1&&args[0]==='validate')){
    const r=await readContract();
    await send(r); process.exitCode=r.valid?0:1;
  } else {
    stderr.write('Usage: node cli.mjs [validate|--mcp]\n'); process.exitCode=2;
  }
} catch {
  stderr.write('AgentProof local transport failed.\n'); process.exitCode=2;
}
