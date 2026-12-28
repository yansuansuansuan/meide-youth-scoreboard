from pathlib import Path
import sys,hashlib
source,out,kind=sys.argv[1:4]
s=Path(source).read_text(encoding='utf-8')
assert kind in ('live','demo')
def one(a,b):
 global s
 assert s.count(a)==1, (kind,a,s.count(a))
 s=s.replace(a,b,1)
if 'MEIDE_YAYA_SITE_GUIDE_V1' in s:
 Path(out).write_text(s,encoding='utf-8');sys.exit(0)
if kind=='live':
 one('AI 成长助手 · 请勿输入个人资料','AI 成长助手')
else:
 one('芽芽 · AI体验 · 请勿输入个人资料','AI 成长助手')
 one('这是本次演示的 AI 体验，请不要分享姓名、电话、地址等个人信息。','')
# Keep the existing sensitive-input guard and authenticated AI routing unchanged; only static UI copy and guide answers change.
one('function updateDock()',"// MEIDE_YAYA_SITE_GUIDE_V1: fixed trusted routes, never act on model-generated URLs.\nfunction guideIntent(text){\n const q=String(text).trim().replace(/\\s+/g,'');\n if(/(活动榜|单场.*排行|活动.*排名)/.test(q))return ['活动积分榜在这里，可以查看各场活动的积分情况。','activity','查看活动榜'];\n if(/(积分榜|排行榜|总积分|排名|排行)/.test(q))return ['想看看大家的公益积分？登录后就可以查看总积分榜。','total','查看总积分榜'];\n if(/(成长档案|成长报告|我的积分|孩子.*积分|积分.*查询|查.*积分|六维|二维码|签到码|扫码签到|签到记录)/.test(q))return ['可以在成长档案里查看孩子的积分、活动记录与成长报告，参加活动时也可打开签到二维码。','archive','打开成长档案'];\n if(/(报名|参加.*活动|活动.*参加|有什么活动|最近.*活动|活动.*时间)/.test(q))return ['报名入口里可以查看活动通知，按照活动要求报名。','signup','去报名入口'];\n if(/(往期|活动.*照片|活动.*回顾|精彩)/.test(q))return ['往期活动的精彩瞬间可以在这里查看。','gallery','查看往期精彩'];\n if(/(积分.*算|积分.*规则|怎么.*积分|如何.*积分|获得.*积分|活动介绍|活动.*规则|美德少年.*是|公益.*是什么)/.test(q))return ['参与公益实践后，工作人员按活动规则记录积分。你可以在活动介绍查看规则。','intro','查看活动介绍'];\n if(/(登录|登陆|注册|怎么.*账号|如何.*账号)/.test(q))return ['可以从家长登录／注册入口进入，完成登录后就能使用网站功能。','login','家长登录／注册'];\n return null;\n}\nfunction showGuide(g){\n const d=safeMsg(g[0],'yaya'), b=document.createElement('button');\n b.type='button'; b.className='chip'; b.textContent=g[2];b.style.marginTop='8px';\n b.onclick=()=>{\n  closeChat();\n  const logged=(()=>{try{return !!JSON.parse(sessionStorage.getItem(location.pathname.startsWith('/demo')?'md-demo-session':'md-v2-session')||'null')?.token}catch{return false}})();\n  const item=g[1]==='login'?(logged?document.querySelector('#nav [data-gate=\"archive\"]'):document.getElementById('navAuth')):document.querySelector('#nav [data-gate=\"'+g[1]+'\"]');\n  if(item)item.click();\n };\n d.append(document.createElement('br'),b);msgs.scrollTop=msgs.scrollHeight;\n}\nfunction updateDock()")
if kind=='live':
 one("if(faq[text]){safeMsg(faq[text],'yaya');return}const token", "const guide=guideIntent(text);if(guide){showGuide(guide);return}if(faq[text]){safeMsg(faq[text],'yaya');return}const token")
else:
 one("if(faq[text]){safeMsg(faq[text],'yaya');return}","const guide=guideIntent(text);if(guide){showGuide(guide);return}if(faq[text]){safeMsg(faq[text],'yaya');return}")
one("['今日心情','成长建议','活动怎么报名','积分怎么算']", "['活动怎么报名','积分怎么算','成长档案','总积分榜','今日心情','成长建议']")
assert '请勿输入个人资料' not in s and 'AI 成长助手' in s and '/yaya-chat-api' in s
Path(out).write_text(s,encoding='utf-8')
