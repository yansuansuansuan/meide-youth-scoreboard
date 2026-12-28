// MEIDE_BATCH_REPORT_V1. Demo-only state operations. No remote AI/API call.
function reportBatchAction(a,q,e,ctx){
 const reject=msg=>{throw Error(msg)};
 if(!ctx.staff)reject('需要管理员权限');
 if(!e)reject('活动不存在');
 const rFor=memberId=>e.roster.find(c=>c.memberId===memberId);
 const version=c=>String(c.report?.reviewVersion||'');
 const templates=e.reportTemplates||[];
 const scrub=(v)=>{let t=String(v||'');for(const member of e.roster)if(member.name)t=t.split(member.name).join('{name}');return t.replace(/\b[0-9]{7,}\b/g,'[已隐去]').replace(/\b\S+@\S+\b/g,'[已隐去]')};
 const batch=e.reportBatch;
 const current=()=>{if(!batch||q.batchId!==batch.id)reject('当前批次已变化，请重新导出');for(const x of batch.members){const c=rFor(x.memberId);if(!c||c.report?.published||version(c)!==x.version)reject('初审记录有变化，请重新导出')};return batch;};
 if(a==='report_first_review'){
  const c=rFor(q.memberId);if(!c?.report||c.report.published||!String(c.report.comment||'').trim())reject('请先提交有效的观察记录');
  if(templates.length<2)reject('请先建立至少两套活动模板');
  const t=templates.find(t=>t.id===q.templateId)||templates[0];
  c.report={...c.report,templateId:t.id,templateText:t.body,stage:'reviewed',reviewVersion:crypto.randomUUID(),reviewedAt:new Date().toISOString()};return {ok:true};
 }
 if(a==='report_batch_export'){
  if(templates.length<2)reject('请先提交至少两套模板');
  const eligible=e.roster.filter(c=>c.report?.stage==='reviewed'&&!c.report.published);if(!eligible.length)reject('没有已初审、尚未发布的报告');
  const b={id:crypto.randomUUID(),members:eligible.map((c,i)=>({key:'R'+String(i+1).padStart(3,'0'),memberId:c.memberId,version:version(c)})),templates:JSON.stringify(templates),createdAt:new Date().toISOString()};e.reportBatch=b;
  const payload={schema:'meide-report-batch-v1',batchId:b.id,event:{title:e.title,date:e.date},instructions:'仅润色实际观察和建议。用{name}作为姓名占位，不编造事实、名次或评价，不改变记录顺序、编号、积分、分数；输出 {schema,batchId,reports:[{key,comment,advice}]}。',reports:b.members.map(m=>{const c=rFor(m.memberId),r=c.report;return {key:m.key,template:scrub(r.templateText),group:scrub(c.group),scores:r.scores,points:(e.entries||[]).filter(x=>x.memberId===m.memberId&&!x.reversed).reduce((t,x)=>t+Number(x.delta),0),observation:scrub(r.comment),advice:scrub(r.advice)}})};
  return {ok:true,payload};
 }
 if(a==='report_batch_import'){
  const b=current();if(b.templates!==JSON.stringify(templates))reject('模板已变化，请重新导出');
  if(!Array.isArray(q.reports)||q.reports.length!==b.members.length)reject('报告数量不匹配');
  const keys=new Set();for(const x of q.reports){if(!b.members.some(m=>m.key===x.key)||keys.has(x.key)||typeof x.comment!=='string'||!x.comment.trim()||x.comment.length>500||typeof x.advice!=='string'||x.advice.length>500)reject('报告编号、观察或建议格式不正确');keys.add(x.key)}
  b.results=q.reports.map(r=>({key:r.key,comment:r.comment.trim(),advice:r.advice.trim()}));b.finalReviewedAt=null;return {ok:true};
 }
 if(a==='report_batch_review'){
  const b=current();if(!b.results||b.templates!==JSON.stringify(templates))reject('尚未导入当前批次');
  return {ok:true,batchId:b.id,reports:b.members.map(m=>{const c=rFor(m.memberId),result=b.results.find(r=>r.key===m.key);return {key:m.key,name:c.name,raw:c.report.comment,comment:result.comment,advice:result.advice,template:c.report.templateText,scores:c.report.scores,group:c.group}})};
 }
 if(a==='report_batch_publish'){
  const b=current();if(!b.results||b.templates!==JSON.stringify(templates))reject('尚未导入当前批次');
  if(q.confirm!==true||!Array.isArray(q.reviewedKeys)||q.reviewedKeys.length!==b.members.length||new Set(q.reviewedKeys).size!==b.members.length||!b.members.every(m=>q.reviewedKeys.includes(m.key)))reject('请逐份复核后再发布');
  for(const m of b.members){const c=rFor(m.memberId),v=b.results.find(r=>r.key===m.key);const name=s=>s.split('{name}').join(c.name||'孩子');c.report={...c.report,rawComment:c.report.comment,comment:name(v.comment),advice:name(v.advice),stage:'published',published:true,polishMode:'external-batch-reviewed',publishedAt:new Date().toISOString()};}
  delete e.reportBatch;return {ok:true,published:b.members.length};
 }
 reject('未知报告操作');
}
