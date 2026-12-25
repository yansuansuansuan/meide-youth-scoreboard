from pathlib import Path
import sys,re
ROOT=Path(__file__).parent
css=(ROOT/'mobile.css').read_text()
def patch_html(p,kind):
 s=p.read_text()
 original='portal.js' if kind=='prod' else 'portal-single-v3.js'
 assert f'<script src="{original}"></script>' in s or 'portal-parent-20261225.js' in s,p
 s=s.replace(f'<script src="{original}"></script>','<script src="portal-parent-20261225.js"></script>')
 s=s.replace('id="navAuth">登录 / 注册</button>', 'id="navAuth">家长登录 / 注册</button>')
 s=s.replace('aria-label="登录或注册"','aria-label="家长登录或注册"')
 if kind=='demo' and '志愿者登录</a>' not in s:
  s=s.replace('<a class="staff-entry" href="staff-single.html">工作人员登录</a>','<a class="staff-entry" href="staff-single.html">工作人员登录</a><span class="sep">·</span><a class="staff-entry" href="volunteer/start.html">志愿者登录</a>')
 assert '家长登录 / 注册' in s and '志愿者登录</a>' in s and '工作人员登录</a>' in s
 s=re.sub(r'<style id="meide-login-mobile-20261225">.*?</style>','',s,flags=re.S)
 s=s.replace('</head>','<style id="meide-login-mobile-20261225">'+css+'</style></head>')
 p.write_text(s)
if __name__=='__main__': patch_html(Path(sys.argv[2]),sys.argv[1])
