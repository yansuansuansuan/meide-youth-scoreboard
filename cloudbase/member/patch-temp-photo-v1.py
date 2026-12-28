import re,sys,pathlib,subprocess
src,dst,kind=sys.argv[1:4]
s=pathlib.Path(src).read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:110],s.count(a))
 s=s.replace(a,b,1)
assert 'MEIDE_TEMP_PHOTO_V1' not in s
if kind=='api':
 one("  if(a==='dashboard'){const vis=","""  // MEIDE_TEMP_PHOTO_V1
  if(a==='temp_list'||a==='temp_points'||a==='temp_report'||a==='temp_sale'){
   staff();if(!e||ctx.volunteer&&!own)fail('无本场权限');const r=ctx.staff?'admin':own.role;
   const available=(d.temp||[]).filter(t=>t.eventId===e.id&&(r!=='lead'||t.group===own.group)&&!d.links.some(l=>l.eventId===t.eventId&&l.status==='approved'&&(l.tempId===t.id||(!l.tempId&&l.temporaryName===t.name&&l.group===t.group))));
   if(a==='temp_list')return {rows:available.map(t=>({id:t.id,name:t.name,group:t.group,code:r==='stall'?null:t.code,pending:d.links.some(l=>l.tempId===t.id&&l.status==='pending'),points:['admin','lead'].includes(r)?(t.points||[]).reduce((n,x)=>n+x.delta,0):null,report:['admin','lead'].includes(r)?t.report||null:null}))};
   const t=available.find(t=>t.id===q.tempId);if(!t||e.closed&&!ctx.staff)fail('临时记录不可修改');
   if(a==='temp_points'||a==='temp_report'){if(!['admin','lead'].includes(r))fail('仅带队和工作人员可以记录');
    if(a==='temp_points'){const delta=Number(q.delta),reason=String(q.reason||'').trim();if(!Number.isFinite(delta)||!delta||Math.abs(delta)>10000||Math.round(delta*100)!==delta*100||!reason||reason.length>160||!q.nonce)fail('请检查分值及事由');t.points=t.points||[];if(t.points.some(x=>x.nonce===q.nonce))fail('记录已存在');if(10+t.points.reduce((n,x)=>n+x.delta,0)+delta<0)fail('临时记录可用积分不足');t.points.push({id:id(),nonce:q.nonce,delta,reason,at:now()})}
    else{const keys=['participation','responsibility','cooperation','communication','empathy','reflection'];if(!q.scores||Object.keys(q.scores).length!==6||keys.some(k=>![1,2,3,4,5,null].includes(q.scores[k]))||!String(q.comment||'').trim()||q.comment.length>500)fail('请填写六维评价和成长记录');t.report={scores:q.scores,comment:q.comment.trim(),author:ctx.volunteer?PHONE:'admin',stage:'submitted',published:false}}
   }else{if(!['admin','stall'].includes(r)||e.closed||!q.item||!Number.isInteger(q.qty)||q.qty<=0||!Number.isInteger(q.cents)||q.cents<=0)fail('请核对商品、数量和金额');e.sales.push({id:id(),actor:ctx.volunteer?PHONE:'admin',tempId:t.id,memberId:null,item:q.item,qty:q.qty,cents:q.cents,pay:q.pay,status:'confirmed',at:now()})}
   write(d);return {ok:true}
  }
  if(a==='photo_return'||a==='photo_restore'){admin();if(!e)fail('无本场权限');const ph=e.roster.flatMap(c=>c.photos||[]).find(p=>p.id===q.photoId);if(!ph||!d.photos[ph.id]||(a==='photo_return'?!['pending','approved','normal','select'].includes(ph.status):ph.status!=='returned'))fail('照片不存在或状态变化');ph.status=a==='photo_return'?'returned':'pending';write(d);return {ok:true}}
  if(a==='dashboard'){const vis=""")
 # Persist stable temp ID and guard old claims from multiple submissions.
 one("d.links.push({id:id(),memberId:q.memberId,name:all.find(x=>x.memberId===q.memberId)?.name,temporaryName:t.name", "if(d.links.some(l=>l.status!=='rejected'&&(l.tempId===t.id||(!l.tempId&&l.eventId===t.eventId&&l.temporaryName===t.name&&l.group===t.group))))fail('编号已提交关联');if(!all.some(x=>x.memberId===q.memberId)||!children(d,token).some(x=>x.memberId===q.memberId))fail('仅能关联自己的孩子');d.links.push({id:id(),tempId:t.id,memberId:q.memberId,name:all.find(x=>x.memberId===q.memberId)?.name,temporaryName:t.name")
 a=s.index("  else if(a==='link_status')");b=s.index('\n',a)
 s=s[:a]+"""  else if(a==='link_status'){admin();let l=d.links.find(x=>x.id===q.linkId&&x.status==='pending');if(!l||!['approved','rejected'].includes(q.status))fail('请刷新关联申请');if(q.status==='approved'){let ev=d.events.find(e=>e.id===l.eventId),t=d.temp.find(t=>t.id===l.tempId);if(!ev)fail('活动不存在');let child=ev.roster.find(x=>x.memberId===l.memberId);if(child&&(child.group!==l.group||child.report&&t?.report))fail('已有正式记录，请先人工核对');if(!child){child={id:l.memberId,memberId:l.memberId,name:l.name,group:l.group,attended:true,consent:false,photos:[],report:null};ev.roster.push(child);ev.entries.push({id:id(),memberId:l.memberId,delta:10,reason:'参加活动 · '+ev.title,at:now(),reversed:false})}if(t){if(t.report)child.report={...t.report};for(const p of t.points||[])ev.entries.push({...p,memberId:l.memberId,reversed:false});for(const sale of ev.sales)if(sale.tempId===t.id&&!sale.memberId)sale.memberId=l.memberId}}l.status=q.status}"""+s[b:]
 # photo permanent deletion stays intact; returned must not count in parent view
else:
 one("function roster(slot,e,{skipStart=false}={}){", """// MEIDE_TEMP_PHOTO_V1 — work can be recorded before a family account is linked.
async function temporaryList(e){
 const rows=(await work('temp_list',{eventId:e.id})).rows||[];
 const lead=admin||e.role==='lead',stallMode=admin||e.role==='stall',editable=admin||!e.closed;
 sheet('临时参与者',hint('关联审核通过后，现场成长记录、公益积分和交易同步至已核验的孩子档案。未核验身份前不采集照片。'),...rows.map(t=>box('tray stack',line(sub(t.name+' · '+t.group),hint(t.pending?'待关联审核':'待家庭关联')),lead?hint('现场积分 '+(t.points||0)+' · '+(t.report?'已有成长记录':'暂无成长记录')):null,actions(t.code?button('查看临时码',()=>sheet('临时编号',hint('请监护人保存，并在家庭主页申请关联。'),codeCard(t.code)),'link'):null,editable&&lead?button('记录积分',()=>tempPoints(e,t),'sub'):null,editable&&lead?button(t.report?'编辑成长记录':'填写成长记录',()=>tempReport(e,t),'sub'):null,editable&&stallMode&&!e.closed?button('登记实收',()=>tempSale(e,t),'sub'):null))),rows.length?null:hint('本场暂无待关联临时参与者。'));
}
function tempPoints(e,t){
 const delta=number(-10000,10000),reason=need(160),nonce=crypto.randomUUID();
 sheet(t.name+' · 临时公益积分',hint('暂存活动积分，审核关联后自动进入正式积分流水。'),form(async()=>{if(!+delta.value)throw new UserError('分值不可为零');await work('temp_points',{eventId:e.id,tempId:t.id,delta:+delta.value,reason:reason.value.trim(),nonce});await temporaryList(e)},field('分值',delta),box('inline',[.5,1,2,5,-1,-2].map(n=>button((n>0?'+':'')+n,()=>delta.value=n))),field('事由',reason),submit('保存积分')));
}
function tempReport(e,t){
 const fields=ratingDimensions.map(([key,label,help])=>{const n=select([1,2,3,4,5],t.report?.scores?.[key],'未观察');return {key,n,f:compact(field(label,n),hint(help))}});
 const comment=input('textarea',t.report?.comment||'',{maxLength:500,required:true});
 sheet(t.name+' · 临时成长记录',hint('关联前为内部观察记录；关联后仍须经过初审、润色和最终审核。'),form(async()=>{await work('temp_report',{eventId:e.id,tempId:t.id,scores:Object.fromEntries(fields.map(x=>[x.key,x.n.value?+x.n.value:null])),comment:comment.value.trim()});await temporaryList(e)},box('two',fields.map(x=>x.f)),field('具体表现与活动小故事',comment),submit('保存成长记录')));
}
function tempSale(e,t){
 const item=need(),qty=number(1,9999,1,1),amount=number(.01,1000000),pay=required(select(['微信','现金','其他'])),nonce=crypto.randomUUID();
 sheet(t.name+' · 临时交易',hint('仅登记已在线下实际收到的款项。'),form(async()=>{if(!confirm('确认已实收 ¥'+amount.value+'？'))return;await work('temp_sale',{eventId:e.id,tempId:t.id,item:item.value.trim(),qty:+qty.value,cents:Math.round(+amount.value*100),pay:pay.value,nonce});await temporaryList(e)},field('商品',item),field('数量',qty),field('收款方式',pay),field('实收总额（元）',amount),submit('登记实收')));
}
function roster(slot,e,{skipStart=false}={}){""")
 one("slot.append(panel(line(h('到场名单'),hint(e.roster.length+' 人'))", "slot.append(panel(line(h('到场名单'),hint(e.roster.length+' 人'),button('临时参与者',()=>temporaryList(e),'sub'))")
 one("function stall(slot,e,{skipStart=false,showGame=false}={}){","function stall(slot,e,{skipStart=false,showGame=false}={}){\n  slot.append(panel(h('临时参与者交易'),button('查询临时参与者',()=>temporaryList(e),'sub')));")
 one("rejected:'未通过',completed:", "rejected:'未通过',returned:'待复核（回收站）',completed:")
 # Avoid showing returned photos in ordinary list, restore/action separate.
 one("admin?actions(...Object.entries({approved:'通过',normal:'普通',select:'精选',rejected:'不通过并删除'}).map(([s,label])=>", "admin?actions(...Object.entries(p.status==='returned'?{rejected:'彻底删除'}:{approved:'通过',normal:'普通',select:'精选',rejected:'彻底删除'}).map(([s,label])=>")
 one("confirmAction(label,'moderate',{eventId,photoId:p.id,status:s},s==='rejected'?'danger':'sub'))):null,", "confirmAction(label,'moderate',{eventId,photoId:p.id,status:s},s==='rejected'?'danger':'sub')),p.status==='returned'?confirmAction('恢复至待审核','photo_restore',{eventId,photoId:p.id},'sub'):confirmAction('移入照片回收站','photo_return',{eventId,photoId:p.id},'sub')):null,")
 one("list((c.photos||[]).map((p,i)=>button('照片 '+(i+1)+' · '+status(p.status),()=>viewPhoto(p,()=>photos(e,c)),'rowbutton'))));", """list((c.photos||[]).filter(p=>p.status!=='returned').map((p,i)=>button('照片 '+(i+1)+' · '+status(p.status),()=>viewPhoto(p,()=>photos(e,c)),'rowbutton'))),
    admin&&c.photos?.some(p=>p.status==='returned')?node('details','',node('summary','','照片回收站（'+c.photos.filter(p=>p.status==='returned').length+'）'),list(c.photos.filter(p=>p.status==='returned').map((p,i)=>button('待复核照片 '+(i+1),()=>viewPhoto(p,()=>photos(e,c)),'rowbutton')))):null);""")
 m=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_TEMP_PHOTO_V1' in x];assert len(m)==1
 pathlib.Path('/tmp/temp-photo-ui-check.js').write_text(m[0]);subprocess.run(['node','--check','/tmp/temp-photo-ui-check.js'],check=True)
pathlib.Path(dst).write_text(s)
