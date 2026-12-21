import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {validateBuyerContract} from './validator.mjs';
const web=readFileSync('AgentProof-Validator-EN-RU.html','utf8');
assert.match(web,/connect-src 'none'/);
assert.match(web,/form-action 'none'/);
assert.doesNotMatch(web,/<script[^>]+src=|<iframe|<img[^>]+src=|<link[^>]+href=/i);
const els={}, actions={};
for(const id of ['lang','heading','scope','check','example','inputLabel','contract','verdict','result'])
 els[id]={value:(id==='lang'?'en':''),textContent:'',addEventListener:(evt,fn)=>{actions[id+':'+evt]=fn}};
const fakeDocument={documentElement:{},getElementById:id=>els[id]};
const trap=()=>{throw Error('unexpected network or storage access');};
Function('document','fetch','XMLHttpRequest','WebSocket','localStorage','sessionStorage','indexedDB',web.match(/<script>([\s\S]+)<\/script>/)[1])(fakeDocument,trap,trap,trap,trap,trap,trap);
assert.equal(fakeDocument.documentElement.lang,'en'); els.lang.value='ru';actions['lang:change'](); assert.equal(fakeDocument.documentElement.lang,'ru');
const core={version:'0.1.0',operation:'extract',format:'json',rules:[]};
const set=new Set();const put=(key)=>set.add(typeof key==='string'?key:JSON.stringify(key));
for (const f of ['json','text','csv','pdf','XML','','JSON',5,null])put({...core,format:f});
for (const op of ['type','equals','includes','near','x','',null])for(const value of [true,false,'a',1,0,-1,null,{},[]])put({...core,rules:[{path:'/a/0',op,value}]});
for (const n of [0,1,159,160,161,500,130992,131070,131071,131072,131073])put({...core,operation:'x'.repeat(n)});
for (const n of [159,160,161])put({...core,operation:'🙂'.repeat(n)});
for(const n of [0,1,19,20,21,39,40,41]) {put({...core,primarySources:Array.from({length:n},(_,i)=>'src'+i)});put({...core,rules:Array.from({length:n},(_,i)=>({path:'/n/'+i,op:'equals',value:i}))});}
for (const n of [-1,0,1,.1,9007199254740991,1e99]) {put({...core,maxAgeSeconds:n});put({...core,rules:[{path:'/a',op:'near',value:1,tolerance:n}]});}
for (const path of ['','/','/a','/a/','/../','/__proto__','/my.path','/hé','/x y','/x~0','/'+'x'.repeat(199),'/'+'x'.repeat(200)])put({...core,rules:[{path,op:'type',value:'number'}]});
for(const key of ['__proto__','constructor','prototype','x/y~z','script','submit','payment','','10','2','🐾'])put(JSON.stringify(core).slice(0,-1)+','+JSON.stringify(key)+':true}');
for (const s of ['', ' ', '\uFEFF{}', '{', '[', '}', '[]', '{}', 'true','false','null','"x"','"\\ud800"', '[NaN]','[Infinity]','[01]','{"x":1,}','{"x":1}x','{"x"://x\n1}','{"version":"bad","version":"0.1.0","operation":"ok","format":"json","rules":[]}','{"version":"0.1.0","operation":"n","format":"json","rules":[],"maxAgeSeconds":1e999}'])put(s);
const raw=[...set]; assert.ok(raw.length>=100);
const resultKeys=(status,out)=>({status,out});
function cli(bin,args,item){const p=spawnSync(bin,args,{input:item,encoding:'utf8',timeout:4000,maxBuffer:600000});
 if(p.error)throw p.error;return resultKeys(p.status,JSON.parse(p.stdout));}
const outputs=raw.map((input,i)=>{
 const exp=validateBuyerContract(input); els.lang.value=i%2?'ru':'en';actions['lang:change']();els.contract.value=input;actions['check:click']();
 const browser=JSON.parse(els.result.textContent);const python=cli('python3',['validator.py','-'],input);
 return {id:i,input,exp,browser,python};});
const diffs=outputs.flatMap(x=>[...(JSON.stringify(x.exp)===JSON.stringify(x.browser)?[]:[{id:x.id,arm:'web',want:x.exp,got:x.browser}]),...(JSON.stringify(x.exp)===JSON.stringify(x.python.out)&&x.python.status===(x.exp.valid?0:1)?[]:[{id:x.id,arm:'python',want:x.exp,got:x.python}])]);
if(process.argv.includes('--mcp')) {
 const cliName=process.env.AF_JS_CLI??'cli.mjs', mcpName=process.env.AF_JS_MCP??'cli.mjs';
 const intro=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'ParityFixture',version:'1'}}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/list'}].map(x=>JSON.stringify(x)).join('\n')+'\n';
 const mcpText=intro+raw.map((text,i)=>JSON.stringify({jsonrpc:'2.0',id:i+10,method:'tools/call',params:{name:'validate_buyer_contract',arguments:{contract_json:text}}})).join('\n')+'\n';
 const proc=spawnSync('node',[mcpName,'--mcp'],{input:mcpText,encoding:'utf8',timeout:10000,maxBuffer:600000});
 if(proc.error)throw proc.error;if(proc.status!==0)throw Error('MCP process failed '+proc.stderr);
 const replies=new Map(proc.stdout.trim().split('\n').map(l=>{const x=JSON.parse(l);return [x.id,x]}));
 assert.equal(replies.get(1).result.protocolVersion,'2025-11-25');assert.deepEqual(replies.get(2).result.tools.map(t=>t.name),['validate_buyer_contract']);
 outputs.forEach(x=>{
   const fallback=replies.get(x.id+10)?.result;
   const body=fallback?.structuredContent??(fallback?.content?.[0]?.text?JSON.parse(fallback.content[0].text):null);
   if(JSON.stringify(body)!==JSON.stringify(x.exp))diffs.push({id:x.id,arm:'MCP',want:x.exp,got:fallback});
   const js=cli('node',[cliName,'validate'],x.input);
   if(JSON.stringify(x.exp)!==JSON.stringify(js.out)||js.status!==(x.exp.valid?0:1))diffs.push({id:x.id,arm:'JS CLI',want:x.exp,got:js});
 });
}
console.log(JSON.stringify({n:raw.length,valid:outputs.filter(x=>x.exp.valid).length,invalid:outputs.filter(x=>!x.exp.valid).length,mode:process.argv.includes('--mcp')?'web/js/python/js-cli/mcp':'web/js/python',diffs}));
if(diffs.length)process.exitCode=1;