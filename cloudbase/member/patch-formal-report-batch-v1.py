from pathlib import Path
import sys,re,subprocess
s=Path(sys.argv[1]).read_text()
assert 'MEIDE_YAYA_GROWTH_REPORT_V2' in s
def one(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b,1)
one("function yayaReportWords(r,purpose,content,isDemo){","""// MEIDE_FORMAL_REPORT_BATCH_V1
function renderReportTemplate(t,name,title){return String(t||'').replaceAll('{name}',name).replaceAll('{title}',title)}
function yayaReportWords(r,purpose,content,isDemo){""")
one(" const team=r.group?"," if(r.templateText)overview=renderReportTemplate(r.templateText,name,r.title);\n const team=r.group?")
a=s.index('function reportEditor(e,c){');b=s.index('async function viewPhoto',a)
s=s[:a]+"""function availableReportTemplates(e){
 if(Array.isArray(e.reportTemplates)&&e.reportTemplates.length>=2)return e.reportTemplates;
 const details=splitEventSummary(e.summary);
 return [{id:'activity-narrative',label:'活动叙事版',body:'在本次活动中，{name}参加了「{title}」。'+(details.content?details.content+'。':'')+(details.purpose?'活动旨在'+details.purpose+'。':'')},
 {id:'growth-brief',label:'简洁成长版',body:'这次「{title}」，{name}参与了社会实践。'+(details.purpose?details.purpose+'。':'请填写本场活动的重点成长能力。')}];
}
function reportTemplateEditor(e){
 if(!admin)throw new UserError('工作人员管理模板');
 const ts=availableReportTemplates(e).map(t=>({t,label:input('text',t.label,{required:true,maxLength:50}),body:input('textarea',t.body,{required:true,maxLength:1000})}));
 sheet('活动成长报告模板',hint('至少保存两套模板，使用{name}代表孩子姓名、{title}代表活动名称。'),form(()=>update('save_report_templates',{eventId:e.id,templates:ts.map(x=>({id:x.t.id,label:x.label.value.trim(),body:x.body.value.trim()}))},'已保存本场模板'),...ts.map(x=>box('stack',field('模板名称',x.label),field('统一活动描述',x.body))),submit('保存模板')));
}
function downloadReportBatch(payload){
 const uri=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=uri;a.download='美德少年_报告润色记录_'+payload.event.date+'_'+payload.batchId.slice(0,8)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(uri),5000);
}
async function batchReports(e){
 const ready=e.roster.filter(c=>c.report?.stage==='reviewed'&&!c.report.published),pending=e.roster.filter(c=>c.report&&!c.report.published&&c.report.stage!=='reviewed'),current=e.reportBatch;
 const paste=input('textarea','',{placeholder:'粘贴AI返回的 JSON 报告',maxLength:200000}),file=input('file','',{accept:'.json,application/json'});
 file.onchange=async()=>{const f=file.files?.[0];if(f){if(f.size>200000)throw new UserError('文件过大');paste.value=await f.text()}};
 async function reopen(msg){data=await work('dashboard');await batchReports(data.events.find(x=>x.id===e.id));notice(msg);}
 async function makeExport(){
  const users=(await work('report_reviewers')).reviewers||[], pick=select(users.map(v=>[v.username,v.name+' · '+v.username]),'','由本人终审');
  sheet('选择最终审核人',hint('仅已具备管理员权限的工作人员可以终审。'),field('最终审核人',pick),button('准备匿名报告素材',async()=>{
   const r=await work('report_batch_export',{eventId:e.id,reviewerUsername:pick.value});const area=input('textarea',JSON.stringify(r.payload,null,2),{rows:12,maxLength:200000});const verified=input('checkbox','');
   sheet('脱敏预览 · 下载前核对',hint('系统已去除可识别姓名、学校和联系方式；请核对自由文字中是否还有个人信息。必要时可删改观察或建议中能够识别孩子的细节，不要改动编号或分数。'),field('匿名素材',area),field('已检查，无可识别个人资料',verified),button('确认下载匿名素材',async()=>{
    if(!verified.checked)throw new UserError('请先核对脱敏内容');let obj;try{obj=JSON.parse(area.value)}catch{throw new UserError('JSON格式有误')}
    if(obj.batchId!==r.payload.batchId||obj.schema!==r.payload.schema||obj.reports?.length!==r.payload.reports.length||obj.reports.some((v,i)=>v.key!==r.payload.reports[i].key||v.points!==r.payload.reports[i].points||JSON.stringify(v.scores)!==JSON.stringify(r.payload.reports[i].scores)))throw new UserError('请保留编号、积分和六维原值');
    downloadReportBatch(obj);await reopen('已下载匿名素材');
   }));
  }));
 }
 async function importBatch(){let obj;try{obj=JSON.parse(paste.value)}catch{throw new UserError('请上传或粘贴有效JSON')};if(obj.schema!=='meide-report-batch-v1')throw new UserError('格式不匹配');await work('report_batch_import',{eventId:e.id,batchId:obj.batchId,reports:obj.reports});await reopen('导入完成，尚未发布');}
 async function preview(){
  const r=await work('report_batch_review',{eventId:e.id,batchId:current.id});const picks=r.reports.map(x=>({key:x.key,check:input('checkbox',''),x}));
  sheet('批量报告 · 最终复核',hint('全选确认后才向对应家长发布。'),...picks.map(({x,check})=>box('stack growth-report-section',h(x.name),hint([e.date,x.group].filter(Boolean).join(' · ')),text(renderReportTemplate(x.template,x.name,e.title)),reportPoints(x),h('本次六项成长表现'),eventRadar(x),list(ratingDimensions.map(([k,l])=>row(l,'',x.scores?.[k]!=null?'+'+x.scores[k]:'未观察'))),hint('原始观察：'+x.raw),text('成长点滴：'+x.comment.replaceAll('{name}',x.name)),text('成长建议：'+x.advice.replaceAll('{name}',x.name)),text('芽芽期待下次还能与你同行～'),field('已核对该报告',check))),button('确认批量发布',()=>{if(!picks.every(p=>p.check.checked))throw new UserError('请逐份审核后再发布');if(!confirm('确认发布本批全部 '+picks.length+' 份成长报告？'))return;return update('report_batch_publish',{eventId:e.id,batchId:r.batchId,confirm:true,reviewedKeys:picks.map(p=>p.key)},'本批成长报告已发布')}));
 }
 sheet('本场成长报告批量处理',hint(e.title+' · 已初审 '+ready.length+' 份，待初审 '+pending.length+' 份'),button('管理本场报告模板',()=>reportTemplateEditor(e)),...pending.map(c=>button('初审 · '+c.name,()=>reportEditor(e,c),'link')),ready.length&&!current?.results?button('导出已初审报告素材',makeExport,''):null,current?box('stack growth-report-section',h('导入AI润色结果'),field('选择JSON文件',file),field('或粘贴结果',paste),button('导入待复核',importBatch,'sub'),current.results?(current.reviewer?button('逐份复核并发布',preview,''):hint('已导入，请由指定审核人完成终审。')):hint('导入后才能复核发布。')):null);
}
function reportEditor(e,c){
 const r=c.report,points=10+(e.entries||[]).filter(x=>x.memberId===c.id&&!x.reversed).reduce((n,x)=>n+Number(x.delta),0);
 if(r?.published||(!admin&&e.closed)){if(r)reportView({...r,eventId:e.id,title:e.title,date:e.date,venue:e.venue,summary:e.summary,childName:c.name,group:c.group,points});else sheet('成长报告',hint('本场活动已结束，暂无报告。'));return}
 const fields=ratingDimensions.map(([key,label,help])=>{const n=select([1,2,3,4,5],r?.scores?.[key],'未观察');return {key,n,field:compact(field(label,n),hint(help))}});
 const comment=input('textarea',r?.comment,{required:true,maxLength:500}),advice=input('textarea',r?.advice,{maxLength:500});
 const templates=availableReportTemplates(e),pick=select(templates.map(t=>[t.id,t.label]),r?.templateId||templates[0].id,null),preview=hint('');
 function refreshTemplate(){preview.textContent=renderReportTemplate(templates.find(t=>t.id===pick.value)?.body,c.name,e.title)}
 pick.onchange=refreshTemplate;refreshTemplate();
 async function save(first){if(!comment.reportValidity())return;const scores=Object.fromEntries(fields.map(({key,n})=>[key,n.value?+n.value:null]));const payload={eventId:e.id,memberId:c.id,scores,comment:comment.value.trim(),advice:admin?advice.value.trim():'',published:false};
  if(first&&!Array.isArray(e.reportTemplates))throw new UserError('先在活动管理保存本场至少两套模板');
  if(!first)return update('report',payload,'已保存，等待初审');
  await work('report',payload);await update('report_first_review',{eventId:e.id,memberId:c.id,templateId:pick.value},'初审通过，待批量润色');}
 sheet(c.name+'的成长报告',hint(eventLabel(e)),reportPoints({points}),form(()=>save(false),admin?field('活动报告模板',pick):null,admin?preview:null,box('two',fields.map(x=>x.field)),field('具体表现与活动小故事',comment),admin?field('成长建议',advice):null,actions(submit(admin?'保存草稿':'提交审核'),admin?button('初审通过',()=>save(true),''):null)));
}
"""+s[b:]
one("button('新建活动',newEvent,'')));\n  if(section==='roster')","button('报告模板',()=>reportTemplateEditor(e),'sub'),button('批量成长报告',()=>batchReports(e),'sub'),button('新建活动',newEvent,'')));\n  if(section==='roster')")
# admin role search only returns legitimate self-registered accounts and names
one("const user=need(100),role=required(select(rolesForAssignment())),group=select(groups);","""const user=need(100),role=required(select(rolesForAssignment())),group=select(groups);const suggest=stack();let timer,queryId=0;user.placeholder='输入姓名或用户名';user.addEventListener('input',()=>{clearTimeout(timer);const q=user.value.trim(),i=++queryId;suggest.replaceChildren();if(q.length<2)return;timer=setTimeout(async()=>{try{const out=await work('volunteer_search',{query:q});if(i!==queryId)return;for(const v of out.matches||[])suggest.append(button(v.name+' · '+v.username,()=>{user.value=v.username;suggest.replaceChildren()},'link'));if(!out.matches?.length)suggest.append(hint('未查到匹配账号'));}catch(e){if(i===queryId)suggest.append(hint('搜索暂不可用，可按完整用户名输入。'))}},250)});""")
one("field('志愿者用户名',user),field('岗位',role),groupLabel","box('stack',field('搜索志愿者',user),suggest),field('岗位',role),groupLabel")
one("hint(c.report?.published?'已发布报告':c.report?'待审核':'尚无报告')","hint(c.report?.published?'已发布报告':c.report?.stage==='reviewed'?'已初审待润色':c.report?'待初审':'尚无报告')")
Path(sys.argv[2]).write_text(s)
scripts=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_FORMAL_REPORT_BATCH_V1' in x]
assert len(scripts)==1
Path('/tmp/formal-ui-check.js').write_text(scripts[0])
subprocess.run(['node','--check','/tmp/formal-ui-check.js'],check=True)
