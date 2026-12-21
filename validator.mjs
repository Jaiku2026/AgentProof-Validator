// Offline, intentionally restricted to the keywords used in the pinned public draft.
const schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "AgentProof buyer result requirement contract (draft)",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "operation",
    "format",
    "rules"
  ],
  "properties": {
    "version": {
      "const": "0.1.0"
    },
    "operation": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "format": {
      "enum": [
        "json",
        "text",
        "csv",
        "pdf"
      ]
    },
    "primarySources": {
      "type": "array",
      "maxItems": 20,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "maxLength": 160
      }
    },
    "maxAgeSeconds": {
      "type": "integer",
      "minimum": 0
    },
    "rules": {
      "type": "array",
      "maxItems": 40,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "op",
          "value"
        ],
        "properties": {
          "path": {
            "type": "string",
            "maxLength": 200,
            "pattern": "^/(?:[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*)$"
          },
          "op": {
            "enum": [
              "type",
              "equals",
              "includes",
              "near"
            ]
          },
          "value": {
            "type": [
              "string",
              "number",
              "boolean"
            ]
          },
          "tolerance": {
            "type": "number",
            "minimum": 0
          }
        },
        "allOf": [
          {
            "if": {
              "properties": {
                "op": {
                  "const": "near"
                }
              }
            },
            "then": {
              "required": [
                "tolerance"
              ],
              "properties": {
                "value": {
                  "type": "number"
                }
              }
            }
          }
        ]
      }
    }
  }
};
const MAX_BYTES=131072; // JSON text bytes, not a schema constraint
const utf8Length=s=>{let n=0;for(const c of s){const p=c.codePointAt(0);n+=p<0x80?1:p<0x800?2:p<0x10000?3:4;}return n;};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const kind=(x,t)=>t==='array'?Array.isArray(x):t==='object'?x!==null&&typeof x==='object'&&!Array.isArray(x):t==='integer'?Number.isInteger(x):t==='number'?typeof x==='number'&&Number.isFinite(x):typeof x===t;
function apply(s,x,errors,p){
 const err=keyword=>errors.push({path:p,keyword});
 if(s.type&&!(Array.isArray(s.type)?s.type:[s.type]).some(t=>kind(x,t))){err('type');return;}
 if(own(s,'const')&&x!==s.const)err('const');
 if(s.enum&&!s.enum.includes(x))err('enum');
 if(typeof x==='string'){
  const n=Array.from(x).length;
  if(s.minLength!==undefined&&n<s.minLength)err('minLength');
  if(s.maxLength!==undefined&&n>s.maxLength)err('maxLength');
  if(s.pattern&&!new RegExp(s.pattern,'u').test(x))err('pattern');
 }
 if(typeof x==='number'&&s.minimum!==undefined&&x<s.minimum)err('minimum');
 if(Array.isArray(x)){
  if(s.maxItems!==undefined&&x.length>s.maxItems)err('maxItems');
  // The only uniqueItems in the pinned schema applies to string arrays.
  if(s.uniqueItems&&x.every(a=>typeof a==='string')&&new Set(x).size!==x.length)err('uniqueItems');
  if(s.items)x.forEach((v,i)=>apply(s.items,v,errors,p+'/'+i));
 }
 if(kind(x,'object')){
  for(const k of s.required??[])if(!own(x,k))errors.push({path:p,keyword:'required',property:k});
  if(s.properties)for(const k of Object.keys(x)){
   const n=p+'/'+k.replace(/~/g,'~0').replace(/\//g,'~1');
   if(own(s.properties,k))apply(s.properties[k],x[k],errors,n);
   else if(s.additionalProperties===false)errors.push({path:n,keyword:'additionalProperties'});
  }
 }
 for(const a of s.allOf??[]){
  const probe=[];apply(a.if,x,probe,p);if(!probe.length)apply(a.then,x,errors,p);
 }
}
/** Validate Unicode text only. Never fetches, executes or stores the request. */
export function validateBuyerContract(text){
 if(typeof text!=='string')return {valid:false,errors:[{path:'',keyword:'inputText'}]};
 if(text.length>MAX_BYTES||utf8Length(text)>MAX_BYTES)return {valid:false,errors:[{path:'',keyword:'inputSize'}]};
 let x;try{x=JSON.parse(text);}catch{return {valid:false,errors:[{path:'',keyword:'json'}]};}
 const errors=[];apply(schema,x,errors,'');
 return {valid:errors.length===0,errors};
}
