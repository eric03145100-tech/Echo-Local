"""Add missing, named files to Echo Local 1.0. Never replace existing downloads."""
from pathlib import Path
import hashlib, json, os, subprocess, sys, time
repo = 'eric03145100-tech/Echo-Local'
tag = 'v1.0.0'
commit = '6772a9f6e2a4b3e7115b1760c62a862d74f776cd'
# git ls-tree -r from the app release, excluding GitHub workflow definitions
app_tree = 'c493cace12609c76e149b674cdf4ff8bcca4b47de2926f96646718a701187984'
sets = {
 'Apple': ['iPhone-iPad-unsigned.ipa','iPhone-iPad-Install.txt','Apple-Tests.zip'],
 'Android': ['Android.apk','Android-Tests.zip'],
 'Windows': ['Windows.zip'], 'Mac-arm64': ['Mac-arm64.zip'], 'Mac-amd64': ['Mac-amd64.zip']
}
def require(condition, msg):
    if not condition: raise RuntimeError(msg)

def api(route):
    return json.loads(subprocess.check_output(['gh','api','repos/'+repo+'/'+route]))

def files():
    rel = api('releases/tags/'+tag)
    require(rel['id']==503789606 and rel['tag_name']==tag and not rel['draft'] and not rel.get('immutable'), 'Unexpected release')
    return {a['name']:a for a in rel['assets']}

def verify():
    require(os.environ['GITHUB_REPOSITORY']==repo and os.environ['GITHUB_REF']=='refs/heads/main','Wrong repository')
    require(api('commits/'+tag)['sha']==commit,'The v1.0.0 tag has moved')
    tree = subprocess.check_output(['git','ls-tree','-r','HEAD']).replace(b'\r\n',b'\n')
    listing = b''.join(line for line in tree.splitlines(True) if b'\t.github/workflows/' not in line)
    require(hashlib.sha256(listing).hexdigest()==app_tree,'App is different from the released source')
    print('Verified application tree against', commit)

def main():
    verify()
    names = ['EchoLocal-1.0-'+s for s in sets[os.environ['TARGET']]]
    existing=files()
    if sys.argv[1]=='check':
        if names[0] in existing:
            require(all(n in existing for n in names),'Partial prior upload. Verify existing assets first.')
            print('Already published. No replacement or retest requested.')
        else:
            require(not any(n in existing for n in names),'Review incomplete previous publication')
            with open(os.environ['GITHUB_OUTPUT'],'a') as f: print('build=yes',file=f)
        return
    require(sys.argv[1]=='publish','Bad mode')
    def digest(path):
        h=hashlib.sha256()
        with path.open('rb') as f:
            for block in iter(lambda:f.read(1024*1024), b''): h.update(block)
        return 'sha256:'+h.hexdigest()
    results = {}
    for n in names:
        p=Path('out')/n
        require(p.is_file() and not p.is_symlink() and p.stat().st_size>0,'Missing '+n)
        require(n not in existing,'Refusing to replace '+n)
        results[n]=(digest(p),p.stat().st_size)
    for n,(sha,size) in results.items():
        print('Verified local download',n,size,sha)
        subprocess.run(['gh','release','upload',tag,str(Path('out')/n),'--repo',repo],check=True)
        for _ in range(7):
            a=files().get(n)
            if a and a.get('digest'): break
            time.sleep(3)
        require(a and a['state']=='uploaded' and a['size']==size and a.get('digest')==sha,'Review published file '+n)
        print('Verified release asset',a['browser_download_url'],sha)
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f: print('\n- '+n+' '+sha,file=f)
if __name__=='__main__': main()
