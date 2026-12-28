from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text(); assert 'MEIDE_REPORT_TEMPLATES_UI_V1' in s
a=s.index('async function polishDemoObservation'); b=s.index('function reportEditor(e,c){',a)
s=s[:a]+'''// MEIDE_REPORT_BATCH_UI_V1
function downloadReportBatch(payload){
 const uri=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=uri;a.download='美德少年_报告润色记录_'+payload.event.date+'_'+payload.batchId.slice(0,8)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(uri),5000);
}
async function batchReports(e){
 const ready=e.roster.filter(c=>c.report?.stage==='reviewed'&&!c.report.published);const pending=e.roster.filter(c=>c.report&&!c.report.published&&c.report.stage!=='reviewed');
 const current=e.reportBatch;const paste=input('textarea','',{placeholder:'粘贴AI返回的 JSON 报告',maxLength:200000}),file=input('file','',{accept:'.json,application/json'});
 file.onchange=async()=>{const f=file.files?.[0];if(f){if(f.size>200000)throw new UserError('文件过大');paste.value=await f.text()}};
 async function makeExport(){const r=await work('report_batch_export',{eventId:e.id});downloadReportBatch(r.payload);await refreshAfterWrite('已导出匿名润色数据');}
 async function importBatch(){let obj;try{obj=JSON.parse(paste.value)}catch{throw new UserError('请上传或粘贴有效JSON')};if(obj.schema!=='meide-report-batch-v1')throw new UserError('格式不匹配');await work('report_batch_import',{eventId:e.id,batchId:obj.batchId,reports:obj.reports});await refreshAfterWrite('导入完成，尚未发布');}
 async function preview(){
  const r=await work('report_batch_review',{eventId:e.id,batchId:current.id});const picks=r.reports.map(x=>({key:x.key,check:input('checkbox',''),x}));
  sheet('批量报告 · 最终复核',hint('核对实际表现和润色内容；全选确认后才向家长发布。'),...picks.map(({x,check})=>box('stack growth-report-section',h(x.name),text(renderReportTemplate(x.template,x.name,e.title)),hint('原始观察：'+x.raw),text('成长点滴：'+x.comment.replaceAll('{name}',x.name)),text('成长建议：'+x.advice.replaceAll('{name}',x.name)),field('已核对该报告',check))),button('确认批量发布',()=>{if(!picks.every(p=>p.check.checked))throw new UserError('请逐份审核后再发布');if(!confirm('确认发布本批全部 '+picks.length+' 份成长报告？'))return;return update('report_batch_publish',{eventId:e.id,batchId:r.batchId,confirm:true,reviewedKeys:picks.map(p=>p.key)},'本批成长报告已发布')}));
 }
 sheet('本场成长报告批量处理',hint(e.title+' · 已初审 '+ready.length+' 份，待初审 '+pending.length+' 份'),button('管理本场报告模板',()=>reportTemplateEditor(e)),...pending.map(c=>button('初审 · '+c.name,()=>reportEditor(e,c),'link')),ready.length?button('导出已初审报告素材',makeExport,''):null,current?box('stack growth-report-section',h('导入AI润色结果'),field('选择JSON文件',file),field('或粘贴结果',paste),button('导入待复核',importBatch,'sub'),current.results?button('逐份复核并发布',preview,''):hint('导入后才能复核发布。')):null);
}
'''+s[b:]
a=s.index('    if(!published)return update(\'report\''); b=s.index('  }\n  sheet(c.name+',a)
s=s[:a]+'''    if(!published)return update('report',{...payload,published:false},'已保存，等待初审');
    if(r?.published)throw new UserError('已发布报告请保留原版本');
    await work('report',{...payload,published:false});
    await update('report_first_review',{eventId:e.id,memberId:c.id,templateId:t.id},'初审通过，待批量润色');
'''+s[b:]
s=s.replace("admin?button(r?.published?'更新已发布报告':'审核并发布',()=>save(true),''):null", "admin&&!r?.published?button('初审通过',()=>save(true),''):null")
s=s.replace("button('报告模板',()=>reportTemplateEditor(e),'sub'),button('新建活动'", "button('报告模板',()=>reportTemplateEditor(e),'sub'),button('批量成长报告',()=>batchReports(e),'sub'),button('新建活动'")
assert 'polishDemoObservation' not in s and '批量成长报告' in s
Path(sys.argv[2]).write_text(s)
