#!/usr/bin/env python3
"""Build a member page with the original mascot optimized, never changing the shared artwork."""
import argparse
import base64
import os
from io import BytesIO
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
def build(output, demo=False, portal='family'):
    base=ROOT/'cloudbase/member'
    if demo:
        source=(base/'index.html').read_text(encoding='utf-8')
    else:
        live=base/'live'
        source=(live/'index.html').read_text(encoding='utf-8')
        source=source.replace('/* LIVE_CSS */',(live/'style.css').read_text(encoding='utf-8'))
        for key in ('app','family','work'):
            source=source.replace('/* LIVE_'+key.upper()+' */',(live/(key+'.js')).read_text(encoding='utf-8'))
    original=ROOT/'assets/mascot.png'
    with Image.open(original) as image:
        image=image.convert('RGBA')
        image.thumbnail((420,420),Image.Resampling.LANCZOS)
        buf=BytesIO()
        image.save(buf,format='WEBP',quality=88,method=6)
    data=buf.getvalue()
    assert len(data)<original.stat().st_size, 'Optimized mascot must be smaller'
    uri='data:image/webp;base64,'+base64.b64encode(data).decode('ascii')
    source=source.replace('/assets/mascot.png',uri)
    if True:
        libs=[ROOT/'node_modules/qrcode-generator/qrcode.js',ROOT/'node_modules/jsqr/dist/jsQR.js']
        scripts=''.join('<script>'+p.read_text(encoding='utf-8').replace('</script','<\\/script')+'</script>\n' for p in libs)
        source=source.replace('<script>',scripts+'<script>',1)
    if portal not in ('family','staff','volunteer'):
        raise ValueError('Unknown portal')
    source=source.replace('const PORTAL = "family";',f'const PORTAL = "{portal}";')
    # Leave SMS disabled until the tenant's approved provider is actually configured.
    if not demo and os.environ.get("MEIDE_PHONE_OTP_ENABLED")=="1":
        source=source.replace('const FAMILY_SMS_ENABLED = false;', 'const FAMILY_SMS_ENABLED = true;')
    if demo:
        source=source.replace('const DEMO = false;','const DEMO = true;')
    Path(output).parent.mkdir(parents=True,exist_ok=True)
    Path(output).write_text(source,encoding='utf-8')
    print(f'Mascot {original.stat().st_size} -> {len(data)} bytes; demo={demo}')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('output')
    p.add_argument('--demo',action='store_true')
    p.add_argument('--portal',choices=['family','staff','volunteer'],default='family')
    a=p.parse_args()
    build(a.output,a.demo,a.portal)
