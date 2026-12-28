import re,sys,pathlib,subprocess
src,dst,kind=sys.argv[1:4]
s=pathlib.Path(src).read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b,1)
assert 'MEIDE_EVENT_GROUP_V1' not in s
if kind=='api':
 one("  if(a==='dashboard'){return " if "  if(a==='dashboard'){return " in s else "  if(a==='dashboard'){const vis=", """  // MEIDE_EVENT_GROUP_V1: private event configuration outside ordinary dashboard.
  if(a==='event_group_get'||a==='event_group_save'){
    staff();if(!e||ctx.volunteer&&!own)fail('无活动管理权限');
    d.groupSettings=d.groupSettings||{};
    const old=d.groupSettings[e.id]||{leader:'',qr:null,revision:null};
    if(a==='event_group_get')return old;
    admin();if(e.closed)fail('已结束活动不可修改群码');
    if((q.revision??null)!==old.revision)fail('活动设置已更新，请重新打开');
    const leader=String(q.leader||'').trim();if(leader.length>80)fail('负责人不能超过80字');
    if(q.qr!=null&&(typeof q.qr!=='string'||!/^data:image\\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(q.qr)||q.qr.length>=409600))fail('图片格式或大小不正确');
    d.groupSettings[e.id]={leader,qr:q.clearQr?null:q.qr??old.qr,revision:id()};write(d);return {ok:true};
  }
  if(a==='dashboard'){const vis=""")
else:
 one("function volunteerEvents(slot){","""// MEIDE_EVENT_GROUP_V1 — original private organizer/group entry.
function groupPicture(qr){
 if(typeof qr!=='string'||!/^data:image\\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(qr))return null;
 const img=node('img','photo');img.alt='本场活动群二维码';img.src=qr;img.style.cssText='width:min(100%,280px);height:auto;align-self:center;object-fit:contain';return img;
}
function viewEventGroup(e,c){
 const picture=groupPicture(c.qr);
 sheet('本场活动群',hint(eventLabel(e)),sub(c.leader?'本场负责人：'+c.leader:'本场负责人待配置'),picture||hint('尚未配置群二维码，请联系负责人。'),picture?hint('长按保存或用微信扫码加入。'):null);
}
async function openEventGroup(e){
 const c=await work('event_group_get',{eventId:e.id});viewEventGroup(e,c);
}
async function editEventGroup(e){
 const c=await work('event_group_get',{eventId:e.id}),leader=input('text',c.leader,{maxLength:80}),file=input('file','',{accept:'image/jpeg,image/png,image/webp'});
 const clear=input('checkbox','');
 sheet('本场负责人及群码',hint(eventLabel(e)),groupPicture(c.qr)||hint('尚未上传群二维码'),form(async()=>{
  const f=file.files[0];if(clear.checked&&f)throw new UserError('请只选择替换或清除其中一种');
  let qr=null;
  if(f){qr=await compress(f);const image=await createImageBitmap(new Blob([Uint8Array.from(atob(qr.split(',')[1]),x=>x.charCodeAt(0))],{type:'image/jpeg'}));try{
   const canvas=node('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});canvas.width=image.width;canvas.height=image.height;ctx.drawImage(image,0,0);
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);if(!jsQR(pixels.data,pixels.width,pixels.height))throw new UserError('未识别到清晰二维码，请重新选择图片');
  }finally{image.close()}}
  await update('event_group_save',{eventId:e.id,leader:leader.value.trim(),revision:c.revision,qr,clearQr:clear.checked},'负责人及群码已保存')
 },field('本场负责人',leader),field('群二维码（替换时上传）',file),field('清除现有二维码',clear),submit('保存负责人及群码')));
}
const groupShown=new Set();
function maybeShowEventGroup(e){
 if(e.closed||groupShown.has(e.id)||incomingCheckin()||dialog.open)return;
 groupShown.add(e.id);
 work('event_group_get',{eventId:e.id}).then(c=>{if(c.qr&&tab==='events'&&eventId===e.id&&!dialog.open&&!incomingCheckin())viewEventGroup(e,c)}).catch(()=>groupShown.delete(e.id));
}
function volunteerEvents(slot){""")
 one("slot.append(box('vol-hero',activityPass(e,all),jobPanel));","slot.append(box('vol-hero',activityPass(e,all),jobPanel));\n  jobPanel.append(button('查看负责人及活动群',()=>openEventGroup(e),'sub'));if(!e.closed)maybeShowEventGroup(e);")
 one("if(!e.closed)slot.append(panel(h('安排岗位'),","slot.append(panel(h('活动负责人及群码'),hint('群二维码仅本场已分配志愿者及工作人员可查看。'),button('查看群码',()=>openEventGroup(e),'sub'),!e.closed?button('设置负责人及群码',()=>editEventGroup(e),''):null));\n  if(!e.closed)slot.append(panel(h('安排岗位'),")
 # JS syntax check only actual main script
 m=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_EVENT_GROUP_V1' in x]
 assert len(m)==1
 pathlib.Path('/tmp/event-group-ui-check.js').write_text(m[0])
 subprocess.run(['node','--check','/tmp/event-group-ui-check.js'],check=True)
pathlib.Path(dst).write_text(s)
