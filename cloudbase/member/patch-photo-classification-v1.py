import re,sys,pathlib,subprocess
src,dst,kind=sys.argv[1:4];s=pathlib.Path(src).read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:120],s.count(a));s=s.replace(a,b,1)
assert 'MEIDE_PHOTO_CLASSIFICATION_V1' not in s
if kind=='api':
 one("const sales=e.sales||[],approved=e.roster.flatMap(c=>c.photos||[]).filter(p=>p.actor===v.username&&['approved','normal','select'].includes(p.status)),photo=approved.reduce((n,p)=>n+(p.status==='select'?.5:.2),0);","const sales=e.sales||[],approved=e.roster.flatMap(c=>c.photos||[]).filter(p=>!p.assetId&&p.actor===v.username&&['approved','normal','select'].includes(p.status)),assets=(e.photoAssets||[]).filter(p=>p.actor===v.username&&['approved','normal','select'].includes(p.status)),photo=[...approved,...assets].reduce((n,p)=>n+(p.status==='select'?.5:.2),0);")
 one("value+=kids.length+2*kids.filter(c=>c.report?.published&&c.report.author===v.username).length;","value+=kids.length+2*kids.filter(c=>c.report?.published&&c.report.author===v.username).length;const all=(e.photoAssets||[]).filter(p=>['approved','normal','select'].includes(p.status));const group=all.filter(p=>p.kind==='group'&&p.group===v.group);if(group.length>=Math.max(10,2*kids.filter(c=>!c.captureRevoked).length))value+=kids.filter(c=>!c.captureRevoked&&all.filter(p=>p.kind==='single'&&p.members.includes(c.memberId)).length>=2&&group.filter(p=>p.members.includes(c.memberId)).length>=2).length;")
 one("  if(a==='dashboard'){const vis=","""  // MEIDE_PHOTO_CLASSIFICATION_V1
  if(['photo_classified_upload','photo_scene_list','photo_scene_image','photo_scene_moderate','photo_progress'].includes(a)){
   staff();if(a==='photo_scene_image'){const ev=d.events.find(x=>(x.photoAssets||[]).some(p=>p.id===q.assetId&&p.kind==='scene'));const p=ev?.photoAssets.find(p=>p.id===q.assetId);if(!p||!d.photos[p.id]||!(ctx.staff||p.actor===PHONE&&ev.assignments.some(v=>v.username===PHONE)))fail('照片不可读取');return {data:d.photos[p.id]}}
   if(!e||ctx.volunteer&&!own)fail('无本场权限');e.photoAssets=e.photoAssets||[];const mine=ctx.staff?'admin':own.role;
   const valid=e.photoAssets.filter(p=>['approved','normal','select'].includes(p.status));
   if(a==='photo_scene_list')return {rows:e.photoAssets.filter(p=>p.kind==='scene'&&d.photos[p.id]&&(ctx.staff||p.actor===PHONE)).map(p=>({id:p.id,status:p.status,at:p.at}))};
   if(a==='photo_progress'){if(!['lead','admin'].includes(mine))fail('无照片进度权限');return {rows:e.roster.filter(c=>!c.captureRevoked&&(ctx.staff||c.group===own.group)).map(c=>({name:c.name,group:c.group,single:valid.filter(p=>p.kind==='single'&&p.members.includes(c.memberId)).length,groupPhotos:valid.filter(p=>p.kind==='group'&&p.members.includes(c.memberId)).length,groupTotal:valid.filter(p=>p.kind==='group'&&p.group===c.group).length,groupTarget:Math.max(10,2*e.roster.filter(x=>x.group===c.group&&!x.captureRevoked).length)}))}}
   if(a==='photo_scene_moderate'){admin();const p=e.photoAssets.find(p=>p.id===q.assetId&&p.kind==='scene');if(!p||!d.photos[p.id]||!['approved','normal','select','rejected','returned','pending'].includes(q.status))fail('照片状态已变化');p.status=q.status;if(q.status==='rejected')delete d.photos[p.id];write(d);return {ok:true}}
   if(e.closed||!['single','group','scene'].includes(q.kind)||!Array.isArray(q.members)||new Set(q.members).size!==q.members.length||q.members.length>30||typeof q.data!=='string'||!/^data:image\\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(q.data)||q.data.length>=409600)fail('请核对照片');
   const g=mine==='lead'?own.group:q.group,tagged=q.members.map(id=>e.roster.find(c=>c.memberId===id));
   if(q.kind==='scene'){if(q.members.length||q.noIdentifiablePeople!==true)fail('花絮照片不得包含可识别人物')}
   else if(!['lead','admin'].includes(mine)||!g||(q.kind==='single'&&tagged.length!==1)||(q.kind==='group'&&tagged.length<2)||tagged.some(c=>!c||c.group!==g||c.captureRevoked||(c.photos||[]).filter(p=>p.status!=='rejected').length>=20))fail('核验本组标记孩子及授权');
   if(e.photoAssets.some(p=>p.status!=='rejected'&&d.photos[p.id]===q.data))fail('本场已有相同图片，请勿重复上传');
   const asset={id:id(),actor:ctx.staff?'admin':PHONE,kind:q.kind,group:q.kind==='scene'?null:g,members:q.members,status:'pending',at:now()};e.photoAssets.push(asset);d.photos[asset.id]=q.data;
   for(const c of tagged){const pid=id();d.photos[pid]=q.data;c.photos.push({id:pid,assetId:asset.id,actor:asset.actor,status:'pending'})}
   write(d);return {ok:true,assetId:asset.id};
  }
  if(a==='dashboard'){const vis=""")
 # synchronize child copies and the asset after moderation; keep permanent delete permanent.
 one("ph.status=a==='photo_return'?'returned':'pending';write(d);","ph.status=a==='photo_return'?'returned':'pending';if(ph.assetId){const asset=e.photoAssets?.find(x=>x.id===ph.assetId);if(asset)asset.status=ph.status;for(const p of e.roster.flatMap(c=>c.photos||[]))if(p.assetId===ph.assetId)p.status=ph.status}write(d);")
 one("ph.status=q.status;found=true;if(q.status==='rejected')delete d.photos[ph.id]","ph.status=q.status;found=true;if(ph.assetId){const asset=ev.photoAssets?.find(x=>x.id===ph.assetId);if(asset){asset.status=q.status;if(q.status==='rejected')delete d.photos[asset.id]}for(const copy of ev.roster.flatMap(c=>c.photos||[]))if(copy.assetId===ph.assetId){copy.status=q.status;if(q.status==='rejected')delete d.photos[copy.id]}}if(q.status==='rejected')delete d.photos[ph.id]")
 one("c.captureRevoked=!q.consent}","c.captureRevoked=!q.consent;if(!q.consent){const assets=(e.photoAssets||[]).filter(x=>x.members.includes(c.memberId));for(const asset of assets){asset.status='rejected';delete d.photos[asset.id];for(const p of e.roster.flatMap(x=>x.photos||[]))if(p.assetId===asset.id){p.status='rejected';delete d.photos[p.id]}}}}")
else:
 one("function photoCenter(slot,e){","""// MEIDE_PHOTO_CLASSIFICATION_V1
async function classifiedProgress(e){
 const rows=(await work('photo_progress',{eventId:e.id})).rows||[];
 sheet('照片达标进度',hint('审核有效的单人照2张、集体照2张；本组集体照至少10张且不少于每位已授权孩子2张。符合后自动计入带队服务积分。'),list(rows.map(c=>row(c.name+' · '+c.group,'单人 '+c.single+'/2 · 集体 '+c.groupPhotos+'/2 · 本组 '+c.groupTotal+'/'+c.groupTarget,(c.single>=2&&c.groupPhotos>=2&&c.groupTotal>=c.groupTarget)?'已达标':'未达标'))));
}
async function sceneGallery(e){
 const rows=(await work('photo_scene_list',{eventId:e.id})).rows||[];
 async function show(p){const r=await work('photo_scene_image',{assetId:p.id});const img=node('img','photo');img.alt='活动花絮';img.src=r.data;
  sheet('活动花絮',img,hint(status(p.status)),admin?actions(...Object.entries(p.status==='returned'?{pending:'恢复至待审核',rejected:'彻底删除'}:{approved:'通过',normal:'普通',select:'精选',returned:'移入回收站',rejected:'彻底删除'}).map(([st,label])=>confirmAction(label,'photo_scene_moderate',{eventId:e.id,assetId:p.id,status:st},st==='rejected'?'danger':'sub'))):null,button('返回花絮',()=>sceneGallery(e),'link'));
 }
 sheet('活动花絮',hint('这里保存不含可识别人物的场地、物料和活动环境照片。'),list(rows.map((p,i)=>button('花絮 '+(i+1)+' · '+status(p.status),()=>show(p),'rowbutton'))));
}
function classifiedPhotoUpload(e){
 const canTag=admin||e.role==='lead',demo=location.pathname.startsWith('/demo/'),kind=select(canTag?{single:'单人照',group:'集体照',scene:'活动花絮'}:{scene:'活动花絮'},canTag?'single':'scene',null);
 const group=select(groups,e.group||groups[0],null),wrap=box('stack'),noPeople=input('checkbox',''),noPeopleField=field('已确认花絮不含可识别人物',noPeople),groupField=field('小组',group),file=input('file','',{accept:'image/jpeg,image/png,image/webp',multiple:true,required:true}),progress=hint('');group.disabled=!admin;
 let checks=[];
 function draw(){
  const isScene=kind.value==='scene';groupField.hidden=isScene;noPeopleField.hidden=!isScene;wrap.hidden=isScene;checks=[];wrap.replaceChildren();
  if(isScene)return;
  const candidates=e.roster.filter(c=>c.group===group.value&&(demo?!c.captureRevoked:c.consent));
  checks=candidates.map(c=>{const check=input('checkbox','');check.onchange=()=>{if(kind.value==='single'&&check.checked)for(const x of checks)if(x.check!==check)x.check.checked=false};return {c,check}});
  wrap.append(hint('只标记画面中实际出现且已具备照片权限的孩子。'),...checks.map(x=>field(x.c.name,x.check)));
 }
 kind.onchange=group.onchange=draw;draw();
 sheet('分类批量上传照片',hint(eventLabel(e)),form(async()=>{
  const files=[...file.files],members=checks.filter(x=>x.check.checked).map(x=>x.c.id);
  if(files.length<1||files.length>30)throw new UserError('请选择1至30张照片');
  if(kind.value==='single'&&members.length!==1||kind.value==='group'&&members.length<2||kind.value==='scene'&&!noPeople.checked)throw new UserError('请核对照片类型、实际人物及花絮确认');
  let count=0;for(const f of files){progress.textContent='正在上传 '+(count+1)+' / '+files.length;try{await work('photo_classified_upload',{eventId:e.id,kind:kind.value,group:group.value,members,data:await compress(f),noIdentifiablePeople:noPeople.checked});count++}catch(err){file.value='';progress.textContent='已确认 '+count+' 张；请核对后重新选择未上传照片。';throw err}}
  dismiss();await refreshAfterWrite('已提交 '+count+' 张照片');
 },field('照片类型',kind),groupField,wrap,noPeopleField,field('相册批量选择',file),progress,submit('上传审核')));
}
function photoCenter(slot,e){""")
 one("const allowed=admin||e.role==='lead';","const allowed=admin||e.role==='lead';\n slot.append(panel(h('照片分类与进度'),actions(!e.closed?button('分类批量上传',()=>classifiedPhotoUpload(e),''):null,button('活动花絮',()=>sceneGallery(e),'sub'),allowed?button('达标进度',()=>classifiedProgress(e),'sub'):null)));")
 one("slot.append(box('vol-hero',activityPass(e,all),jobPanel));","slot.append(box('vol-hero',activityPass(e,all),jobPanel));\n  if(!e.closed)jobPanel.append(button('分类批量上传照片',()=>classifiedPhotoUpload(e),'sub'));jobPanel.append(button('活动花絮',()=>sceneGallery(e),'sub'));")
 one("await work('photo',{eventId,memberId:c.id,data:jpg});","await work('photo_classified_upload',{eventId,kind:'single',group:c.group,members:[c.id],data:jpg});")
 m=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_PHOTO_CLASSIFICATION_V1' in x];assert len(m)==1
 pathlib.Path('/tmp/classified-photo-ui-check.js').write_text(m[0]);subprocess.run(['node','--check','/tmp/classified-photo-ui-check.js'],check=True)
pathlib.Path(dst).write_text(s)
