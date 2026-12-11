#!/usr/bin/env python3
"""Publish this source snapshot to the selected repository and build on Windows CI."""
import argparse,json,os,shlex,shutil,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
REPO='hellohelloju1/VEX-TM-Rebuilt'
SKIP={'.git','dist','target','node_modules','analysis','gen','__pycache__','.DS_Store'}
def include(path):
 return not any(x in SKIP for x in path.parts) and not(path.parts[:2]==('native','windows-pdf') and any(x in {'bin','obj'} for x in path.parts[2:]))
def main():
 parser=argparse.ArgumentParser(description='Sync current source and build Windows using GitHub Actions.')
 parser.add_argument('--check',action='store_true',help='Check tools and sign-in only; do not upload or build')
 args=parser.parse_args()
 env=os.environ.copy(); workspace=ROOT.parents[1]
 gh=shutil.which('gh')
 if not gh and (workspace/'work/gh').is_file():gh=str(workspace/'work/gh')
 if not gh:raise RuntimeError('Install GitHub CLI (gh), then run gh auth login.')
 if not shutil.which('git'):raise RuntimeError('Install Git / Xcode Command Line Tools first.')
 if 'GH_CONFIG_DIR' not in env and (workspace/'work/gh-config').is_dir():env['GH_CONFIG_DIR']=str(workspace/'work/gh-config')
 def run(cmd,cwd=None,capture=False):
  result=subprocess.run([str(c) for c in cmd],cwd=cwd,env=env,check=True,text=True,stdout=subprocess.PIPE if capture else None)
  return result.stdout.strip() if capture else None
 run([gh,'auth','status'])
 if args.check:print('Ready to build Windows via '+REPO);return
 print('This publishes the current source to '+REPO+' and runs Windows app.',flush=True)
 checkout=ROOT/'dist/windows-actions-repo';checkout.parent.mkdir(exist_ok=True)
 if not checkout.exists():run([gh,'repo','clone',REPO,str(checkout)])
 remote=run(['git','remote','get-url','origin'],checkout,True)
 if not(remote.removesuffix('.git').endswith('github.com/'+REPO) or remote.removesuffix('.git').endswith('github.com:'+REPO)):raise RuntimeError('Unexpected repository in build checkout: '+remote)
 if run(['git','status','--porcelain'],checkout,True):raise RuntimeError('The build checkout has uncommitted work. Review '+str(checkout)+' before retrying.')
 env['GIT_TERMINAL_PROMPT']='0'
 env['GIT_CONFIG_COUNT']='2';env['GIT_CONFIG_KEY_0']='credential.helper';env['GIT_CONFIG_VALUE_0']=''
 env['GIT_CONFIG_KEY_1']='credential.helper';env['GIT_CONFIG_VALUE_1']='!'+shlex.quote(gh)+' auth git-credential'
 run(['git','checkout','main'],checkout);run(['git','pull','--ff-only','origin','main'],checkout)
 for name in run(['git','ls-files','-z'],checkout,True).split('\0'):
  if name and include(Path(name)) and not (ROOT/name).exists():(checkout/name).unlink(missing_ok=True)
 for directory,dirs,files in os.walk(ROOT):
  dirs[:]=[name for name in dirs if include((Path(directory)/name).relative_to(ROOT))]
  for name in files:
   source=Path(directory)/name;rel=source.relative_to(ROOT)
   if include(rel):
    dest=checkout/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,dest)
 run(['git','add','.'],checkout)
 changed=bool(run(['git','diff','--cached','--name-only'],checkout,True))
 if changed:
  login=run([gh,'api','user','--jq','.login'],capture=True)
  run(['git','-c','user.name='+login,'-c','user.email='+login+'@users.noreply.github.com','commit','-m','Rebuild Windows with latest local updates [skip ci]'],checkout)
 run(['git','push','origin','main'],checkout)
 sha=run(['git','rev-parse','HEAD'],checkout,True)
 # Explicit dispatch also covers edits to files ignored by the push trigger.
 run([gh,'workflow','run','windows.yml','--repo',REPO,'--ref','main'])
 run_id=None
 for _ in range(30):
  runs=json.loads(run([gh,'run','list','--repo',REPO,'--workflow','windows.yml','--event','workflow_dispatch','--commit',sha,'--limit','1','--json','databaseId,status'],capture=True))
  if runs:run_id=str(runs[0]['databaseId']);break
  time.sleep(2)
 if not run_id:raise RuntimeError('Build started; find it at https://github.com/'+REPO+'/actions')
 print('Build: https://github.com/'+REPO+'/actions/runs/'+run_id,flush=True)
 run([gh,'run','watch',run_id,'--repo',REPO,'--exit-status','--interval','10'])
 output=ROOT/'dist/windows'/run_id;output.mkdir(parents=True,exist_ok=True)
 run([gh,'run','download',run_id,'--repo',REPO,'--name','Tournament-Manager-Windows-x64','--dir',str(output)])
 print('BUILD COMPLETE: '+str(output),flush=True)
 if sys.platform=='darwin':run(['open',str(output)])
if __name__=='__main__':
 try:main()
 except (RuntimeError,subprocess.CalledProcessError,KeyboardInterrupt) as error:
  print('Windows build stopped: '+str(error),file=sys.stderr);sys.exit(1)
