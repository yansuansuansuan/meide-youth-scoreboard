import pathlib, re, sys, subprocess
from html.parser import HTMLParser
src=pathlib.Path(sys.argv[1]); dst=pathlib.Path(sys.argv[2]); old=src.read_text(); s=old
n=s.count('公益积分')
assert n in (7,10), f'unexpected point labels count {n}'
s=s.replace('公益积分','社会实践积分')
changes=[
 ("familyLabel('社会实践积分','seed'),", "familyLabel('社会实践积分','seed'),hint('用于活动权益兑换，不等同于志愿服务时长。'),"),
 ("String(data.volunteerPoints??0)),hint('可用积分')", "String(data.volunteerPoints??0)),hint('志愿者可用积分')"),
 ("compact(hint('可用积分'),node('strong','big',data.volunteerPoints))", "compact(hint('志愿者可用积分'),node('strong','big',data.volunteerPoints))"),
 ("wallet:'积分明细'", "wallet:'志愿者积分明细'"),
 ("button('查看积分明细',()=>{tab='wallet'", "button('查看志愿者积分明细',()=>{tab='wallet'"),
 ("h('积分流水'),ledger(data.volunteerLedger)", "h('志愿者积分流水'),hint('积分与志愿服务时长独立，不作时长换算。'),ledger(data.volunteerLedger)"),
 ("' · 本场 '+v.points+' 积分 · 余额 '", "' · 本场志愿者积分 '+v.points+' · 余额 '"),
 ("button('积分调整',()=>pointsDialog(e,v)", "button('志愿者积分调整',()=>pointsDialog(e,v)"),
 ("'兑换活动积分'", "'兑换社会实践积分'"),
]
for a,b in changes:
 count=s.count(a); assert count==1, (a,count);s=s.replace(a,b)
if '带队服务积分' in s:
 assert s.count('带队服务积分')==1
 s=s.replace('带队服务积分','带队志愿者积分')
reverse=s
for a,b in reversed(changes):
 assert reverse.count(b)==1
 reverse=reverse.replace(b,a)
reverse=reverse.replace('带队志愿者积分','带队服务积分').replace('社会实践积分','公益积分')
assert reverse==old
assert '公益积分' not in s
class Scripts(HTMLParser):
 def __init__(self): super().__init__();self.active=False;self.code=[];self.skip=False
 def handle_starttag(self,t,a):
  if t=='script':
   a=dict(a); self.active=True;self.skip='src' in a or a.get('type','') in ['application/json','importmap'];self.code.append('')
 def handle_data(self,d):
  if self.active and not self.skip:self.code[-1]+=d
 def handle_endtag(self,t):
  if t=='script':self.active=False
parser=Scripts();parser.feed(s)
for i,x in enumerate(parser.code):
 if not x.strip():continue
 t=dst.with_suffix('.'+str(i)+'.mjs');t.write_text(x);subprocess.run(['node','--check',str(t)],check=True,capture_output=True);t.unlink()
dst.write_text(s)
print('PASS text-only changes and JS syntax:',src.name)
