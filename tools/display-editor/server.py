#!/usr/bin/env python3
"""Local visual editor. Writes validated layout data and the bundled CSS block."""
import http.server,json,secrets,webbrowser,re,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
CONFIG=ROOT/'frontend/display-layouts.json'
STYLE=ROOT/'frontend/style.css'
MODES=['None','Logo','Up Next','In-Match','Saved Match Results','Schedule','Rankings','Skills Rankings','Alliance Selection','Elim Bracket','Award Slides','Inspection']
SCREENS=['Audience:'+m for m in MODES]+['Pit:Rankings','Pit:Skills Rankings','Field:Timer']
REGIONS={'header':'.display-head','title':'.display-head h1','logo':'.display-head>div:last-child','rankings':'.pit-left','schedule':'.pit-right','timer':'.display-clock','status':'.match-status','teams':'.display-teams','upcoming':'.audience-upcoming','table':'.table-wrap','bracket':'.audience-bracket','alliances':'.alliance-selection-stage','award':'.award-slide','logoStage':'.audience-logo-stage'}
TEXTS=json.loads((ROOT/'frontend/display-text-catalog.json').read_text())
REGIONS.update({'text:'+key:'[data-display-text="'+key+'"]' for key in TEXTS})
MARK='/* VISUAL DISPLAY EDITOR */' 
def compile_layout(data):
 if not isinstance(data,dict) or set(data)-set(SCREENS):raise ValueError('Unknown screen')
 css=[MARK]
 for screen,layout in data.items():
  if not isinstance(layout,dict) or set(layout)-{'background','color','regions','texts'}:raise ValueError('Invalid layout')
  kind,mode=screen.split(':');scope='body[data-display-kind="%s"][data-display-screen="%s"] .display-root'%(kind,mode)
  for key in ['background','color']:
   if key in layout:
    if not re.fullmatch(r'#[0-9a-fA-F]{6}',layout[key]):raise ValueError('Invalid color')
    css.append('%s{%s:%s!important}'%(scope,key,layout[key]))
  texts=layout.get('texts',{})
  if not isinstance(texts,dict) or set(texts)-set(TEXTS):raise ValueError('Unknown text label')
  for key,text in texts.items():
   if not isinstance(text,str) or len(text)>500:raise ValueError('Text label must be at most 500 characters')
   if set(re.findall(r'\{\w+\}',text))!=set(re.findall(r'\{\w+\}',TEXTS[key])):raise ValueError('Keep the dynamic placeholders in '+key)
  regions=layout.get('regions',{})
  if not isinstance(regions,dict) or set(regions)-set(REGIONS):raise ValueError('Unknown region')
  for region,values in regions.items():
   if not isinstance(values,dict) or set(values)-{'x','y','scale','hidden','align','fontSize','weight','color'}:raise ValueError('Invalid region')
   x,y,scale=[values.get(k,d) for k,d in [('x',0),('y',0),('scale',1)]]
   if any(type(v) not in (int,float) for v in [x,y,scale]) or not(-100<=x<=100 and -100<=y<=100 and .25<=scale<=3):raise ValueError('Layout value out of bounds')
   if type(values.get('hidden',False))!=bool:raise ValueError('Invalid visibility')
   extra='display:inline-block;' if region.startswith('text:') else ''
   if 'align' in values:
    if values['align'] not in ['left','center','right']:raise ValueError('Invalid alignment')
    extra+=('display:block;width:100%;' if region.startswith('text:') else '')+'text-align:'+values['align']+'!important;'
   if 'fontSize' in values:
    n=values['fontSize']
    if type(n) not in (int,float) or not .25<=n<=15:raise ValueError('Invalid font size')
    extra+='font-size:'+str(n)+'vw!important;'
   if 'weight' in values:
    if values['weight'] not in ['400','500','600','700']:raise ValueError('Invalid weight')
    extra+='font-weight:'+values['weight']+'!important;'
   if 'color' in values:
    if not re.fullmatch(r'#[0-9a-fA-F]{6}',values['color']):raise ValueError('Invalid text color')
    extra+='color:'+values['color']+'!important;fill:'+values['color']+'!important;'
   css.append('%s %s{position:relative;left:%svw;top:%svh;scale:%s;transform-origin:top left;%s}'%(scope,REGIONS[region],x,y,scale,extra+('visibility:hidden!important;' if values.get('hidden') else '')))
 return '\n'.join(css)+'\n'
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def do_GET(self):
  if self.path=='/config':
   data={'editorVersion':3,'layouts':json.loads(CONFIG.read_text()) if CONFIG.exists() else {},'screens':SCREENS,'regions':REGIONS,'texts':TEXTS,'token':TOKEN}
   b=json.dumps(data).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(b)
  else:super().do_GET()
 def do_POST(self):
  try:
   if self.path!='/save' or self.headers.get('X-Editor-Token')!=TOKEN:raise ValueError('Invalid editor session')
   size=int(self.headers.get('Content-Length',0))
   if not 0<size<100000:raise ValueError('Invalid save size')
   data=json.loads(self.rfile.read(size));css=compile_layout(data)
   old=STYLE.read_text().split(MARK)[0].rstrip()+'\n'
   renderer=ROOT/'frontend/displays.js'
   text_block='/* DISPLAY TEXT OVERRIDES */\nconst displayTextOverrides='+json.dumps({k:v.get('texts',{}) for k,v in data.items()},ensure_ascii=True)+';\n'
   # Escape angle brackets for safe inline/source transport; content renders as text.
   new_renderer=renderer.read_text().split('/* DISPLAY TEXT OVERRIDES */')[0]+text_block
   CONFIG.with_suffix('.json.tmp').write_text(json.dumps(data,indent=2)+'\n')
   renderer.with_suffix('.js.tmp').write_text(new_renderer)
   STYLE.with_suffix('.css.tmp').write_text(old+css)
   STYLE.with_suffix('.css.tmp').replace(STYLE);CONFIG.with_suffix('.json.tmp').replace(CONFIG)
   renderer.with_suffix('.js.tmp').replace(renderer)
   self.send_response(200);self.end_headers();self.wfile.write(b'Saved. Rebuild the app to apply layouts.')
  except (ValueError,TypeError) as e:
   self.send_response(400);self.end_headers();self.wfile.write(str(e).encode())
if __name__=='__main__':
 TOKEN=secrets.token_urlsafe(32)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
 url='http://127.0.0.1:%d/tools/display-editor/editor.html'%server.server_port
 print('Display editor: '+url+'\nKeep this window open. Press Control-C to stop.',flush=True)
 webbrowser.open(url)
 try:server.serve_forever()
 except KeyboardInterrupt:server.server_close()
