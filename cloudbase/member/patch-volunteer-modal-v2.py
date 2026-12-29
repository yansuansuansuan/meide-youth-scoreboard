from pathlib import Path
import sys,re
root=Path(sys.argv[1])
js=(Path(__file__).parent/'volunteer-registration-modal-v2.js').read_text()
for mode,home,legacy,direct,login in [
 ('demo','demo/ai-start.html','demo/volunteer/register.html','/demo/ai-start.html?volunteerRegister=1','/demo/volunteer/start.html'),
 ('formal','domain-main-v2/index.html','domain-main-v2/volunteer/register.html','/v2/?volunteerRegister=1','/v2/volunteer/')]:
 p=root/home;s=p.read_text()
 assert 'id="authModal"' in s and 'id="modalBody"' in s and 'MEIDE_VOLUNTEER_MODAL_V2' not in s
 assert s.count('</footer>')==1 and s.count('</body>')==1
 # Existing home footer links may be added by the portal itself after DOMContentLoaded.
 link='<span class="sep" aria-hidden="true">·</span><a class="staff-entry" data-volunteer-register href="'+('/demo/' if mode=='demo' else '/v2/')+'volunteer/register.html">志愿者注册</a>'
 s=s.replace('</footer>',link+'\n  </footer>',1)
 s=s.replace('</body>','<script data-meide-volunteer="'+mode+'">\n'+js+'\n</script>\n</body>',1)
 p.write_text(s)
 old=root/legacy
 assert '注册' in old.read_text()
 old.write_text('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>志愿者注册 · 美德少年</title><meta http-equiv="refresh" content="0;url='+direct+'"></head><body><p><a href="'+direct+'">打开志愿者注册</a></p><p><a href="'+login+'">已有账号？志愿者登录</a></p><script>location.replace('+repr(direct)+')</script></body></html>')
