from pathlib import Path
import sys,re
p=Path(sys.argv[1]);s=p.read_text()
assert 'function growth(c,reports,scores){' in s and 'function reportView(r){' in s
a=s.index('function growth(c,reports,scores){');b=s.index('function parentActivities(c,d){',a)
s=s[:a]+r'''function growth(c,reports,scores){
  sheet(c.name+'的成长画像',radar(reports).svg,
    ...ratingDimensions.map(([k,label,help],i)=>row(label,help,compact(node('strong','num',scores[i]),hint(reports[0]?.scores?.[k]!=null?'最新 +'+reports[0].scores[k]:'最新未观察')))));
}
function splitEventSummary(summary){
  const raw=String(summary||'').trim(),m=raw.match(/^活动目的[：:]([\s\S]*?)\n活动内容[：:]([\s\S]*)$/);
  return m?{purpose:m[1].trim(),content:m[2].trim()}:{purpose:'',content:raw};
}
function composeEventSummary(purpose,content){return '活动目的：'+String(purpose||'').trim()+'\n活动内容：'+String(content||'').trim()}
function eventRadar(r){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 340 264');svg.setAttribute('class','radar event-radar');svg.setAttribute('role','img');svg.setAttribute('aria-label','本场六维成长增量图');
  const vals=ratingDimensions.map(([k])=>{const v=r.scores?.[k];return v==null||v===''?null:Number(v)});
  function shape(tag,attrs){const el=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);return el}
  const xy=(i,n)=>[170+Math.sin(i*Math.PI/3)*n,132-Math.cos(i*Math.PI/3)*n];
  const poly=(size)=>Array.from({length:6},(_,i)=>xy(i,size).join(',')).join(' ');
  for(let j=1;j<=5;j++)shape('polygon',{points:poly(j*18),fill:'none',stroke:'#c5d8ca','stroke-width':'1'});
  for(let i=0;i<6;i++){const [x,y]=xy(i,90);shape('line',{x1:170,y1:132,x2:x,y2:y,stroke:'#d5e3d8','stroke-width':'1'});}
  const valid=vals.map(v=>Number.isFinite(v)&&v>=1&&v<=5);
  if(valid.every(Boolean))shape('polygon',{points:vals.map((v,i)=>xy(i,v*18).join(',')).join(' '),fill:'#dff695','fill-opacity':'.85',stroke:'#618d36','stroke-width':'2'});
  else for(let i=0;i<6;i++){let next=(i+1)%6;if(valid[i]&&valid[next]){const [x1,y1]=xy(i,vals[i]*18),[x2,y2]=xy(next,vals[next]*18);shape('line',{x1,y1,x2,y2,stroke:'#618d36','stroke-width':'2'})}}
  for(let i=0;i<6;i++){if(valid[i]){const [x,y]=xy(i,vals[i]*18);shape('circle',{cx:x,cy:y,r:3.5,fill:'#32613d'})}
    const [x,y]=xy(i,116);shape('text',{x,y:y+4,'font-size':'12','text-anchor':'middle',fill:'#245346'}).textContent=ratingDimensions[i][1];}
  return svg;
}
function reportView(r){
  const ctx=splitEventSummary(r.summary);
  sheet(r.title,hint([r.date,r.venue].filter(Boolean).join(' · ')),
    ctx.purpose?box('stack growth-report-section',sub('01 活动目的'),text(ctx.purpose)):null,
    ctx.content?box('stack growth-report-section',sub('02 活动内容'),text(ctx.content)):null,
    box('stack growth-report-section',sub('本场六维成长'),eventRadar(r),
      box('report-dimension-grid',ratingDimensions.map(([k,l])=>{
         const v=r.scores?.[k];return box('report-dimension',hint(l),node('strong','num',v!=null&&v!==''?'+'+v:'未观察'));
      }))),
    r.comment?box('stack growth-report-section',sub('孩子的活动表现与成长故事'),text(r.comment)):null,
    r.advice?box('stack growth-report-section',sub('成长建议'),text(r.advice)):null);
}
''' + s[b:]
# Existing per-event metadata is returned by current authenticated dashboard. Staff controls can edit common text separately.
s=s.replace("function newEvent(){\n  const t=need(100),day=input('date',chinaToday(),{required:true}),summary=input('textarea','',{maxLength:1000});",
"function newEvent(){\n  const t=need(100),day=input('date',chinaToday(),{required:true}),purpose=input('textarea','',{maxLength:450,required:true}),content=input('textarea','',{maxLength:450,required:true});")
assert 'summary:summary.value.trim()' in s
s=s.replace('summary:summary.value.trim()','summary:composeEventSummary(purpose.value,content.value)')
s=s.replace("field('活动简介（选填）',summary),submit('创建活动')","field('活动目的（帮助谁、希望达到什么目标）',purpose),field('活动内容（家长统一可见）',content),submit('创建活动')")
idx=s.index('function changeAssignment(control,previous){')
s=s[:idx]+r'''function editEventReportContext(e){
  const initial=splitEventSummary(e.summary);
  const purpose=input('textarea',initial.purpose,{maxLength:450,required:true});
  const content=input('textarea',initial.content,{maxLength:450,required:true});
  sheet('活动报告统一文案',hint(eventLabel(e)),form(async()=>{
    if(!purpose.reportValidity()||!content.reportValidity())return;
    await rpc('mdx_save_event_report_context',{p_event:e.id,p_expected:String(e.summary||''),p_purpose:purpose.value.trim(),p_content:content.value.trim()});
    dismiss();await refreshAfterWrite('统一文案已保存');
  },field('活动目的（帮助谁、为了什么）',purpose),field('活动内容（统一向家长展示）',content),submit('保存文案')));
}
''' + s[idx:]
old="if(admin)pass.append(box('pass-footer',hint(e.roster.length+' 名到场 · '+e.assignments.length+' 名志愿者'),"
assert old in s
s=s.replace(old,"if(admin)pass.append(box('pass-footer',hint(e.roster.length+' 名到场 · '+e.assignments.length+' 名志愿者'),button('报告统一文案',()=>editEventReportContext(e),'link'),")
old="c.consent?button('照片 · '+(c.photos||[]).length,()=>photos(e,c),'link'):hint('未授权照片')"
assert old in s
s=s.replace(old,"button('活动照片 · '+(c.photos||[]).length,()=>photos(e,c),'link')")
s=s.replace("field('具体表现',comment)","field('具体表现与活动小故事',comment)")
# Photo receipt isn't a staff task. Keep capture authorization and moderation gates enforced.
old="sheet(c.name+'的活动照片',hint(eventLabel(e)),hint('仅上传本场已获监护人授权的照片，不上传未获授权的同伴影像。每位孩子每场最多 20 张。'),\n    !e.closed?form(async()=>{"
assert old in s
s=s.replace(old,"sheet(c.name+'的活动照片',hint(eventLabel(e)),hint(c.consent?'已获本场拍摄授权 · 每位孩子最多20张':'本场尚未授权拍摄。已获授权后方可上传。'),\n    !e.closed&&c.consent?form(async()=>{")
css='''<style id="meide-growth-report-20261224">
.growth-report-section{padding:17px 18px;background:#f4f8f3;border-radius:18px;border:1px solid #e3ece2}
.growth-report-section h3{font-weight:700;font-size:17px;color:#244e3a;margin:0}
.growth-report-section p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8;margin:0}
.event-radar{max-width:360px;width:100%;height:auto;display:block;margin:0 auto}
.report-dimension-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.report-dimension{background:#fff;padding:12px 9px;border-radius:12px;text-align:center;min-width:0}
.report-dimension .num{font-size:20px;color:#215f3e;display:block;font-weight:700;line-height:1.6}
.report-dimension p{font-size:12px;line-height:1.35;margin:0}
@media(max-width:550px){.report-dimension-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>'''
s=s.replace('</head>',css+'</head>',1)
assert '这里记录孩子在活动中的表现变化，不用于排名。' not in s
assert '活动目的（帮助谁' in s and '报告统一文案' in s and 'mdx_save_event_report_context' in s
assert '!e.closed&&c.consent?form' in s
p.write_text(s)
