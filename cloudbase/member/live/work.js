// Staff and volunteers share the event renderer, never the authorization check.
const admin=PORTAL==='staff',groups=['红组','黄组','蓝组','绿组','紫组'];
const roles={lead:'带队组',sign:'签到组',stall:'摆摊组',admin:'管理员'};
const tagOptions=['新会员','常规活动参与','亲子活动','手工实践','志愿服务','资料待完善'];
let tab=admin?'directory':'events',eventId='',section='roster',filters={},page=0;
function clearWork(){tab=admin?'directory':'events';eventId='';section='roster';filters={};page=0}
function tabs(choices,active,run){
  const bar=box('tabs');for(const [id,name] of Object.entries(choices)){
    const b=button(name,()=>run(id));b.setAttribute('aria-pressed',String(id===active));bar.append(b)
  }return bar;
}
const need=(length=80,value='')=>input('text',value,{required:true,maxLength:length,pattern:'.*\\S.*'});
const number=(min=0.01,max=100000,step=.01,value='')=>input('number',value,{step,min,max,required:true,inputMode:'decimal'});
function required(n){n.required=true;return n}
function confirmAction(label,action,p,cls='sub',prompt){
  return button(label,()=>{if(confirm(prompt||'确认'+label+'？'))return update(action,p)},cls);
}
async function workspace(){
  const menus=admin?{directory:'家庭名册',events:'活动管理',review:'申请审核',access:'账号权限'}:{events:'现场工作',wallet:'服务积分'};
  const slot=stack();
  app.replaceChildren(box('stack loose enter',title(admin?'会员管理':'志愿者工作台'),tabs(menus,tab,k=>{tab=k;return workspace()}),slot));
  if(tab==='directory')await directory(slot);
  if(tab==='events')(admin?events:volunteerEvents)(slot);
  if(tab==='review')review(slot);
  if(tab==='wallet')wallet(slot);
  if(tab==='access'){
    const u=need(100);
    slot.append(panel(h('开通家庭会员'),hint('仅为已核实身份的现有账号开通。志愿者请在具体活动中分配岗位。'),
      form(async()=>{if(!confirm('为 '+u.value.trim()+' 开通家庭权限？'))return;await rpc('member_enable_parent',{p_username:u.value.trim()});u.value='';notice('家庭权限已开通',true)},
        field('家长用户名',u),actions(submit('开通权限'))),Object.assign(node('a','','原积分管理 ›'),{href:'/admin/'})));
  }
}
async function directory(slot){
  const query=input('search',filters.query,{maxLength:80,placeholder:'姓名、学校、年级或会员编号'});
  const age=select(ages,filters.ageBand,'全部年龄'),interest=select(services,filters.interest,'全部活动');
  const psych=select({yes:'愿意联系',no:'不需要'},filters.psych,'全部意向'),tag=select(tagOptions,filters.tag,'全部标签');
  const results=panel(hint('正在读取家庭档案…'));
  const advanced=node('details','',node('summary','','筛选条件'),box('two',field('儿童标签',tag),field('孩子年龄',age),field('服务意向',interest),field('咨询联系意向',psych)));
  advanced.open=!!(filters.ageBand||filters.interest||filters.tag||filters.psych);
  const search=form(async()=>{filters={query:query.value.trim(),ageBand:age.value,interest:interest.value,tag:tag.value,psych:psych.value};page=0;await fetchPage(0);results.scrollIntoView({block:'nearest',behavior:reduced()?'instant':'smooth'})},
    field('搜索',query),advanced,
    actions(button('重置',()=>{page=0;filters={};return workspace()},'link'),submit('查找家庭')));
  slot.append(panel(search),results);
  async function fetchPage(i){
    let res;
    const common={ageBand:filters.ageBand||null,interest:filters.interest||null,psychology:tri(filters.psych||''),offset:i*50};
    if(filters.query||filters.tag)res=await work('directory',{...common,query:filters.query||'',tag:filters.tag||''});
    else res=await rpc('member_search',{p_age_band:common.ageBand,p_interest:common.interest,p_psychology:common.psychology,p_offset:common.offset});
    page=i;
    const prev=button('上一页',()=>fetchPage(page-1)),next=button('下一页',()=>fetchPage(page+1));
    prev.disabled=page===0;next.disabled=(page+1)*50>=res.total;
    results.replaceChildren(line(h('家庭名册'),hint(res.total+' 户')),list(res.families.map(f=>
      button(compact(sub(f.parentName),hint(f.children.map(c=>c.name+' · '+c.grade).join('　'))),()=>familyDetail(f),'rowbutton')),'没有符合条件的家庭。'),
      res.total>50?line(prev,hint('第 '+(page+1)+' 页'),next):'');
  }
  await fetchPage(page);
}
function familyDetail(f){
  const link=node('a','',f.parentContact);link.href='tel:'+f.parentContact.replace(/[^+0-9]/g,'');
  sheet(f.parentName+'的家庭',link,hint('来源：'+(sourceOptions[f.source]||'未填写')),text((f.interests||[]).map(k=>services[k]).join('、')||'未选择服务意向'),
    hint(f.psychologyInterest===true?['同意联系',supportTopics[f.supportTopic],supportFormats[f.supportFormat]].filter(Boolean).join(' · '):'未授权咨询联系'),
    ...f.children.map(c=>{
      const d=data.children.find(x=>x.memberId===c.memberId);
      return box('tray stack',sub(c.name),hint([c.age==null?null:c.age+' 岁',c.grade,c.school].filter(Boolean).join(' · ')),
        d?compact(text('可用积分 '+d.balance),hint((d.tags||[]).join('、')),line(button('管理标签',()=>editTags(d)),button('积分明细',()=>sheet(c.name+'的积分',ledger(d.ledger)),'link'))):null)
    }));
}
function editTags(c){
  const picks=tagOptions.map(t=>input('checkbox',c.tags.includes(t),{value:t}));
  sheet(c.name+'的标签',form(()=>update('tags',{memberId:c.memberId,tags:picks.filter(n=>n.checked).map(n=>n.value)}),compact(...picks.map(n=>check(n.value,n))),submit('保存标签')));
}
function review(slot){
  slot.append(panel(h('关联活动申请'),list((data.links||[]).map(r=>box('tray stack',sub(r.title),text(r.temporaryName+' → '+r.name+' · '+r.group),
    r.status==='pending'?actions(confirmAction('驳回','link_status',{linkId:r.id,status:'rejected'},'danger'),confirmAction('已核验，确认关联','link_status',{linkId:r.id,status:'approved'},'')):hint(status(r.status)))))),
  panel(h('儿童积分预约'),requests(data.requests,'resolve')),panel(h('志愿者兑换'),requests(data.volunteerRequests,'vol_resolve')));
}
function requests(rows,action){
  return list((rows||[]).map(r=>box('tray stack',sub((r.username||r.name)+' · '+r.item),hint([r.cost+' 积分',localTime(r.at),status(r.status)].join(' · ')),
    action&&r.status==='pending'?actions(confirmAction('取消并退回',action,{requestId:r.id,status:'cancelled'},'danger'),confirmAction('确认完成',action,{requestId:r.id,status:'completed'})):null)));
}
function wallet(slot){
  const item=need(),cost=number();
  slot.append(panel(h('可用积分'),node('strong','big',data.volunteerPoints),button('申请兑换',()=>sheet('申请兑换',hint('与管理员核实奖品和所需积分，申请后等待审核。'),
    form(()=>update('vol_redeem',{cost:+cost.value,item:item.value.trim()}),field('奖品',item),field('积分',cost),submit('提交申请')))),requests(data.volunteerRequests)),panel(h('积分流水'),ledger(data.volunteerLedger)));
}
function newEvent(){
  const t=need(100),day=input('date',chinaToday(),{required:true}),summary=input('textarea','',{maxLength:1000});
  sheet('新建活动',form(async()=>{eventId='';section='roster';await update('create_event',{title:t.value.trim(),date:day.value,summary:summary.value.trim()},'活动已创建')},
    field('活动名称',t),field('活动日期',day),field('活动简介（选填）',summary),submit('创建活动')));
}
function volunteerEvents(slot){
  const all=data.events||[], today=chinaToday(), upcoming=all.filter(x=>!x.closed&&x.date>=today)
    .sort((a,b)=>a.date.localeCompare(b.date));
  const e=all.find(x=>x.id===eventId)||upcoming[0]||all.find(x=>!x.closed)||all[0];
  if(!e){slot.append(panel(h('还没有安排给你的活动'),
    text('不用在这里报名。负责人为你分配岗位后，重新打开工作台就能看到。')));return}
  eventId=e.id;
  const roleName={sign:'现场签到',lead:'带队',stall:'摊位收款'};
  const label=x=>x.date+' · '+x.title+(x.closed?'（已结束）':'');
  const choose=x=>{eventId=x.id;section='roster';return workspace()};
  const pick=select(all.map(x=>[x.id,label(x)]),e.id,null);
  pick.onchange=()=>{if(working){pick.value=e.id;return}const x=all.find(a=>a.id===pick.value);if(x)choose(x)};
  const assigned=Object.entries(roleName).filter(([k])=>all.some(a=>a.role===k));
  const rolePick=select(assigned,e.role,null);
  rolePick.onchange=()=>{
    if(working){rolePick.value=e.role;return}
    const chosen=rolePick.value;
    const x=upcoming.find(a=>a.role===chosen)||all.find(a=>a.role===chosen&&!a.closed)||all.find(a=>a.role===chosen);
    if(x)choose(x);
  };
  const assignment=(roleName[e.role]||'岗位待确认')+(e.role==='lead'&&e.group?' · '+e.group:'');
  const lead=e.role==='lead',stallRole=e.role==='stall',signer=e.role==='sign';
  const identity=panel(box('two vol-selectors',field('选择活动',pick),field('选择岗位',rolePick)),
    hint('只显示负责人安排给你的活动和岗位。切换到其他活动的岗位时，活动会一起切换。'),
    box('vol-current stack compact',eyebrow(e.date===today?'今天的活动':'当前活动'),h(e.title),
      text(e.date+' · '+assignment),e.summary?hint(e.summary):null));
  slot.append(identity);
  if(e.closed){slot.append(panel(h('活动已结束'),text('不能再签到或补录。需要更正请联系现场负责人。')));}
  else if(signer||lead){
    slot.append(panel(h('下一步：给到场孩子签到'),
      text('请家长打开「会员码」。确认名字和小组，再点「确认到场」。'),
      box('vol-actions',button('开始签到',()=>scan(e),''),button('没有会员码，临时登记',()=>temporary(e))),
      hint('临时登记生成的编号交给家长，由家长在家庭会员页关联。')));
  }else if(stallRole){
    slot.append(panel(h('下一步：登记已收到的钱'),
      text('线下收款后再填写商品、数量和实收金额。这里只记账，不会替你收钱。'),
      box('vol-actions',button('登记一笔收款',()=>sale(e,false),''))));
  }else{slot.append(panel(h('岗位还没确认'),text('请联系现场负责人。')));return}
  if(lead){
    const view=section==='book'?'book':'roster';
    slot.append(tabs({roster:'本组名单与成长报告',book:'孩子积分记录'},view,k=>{section=k;return workspace()}));
    if(view==='book'){book(slot,e)}
    else{
      slot.append(panel(h('活动中：记录你看到的表现'),
        text('在下面找到已签到的孩子，打开「成长报告」写一条观察，再提交给负责人审核。')));
      roster(slot,e,{skipStart:true});
    }
  }else if(signer){roster(slot,e,{skipStart:true});}
  else if(stallRole){stall(slot,e,{skipStart:true,showGame:true});}
  slot.append(hint(e.confirmed?'负责人已确认本场服务。':'本场服务由负责人确认，不需要你另点确认。'));
}
function events(slot){
  const evs=data.events||[],e=evs.find(x=>x.id===eventId)||evs[0];
  const pick=select(evs.map(x=>[x.id,x.date+' · '+x.title+(x.closed?'（已结束）':'')]),e?.id,null);
  pick.onchange=()=>{if(working){pick.value=eventId;return}eventId=pick.value;section='roster';workspace()};
  const tools=admin?button('新建活动',newEvent,''):null;
  if(admin)slot.append(line(h('活动管理'),tools));
  if(!e){slot.append(panel(hint(admin?'还没有活动，创建后即可分配岗位。':'暂无分配的活动，请联系负责人确认岗位。')));return}
  eventId=e.id;
  const choices={roster:'现场名单'};
  if(admin)choices.team='人员分工';
  if(admin||e.role==='lead')choices.book='公益积分';
  if(admin||e.role==='stall')choices.stall='摊位流水';
  if(e.role==='stall'&&!admin)delete choices.roster;
  if(!choices[section])section=Object.keys(choices)[0];
  const statusLine=admin?e.roster.length+' 名到场 · '+e.assignments.length+' 名志愿者':(roles[e.role]||'')+' '+(e.group||'')+' · '+(e.confirmed?'已确认服务':'待确认服务')+' · '+e.points+' 积分';
  slot.append(panel(field('选择活动',pick),compact(h(e.title),hint(statusLine),e.summary?text(e.summary):null),
    admin&&!e.closed?actions(confirmAction('结束活动','close_event',{eventId},'danger','确认结束本场活动？结束后将停止现场录入。')):null),
    tabs(choices,section,k=>{section=k;return workspace()}));
  if(section==='roster')roster(slot,e);
  if(section==='team')team(slot,e);
  if(section==='book')book(slot,e);
  if(section==='stall')stall(slot,e);
}
function team(slot,e){
  const user=need(100),role=required(select(rolesForAssignment())),group=select(groups);
  const groupLabel=field('带队组别',group);groupLabel.hidden=true;
  role.onchange=()=>{groupLabel.hidden=role.value!=='lead';group.required=!groupLabel.hidden};
  if(!e.closed)slot.append(panel(h('安排岗位'),form(()=>update('assign',{eventId,username:user.value.trim(),role:role.value,group:role.value==='lead'?group.value:null}),
    box('three',field('志愿者用户名',user),field('岗位',role),groupLabel),actions(submit('保存安排')))));
  slot.append(panel(h('本场志愿者'),list(e.assignments.map(v=>box('stack tray',line(sub(v.username),hint(roles[v.role]+' '+(v.group||''))),
    hint((v.confirmed?'已确认':'待确认')+' · 本场 '+v.points+' 积分 · 余额 '+v.balance),
    actions(!v.confirmed?confirmAction('确认服务','confirm_service',{eventId,username:v.username}):null,
      confirmAction('撤销访问','assign',{eventId,username:v.username,role:'remove'},'danger','撤销 '+v.username+' 对本场活动的访问？已有服务记录将保留。'),
      button('积分调整',()=>pointsDialog(e,v),'link')))))));
}
function rolesForAssignment(){return {lead:roles.lead,sign:roles.sign,stall:roles.stall}}
function roster(slot,e,{skipStart=false}={}){
  if(!e.closed&&!skipStart)slot.append(panel(line(h('现场签到'),button('临时登记',()=>temporary(e),'link')),hint('核验孩子的会员码并确认实际到场，每场只记一次。'),button('扫码或输入编号',()=>scan(e),'')));
  slot.append(panel(line(h('到场名单'),hint(e.roster.length+' 人')),list(e.roster.map(c=>box('tray stack',
    line(sub(c.name),hint(c.group)),(admin||e.role==='lead')?line(hint(c.report?.published?'已发布报告':c.report?'待审核':'尚无报告'),actions(
      button('成长报告',()=>reportEditor(e,c)),c.consent?button('照片 · '+(c.photos||[]).length,()=>photos(e,c),'link'):hint('未授权照片'))):null)),'还没有签到记录。')));
}
function groupPick(e){const group=required(select(groups,e.group||''));group.disabled=e.role==='lead';return group}
function temporary(e){
  const name=need(40),group=groupPick(e);
  sheet('临时登记',form(async()=>{
    const result=await work('temporary',{eventId,name:name.value.trim(),group:group.value});
    sheet('临时编号',hint('请让监护人保存编号，在家庭主页申请关联。'),codeCard(result.code));
  },field('孩子称呼',name),field('小组',group),submit('生成临时编号')));
}
function scan(e){
  const code=need(40),group=groupPick(e),video=node('video'),canvas=node('canvas'),target=stack(),out=stack();
  const file=input('file','',{accept:'image/jpeg,image/png,image/webp'});video.muted=true;video.playsInline=true;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  let stopped=false,stream,frame;
  function stop(){stopped=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;target.replaceChildren()}
  async function lookup(){
    stop();out.replaceChildren();const value=code.value.trim().toUpperCase();
    if(!/^MD-[0-9A-F]{32}$/.test(value))throw new UserError('请使用有效的会员编号。');
    const found=await work('lookup',{eventId,code:value});
    if(code.value.trim().toUpperCase()!==value)return;
    out.replaceChildren(sub(found.name),found.attended?hint('已在'+found.group+'签到。'):form(()=>update('attend',{eventId,code:value,group:group.value},'签到成功'),field('小组',group),submit('确认到场')));
  }
  function decode(source,w,h){
    const k=Math.min(1,1152/Math.max(w,h));canvas.width=w*k;canvas.height=h*k;
    context.drawImage(source,0,0,canvas.width,canvas.height);
    const pixels=context.getImageData(0,0,canvas.width,canvas.height);
    return jsQR(pixels.data,pixels.width,pixels.height)?.data;
  }
  async function camera(){
    stop();stopped=false;
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(stopped||!dialog.open){stop();return}
      target.append(video,button('关闭摄像头',stop));video.srcObject=stream;await video.play();
    }catch{stop();throw new UserError('无法使用摄像头，请选择截图或手动输入。')}
    function loop(){
      if(stopped)return;
      if(video.videoWidth&&!working){
        const value=decode(video,video.videoWidth,video.videoHeight);
        if(value){code.value=value;act(code,lookup);return}
      }
      frame=requestAnimationFrame(loop);
    }frame=requestAnimationFrame(loop);
  }
  file.onchange=()=>act(file,async()=>{
    stop();const f=file.files[0];if(!f)return;
    if(f.size>12000000)throw new UserError('请选择小于 12 MB 的图片。');
    const bitmap=await createImageBitmap(f);const value=decode(bitmap,bitmap.width,bitmap.height);bitmap.close();
    if(!value)throw new UserError('未识别到二维码，请换一张清晰的图片。');code.value=value;await lookup();
  });
  code.oninput=()=>out.replaceChildren();
  const options=admin?'或选择二维码截图':'有会员码截图？从相册选择';
  sheet(admin?'核验会员':'给到场孩子签到',!admin?hint('先扫家长的会员码，或输入会员编号。查到孩子后，核对名字和小组，再确认到场。'):null,
    button('打开摄像头',camera),target,field(options,file),form(lookup,field('会员编号',code),submit(admin?'查询会员':'查找孩子')),out);
  stopMedia=stop;
}
function reportEditor(e,c){
  const r=c.report;
  if(!admin&&(e.closed||r?.published)){
    if(r)reportView(r);else sheet('成长报告',hint('本场活动已结束，暂无报告。'));
    return;
  }
  const fields=ratingDimensions.map(([key,label,help])=>{
    const n=select([1,2,3,4,5],r?.scores?.[key],'未观察');
    return {key,n,field:compact(field(label,n),hint(help))};
  });
  const comment=input('textarea',r?.comment,{required:true,maxLength:500});
  const advice=input('textarea',r?.advice,{maxLength:500});
  async function save(published){
    if(!comment.reportValidity())return;
    if(published&&!confirm('确认向该孩子的监护人发布报告？'))return;
    const scores=Object.fromEntries(fields.map(({key,n})=>[key,n.value?+n.value:null]));
    await update('report',{eventId,memberId:c.id,scores,comment:comment.value.trim(),advice:admin?advice.value.trim():'',published},published?'报告已发布':'已保存，等待审核');
  }
  sheet(c.name+'的成长报告',hint(e.title+' · '+e.date),
    hint('仅记录本场观察。1 表示需持续协助，5 表示能独立完成并帮助他人。没看到的行为不要打分。'),
    form(()=>save(false),box('two',fields.map(x=>x.field)),field('具体表现',comment),
      admin?field('成长建议（仅填写经授权的专业建议）',advice):null,
      actions(!r?.published?submit(admin?'保存草稿':'提交审核'):null,admin?button(r?.published?'更新已发布报告':'审核并发布',()=>save(true),''):null)));
}
async function viewPhoto(p,back){
  const result=await work('image',{photoId:p.id});
  const img=node('img','photo');img.alt='活动照片';
  if(!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(result.data))throw new UserError('暂时无法读取照片。');
  img.src=result.data;
  sheet('活动照片',img,hint(status(p.status)),admin?actions(...Object.entries({approved:'通过',normal:'普通',select:'精选',rejected:'不通过并删除'}).map(([s,label])=>
     confirmAction(label,'moderate',{eventId,photoId:p.id,status:s},s==='rejected'?'danger':'sub'))):null,
     button('返回相册',back,'link'));
}
async function compress(f){
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>12000000)throw new UserError('请选择 12 MB 以内的 JPEG、PNG 或 WebP。');
  const image=await createImageBitmap(f);
  try{
    const canvas=node('canvas'),ctx=canvas.getContext('2d');
    for(const edge of [1500,1100,820,600]){
      const scale=Math.min(1,edge/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const jpg=canvas.toDataURL('image/jpeg',.82);
      if(jpg.length<409600)return jpg;
    }
    throw new UserError('照片过大，请选择其他照片。');
  }finally{image.close()}
}
function photos(e,c){
  const file=input('file','',{accept:'image/jpeg,image/png,image/webp',multiple:true,required:true});
  const progress=hint('');
  sheet(c.name+'的活动照片',hint('仅上传本场已获监护人授权的照片，不上传未获授权的同伴影像。每位孩子每场最多 20 张。'),
    !e.closed?form(async()=>{
      const files=Array.from(file.files);if(files.length>20)throw new UserError('每次最多选择 20 张。');
      let count=0;
      for(const f of files){
        progress.textContent='正在处理 '+(count+1)+' / '+files.length;
        try{const jpg=await compress(f);await work('photo',{eventId,memberId:c.id,data:jpg});count++}
        catch(error){if(!token)throw error;file.value='';progress.textContent='已确认上传 '+count+' 张。请刷新核对后再选择剩余照片。';throw error}
      }
      dismiss();await refreshAfterWrite('已提交 '+count+' 张照片');
    },field('从相册选择',file),progress,submit('上传审核')):null,
    list(c.photos.map((p,i)=>button('照片 '+(i+1)+' · '+status(p.status),()=>viewPhoto(p,()=>photos(e,c)),'rowbutton'))));
}
function childPick(e,optional=false){
  const n=select(e.roster.map(c=>[c.id,c.name+' · '+c.group]),'',optional?'未关联':'选择已签到的孩子');
  n.required=!optional;return n;
}
function pointsDialog(e,v){
  const child=childPick(e),delta=number(-10000,10000),reason=need(160),nonce=crypto.randomUUID();
  sheet(v?v.username+'的积分调整':'记录公益积分',form(async()=>{
    if(!+delta.value)throw new UserError('调整分值不能为零。');
    const who=v?v.username:child.selectedOptions[0].textContent;
    if(!confirm('确认给 '+who+' 记录 '+delta.value+' 分？'))return;
    await update(v?'vol_adjust':'points',{eventId,...(v?{username:v.username}:{memberId:child.value}),delta:+delta.value,reason:reason.value.trim(),nonce});
  },v?null:field('孩子',child),field('分值（可填负数）',delta),
    box('inline',[.5,1,2,5,-1,-2].map(n=>button((n>0?'+':'')+n,()=>delta.value=n))),
    field('调整原因',reason),submit('记录积分')));
}
function book(slot,e){
  slot.append(panel(line(h('公益积分流水'),!e.closed&&e.roster.length?button('录入积分',()=>pointsDialog(e),''):null),
    list(e.entries.map(t=>row((e.roster.find(c=>c.id===t.memberId)?.name||'会员')+' · '+(t.delta>0?'+':'')+t.delta,t.reason+' · '+localTime(t.at),
      t.reversed?hint('已冲正'):admin?confirmAction('冲正','reverse',{eventId,entryId:t.id},'danger','确认冲正这条积分记录？原记录将保留。'):null)))));
}
function sale(e,game){
  const item=need(),qty=number(1,9999,1,1),amount=number(.01,game?10000:1000000);
  const pay=required(select(['微信','现金','其他'])),member=childPick(e,!game),nonce=crypto.randomUUID();
  sheet(game?'积分核销':'登记收款',form(async()=>{
    const detail=game?member.selectedOptions[0].textContent+' 扣除 '+amount.value+' 积分':'已实收 ¥'+amount.value;
    if(!confirm('确认'+detail+'？'))return;
    const p={eventId,item:item.value.trim(),nonce,memberId:member.value||null};
    await update(game?'game':'sale',{...p,...(game?{cost:+amount.value}:{cents:Math.round(+amount.value*100),pay:pay.value,qty:+qty.value})});
  },field(game?'核销项目':'商品',item),field(game?'参与孩子':'关联孩子（选填）',member),
  !game?box('two',field('数量',qty),field('收款方式',pay)):null,field(game?'扣除积分':'实收总额（元）',amount),
  submit(game?'确认核销':'登记实收')));
}
function stall(slot,e,{skipStart=false,showGame=false}={}){
  if(!e.closed&&skipStart&&showGame&&e.roster.length)slot.append(panel(h('兑换活动积分'),hint('确认孩子已签到后，才能登记扣除积分。'),button('登记积分兑换',()=>sale(e,true))));
  if(!e.closed&&!skipStart)slot.append(panel(h('现场收款'),hint('这里只登记线下实收金额，不会发起支付。'),actions(
    e.roster.length?button('积分核销',()=>sale(e,true)):null,button('登记实收',()=>sale(e,false),''))));
  slot.append(panel(h('收款流水'),list(e.sales.map(s=>box('tray stack',line(sub(s.item+' × '+s.qty),text('¥'+(s.cents/100).toFixed(2))),
    hint([s.pay,status(s.status),localTime(s.at),e.roster.find(c=>c.id===s.memberId)?.name].filter(Boolean).join(' · ')),
    admin&&s.status!=='refunded'?actions(confirmAction('已线下退款','sale_status',{eventId,saleId:s.id,status:'refunded'},'danger'),
      s.status==='pending'?confirmAction('确认实收','sale_status',{eventId,saleId:s.id,status:'confirmed'}):null):null)))));
}
