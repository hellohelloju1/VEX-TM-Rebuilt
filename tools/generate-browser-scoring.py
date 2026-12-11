"""Compile the bundled scoring AST to plain, CSP-safe JavaScript; no runtime eval."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
ops={'Add':'+','Sub':'-','Mult':'*','Div':'/','BitOr':'|','LShift':'<<','Pow':'**','Eq':'===','NotEq':'!==','Gt':'>','Lt':'<','GtE':'>=','LtE':'<='}
def target(n):
 if n['node'] in ['List','Tuple']:return '['+','.join(target(x) for x in n['elts'])+']'
 if n['node']=='Name':return n['id']
 if n['node']=='Attribute':return expr(n['value'])+'['+json.dumps(n['attr'])+']'
 if n['node']=='Subscript':return expr(n['value'])+'['+expr(n['slice'])+']'
 raise ValueError(n)
def expr(n):
 t=n['node']
 if t=='Constant':return json.dumps(n['value'])
 if t=='Name':return n['id']
 if t in ['List','Tuple']:return '['+','.join(map(expr,n['elts']))+']'
 if t=='Attribute':return 'attr('+expr(n['value'])+','+json.dumps(n['attr'])+')'
 if t=='Subscript':return 'item('+expr(n['value'])+','+expr(n['slice'])+')'
 if t=='BinOp':return '('+expr(n['left'])+ops[n['op']['node']]+expr(n['right'])+')'
 if t=='UnaryOp':return ('!truth(' if n['op']['node']=='Not' else '-(')+expr(n['operand'])+')'
 if t=='BoolOp':return '('+('&&' if n['op']['node']=='And' else '||').join('truth('+expr(v)+')' for v in n['values'])+')'
 if t=='IfExp':return '(truth('+expr(n['test'])+')?'+expr(n['body'])+':'+expr(n['orelse'])+')'
 if t=='Compare':
  parts=[];left=n['left']
  for op,right in zip(n['ops'],n['comparators']):parts.append('('+expr(left)+ops[op['node']]+expr(right)+')');left=right
  return '('+'&&'.join(parts)+')'
 if t in ['ListComp','GeneratorExp']:
  body='out.push('+expr(n['elt'])+');'
  for g in reversed(n['generators']):
   for cond in reversed(g['ifs']):body='if(truth('+expr(cond)+')){'+body+'}'
   body='for(const '+target(g['target'])+' of '+expr(g['iter'])+'){'+body+'}'
  return '(()=>{const out=[];'+body+'return out;})()'
 if t=='Call':return expr(n['func'])+'('+','.join([expr(a) for a in n['args']]+(['{'+','.join(json.dumps(k['arg'])+':'+expr(k['value']) for k in n['keywords'])+'}'] if n['keywords'] else []))+')'
 raise ValueError(t)
def block(nodes):return '\n'.join(stmt(n) for n in nodes)
def stmt(n):
 t=n['node']
 if t=='Assign':return '\n'.join(('var ' if x['node'] in ['Name','Tuple','List'] else '')+target(x)+'='+expr(n['value'])+';' for x in n['targets'])
 if t=='AugAssign':return target(n['target'])+ops[n['op']['node']]+'='+expr(n['value'])+';'
 if t=='Return':return 'return '+(expr(n['value']) if n['value'] else 'null')+';'
 if t=='Expr':return expr(n['value'])+';'
 if t=='Continue':return 'continue;'
 if t=='If':return 'if(truth('+expr(n['test'])+')){'+block(n['body'])+'}else{'+block(n['orelse'])+'}'
 if t=='For':return 'for(var '+target(n['target'])+' of '+expr(n['iter'])+'){'+block(n['body'])+'}'
 if t=='FunctionDef':
  args=[a['arg'] for a in n['args']['args']];defaults=n['args']['defaults']
  for i,d in enumerate(defaults):args[len(args)-len(defaults)+i]+='='+expr(d)
  return 'function '+n['name']+'('+','.join(args)+'){'+block(n['body'])+'}'
 if t in ['Pass','Import']:return ''
 raise ValueError(t)
runtime='''// Generated from bundled rule AST. Regenerate with tools/generate-browser-scoring.py.
const truth=x=>Array.isArray(x)?x.length>0:!!x;
const item=(o,k)=>o?.[k]??0;
const attr=(o,k)=>{
 if(k==='append')return x=>o.push(x);
 if(k==='add')return x=>{if(!o.includes(x))o.push(x);};
 if(k==='update')return xs=>{for(const x of xs)if(!o.includes(x))o.push(x);};
 if(k==='format')return (...xs)=>xs.reduce((s,x)=>s.replace('{}',x),o);
 return o[k];
};
const collections={namedtuple:(_name,fields)=>(...args)=>{const kw=typeof args.at(-1)==='object'&&!Array.isArray(args.at(-1))?args.pop():{};return Object.fromEntries(fields.map((f,i)=>[f,kw[f]??args[i]]));}};
const enumerate=xs=>xs.map((x,i)=>[i,x]),any=xs=>xs.some(truth),sum=xs=>xs.reduce((a,b)=>a+b,0),int=Math.trunc,list=(xs=[])=>[...xs],set=(xs=[])=>[...new Set(xs)],next=(xs,fallback=null)=>xs[0]??fallback;
const IsMatchElim=m=>m.round>=3&&m.round<=9,IsMatchRoundRobin=m=>m.round===16,IsMatchTopNFinals=m=>m.round===15;
export const browserRules={};
'''
for g in json.loads((root/'analysis/games.json').read_text()):
 functions=[f for f in g['rules']['body'] if f.get('name') in ['calc_match_score','check_constraints']]
 runtime+='browserRules['+json.dumps(g['id'])+']=(()=>{'+block(functions)+'return {calc_match_score,check_constraints};})();\n'
runtime+='''export function localScore(game,match){const rules=browserRules[game];if(!rules)throw Error('Unsupported local scoring game');const m={matchTuple:{round:match.round},scoreTypes:match.values||{},alliances:match.alliances.map(a=>({scoreTypes:a.values||{},teams:a.teams.map(t=>({dq:!!t.dq,noShow:!!t.no_show}))}))};return JSON.parse(JSON.stringify({score:rules.calc_match_score(m),errors:rules.check_constraints(m)||[]},(_k,v)=>typeof v==='boolean'?Number(v):v));}\n'''
(root/'frontend/browser-scoring.js').write_text(runtime)
