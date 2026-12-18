"""COSKI private scan runner. Polls only production. No media or speech in logs."""
import os, sys, time, json, subprocess, tempfile, urllib.request, urllib.parse, urllib.error, msvcrt
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

root=Path(__file__).resolve().parent
endpoint='https://coski-azure.vercel.app/api/videos'
lock=open(root/'running.lock','a+b')
msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
key=Ed25519PrivateKey.from_private_bytes(bytes.fromhex(input().strip()))

def api(action,**args):
    payload=json.dumps(dict(action=action,time=int(time.time()*1000),**args))
    body=dict(action='scanner',payload=payload,signature=key.sign(payload.encode()).hex())
    request=urllib.request.Request(endpoint,json.dumps(body).encode(),{'Content-Type':'application/json'})
    with urllib.request.urlopen(request,timeout=12 if action=='next' else 20) as response:
        return json.load(response)

def scan(item):
    parsed=urllib.parse.urlparse(item['url'])
    if parsed.scheme!='https' or not parsed.hostname.endswith('.blob.vercel-storage.com'):
        return {'result':'Scan failed'}
    with tempfile.TemporaryDirectory(dir=root,prefix='scan-') as folder:
        path=Path(folder)/'lesson.mp4'
        with urllib.request.urlopen(item['url'],timeout=90) as source,open(path,'wb') as dest:
            while chunk:=source.read(262144):
                if dest.tell()+len(chunk)>min(item['size'],200*1024*1024):
                    return {'result':'Scan failed'}
                dest.write(chunk)
        if path.stat().st_size!=item['size']:
            return {'result':'Scan failed'}
        data=subprocess.check_output([sys.executable,'-I',str(root/'analyze.py'),str(path),str(item['duration'])],
            timeout=2700,stderr=subprocess.DEVNULL,creationflags=subprocess.BELOW_NORMAL_PRIORITY_CLASS|subprocess.CREATE_NO_WINDOW)
        result=json.loads(data)
        return {k:result[k] for k in ('result','risk','frames','speech') if k in result}

def status(message):
    (root/'status.txt').write_text(time.strftime('%Y-%m-%d %H:%M:%S ')+message)

download_failures={}
while True:
    try:
        item=api('next')['item']
        if not item:
            status('Connected. Waiting for uploads.')
            time.sleep(5)
            continue
        status('Scanning upload')
        started=time.monotonic()
        try:
            result=scan(item)
        except (TimeoutError, urllib.error.URLError, ConnectionError):
            failures=download_failures.get(item['id'],0)+1
            download_failures[item['id']]=failures
            if failures<3:
                status(f'Download interrupted. Retrying ({failures}/3).')
                time.sleep(5)
                continue
            result={'result':'Scan failed'}
        except Exception:
            result={'result':'Scan failed'}
        response=api('finish',id=item['id'],blob=item['blob'],**result)
        download_failures.pop(item['id'],None)
        status(f"{response['status']} ({response.get('reason',result.get('result','unknown'))}) in {time.monotonic()-started:.1f}s")
        time.sleep(1)
    except Exception as error:
        status('Retrying: '+type(error).__name__+' '+str(getattr(error,'code','')))
        time.sleep(5)

