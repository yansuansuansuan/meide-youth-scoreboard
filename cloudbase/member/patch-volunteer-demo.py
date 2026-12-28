from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text(encoding='utf-8')
assert 'MEIDE_YAYA_GROWTH_REPORT_V2' in s
assert '仅上传本场已获监护人授权的照片' not in s
def one(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a));s=s.replace(a,b,1)
one('function volunteerProfile(slot){',"// MEIDE_VOLUNTEER_DEMO_UI_V2\nfunction demoSelfRole(e){\n const role=required(select(rolesForAssignment(),e.role)),group=select(groups,e.group||'');\n const groupLabel=field('带队组别',group);\n function sync(){groupLabel.hidden=role.value!=='lead';group.required=!groupLabel.hidden}\n role.onchange=sync;sync();\n sheet('调整本人岗位',hint('服务确认前可以在本场调整，确认后由工作人员处理。'),\n  form(()=>update('self_assign',{eventId:e.id,role:role.value,group:role.value==='lead'?group.value:null},'岗位已调整'),\n       field('岗位',role),groupLabel,submit('保存岗位')));\n}\nfunction volunteerProfile(slot){")
one("box('upcoming-actions',start)):","box('upcoming-actions',start,!next.confirmed?button('调整岗位',()=>demoSelfRole(next),'sub'):null)):")
one("const user=need(100),role=required(select(rolesForAssignment())),group=select(groups);","const user=need(100),role=required(select(rolesForAssignment())),group=select(groups);\n  user.placeholder='输入姓名或用户名';\n  const suggestions=box('stack');\n  function matchVolunteers(){const q=user.value.trim().toLowerCase();suggestions.replaceChildren();if(!q)return;const found=(data.volunteerDirectory||[]).filter(v=>String(v.username).toLowerCase().includes(q)||String(v.name).toLowerCase().includes(q)).slice(0,8);found.forEach(v=>suggestions.append(button(v.name+' · '+v.username,()=>{user.value=v.username;suggestions.replaceChildren()},'link')));if(!found.length)suggestions.append(hint('暂无匹配，可输入完整用户名'))}\n  user.addEventListener('input',matchVolunteers);")
one("field('志愿者用户名',user),field('岗位',role),groupLabel)","box('stack',field('搜索志愿者',user),suggestions),field('岗位',role),groupLabel)")
one("sub(v.username),node('span','role-chip',roles[v.role]+' '+(v.group||''))","sub(v.name||v.username),node('span','role-chip',roles[v.role]+' '+(v.group||''))")
one("hint((v.confirmed?'已确认':'待确认')+' · 本场 '+v.points+' 积分 · 余额 '+v.balance)","hint((v.name?v.username+' · ':'')+(v.confirmed?'已确认':'待确认')+' · 本场 '+v.points+' 积分 · 余额 '+v.balance)")
Path(sys.argv[2]).write_text(s,encoding='utf-8')
