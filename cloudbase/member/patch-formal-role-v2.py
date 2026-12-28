from pathlib import Path
import re,sys,subprocess
s=Path(sys.argv[1]).read_text()
assert 'MEIDE_FORMAL_REPORT_BATCH_V1' in s
def one(a,b):
 global s
 assert s.count(a)==1,(a[:130],s.count(a));s=s.replace(a,b,1)
one("function volunteerProfile(slot){","""// MEIDE_FORMAL_SELF_ROLE_V2
function formalSelfRole(e){
 const allowed=Object.fromEntries(Object.entries(rolesForAssignment()).filter(([key])=>(e.eligibleRoles||[e.role]).includes(key)));
 const role=required(select(allowed,e.role)),group=select(groups,e.group||''),groupLabel=field('带队小组',group);
 function sync(){groupLabel.hidden=role.value!=='lead';group.required=!groupLabel.hidden;group.required=role.value==='lead';}
 role.onchange=sync;sync();
 sheet('调整本人岗位',hint('在本场开始实际工作或服务确认前，可以选择负责人开放的岗位。每组两位带队志愿者。'),form(()=>update('self_assign',{eventId:e.id,role:role.value,group:role.value==='lead'?group.value:null},'已调整岗位'),field('岗位',role),groupLabel,submit('保存岗位')));
}
function volunteerProfile(slot){""")
one("box('upcoming-actions',start)):", "box('upcoming-actions',start,next.canChangeRole?button('调整岗位',()=>formalSelfRole(next),'sub'):null)):")
one("slot.append(box('vol-hero',activityPass(e,all),jobPanel));","if(e.canChangeRole)jobPanel.append(button('调整本人岗位',()=>formalSelfRole(e),'sub'));\n  slot.append(box('vol-hero',activityPass(e,all),jobPanel));")
one("const groupLabel=field('带队组别',group);groupLabel.hidden=true;","const groupLabel=field('带队组别',group);groupLabel.hidden=true;const eligible=Object.entries(rolesForAssignment()).map(([key,label])=>({key,check:input('checkbox',''),label}));eligible.forEach(x=>x.check.checked=true);")
one("role.onchange=()=>{groupLabel.hidden=role.value!=='lead';group.required=!groupLabel.hidden};","role.onchange=()=>{groupLabel.hidden=role.value!=='lead';group.required=!groupLabel.hidden;const item=eligible.find(x=>x.key===role.value);if(item)item.check.checked=true};")
one("group:role.value==='lead'?group.value:null}),\n    box('three assignment-inputs'","group:role.value==='lead'?group.value:null,eligibleRoles:eligible.filter(x=>x.check.checked||x.key===role.value).map(x=>x.key)}),\n    box('three assignment-inputs'")
one("field('岗位',role),groupLabel),actions(submit('保存安排'))","field('岗位',role),groupLabel),box('stack',hint('允许该志愿者在开始工作前自行调整的岗位'),...eligible.map(x=>field(x.label,x.check))),actions(submit('保存安排'))")
one("v.balance)),\n    actions(!v.confirmed","v.balance+(v.eligibleRoles?.length?' · 可选岗位：'+v.eligibleRoles.map(k=>roles[k]).filter(Boolean).join('、'):''))),\n    actions(!v.confirmed")
Path(sys.argv[2]).write_text(s)
m=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_FORMAL_SELF_ROLE_V2' in x]
assert len(m)==1
Path('/tmp/role-ui-check.js').write_text(m[0]);subprocess.run(['node','--check','/tmp/role-ui-check.js'],check=True)
