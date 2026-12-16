// Staff and volunteers share the event renderer, never the authorization check.
const admin=PORTAL==='staff',groups=['红组','黄组','蓝组','绿组','紫组'];
const roles={lead:'带队组',sign:'签到组',stall:'摆摊组',admin:'管理员'};
const tagOptions=['新会员','常规活动参与','亲子活动','手工实践','志愿服务','资料待完善'];
let tab=admin?'directory':'profile',eventId='',section='roster',filters={},page=0;
function clearWork(){tab=admin?'directory':'profile';eventId='';section='roster';filters={};page=0}
function tabs(choices,active,run){
  const bar=box('tabs');bar.setAttribute('role','group');
  for(const [id,name] of Object.entries(choices)){
    const b=button(name,async()=>{
      if(id===active)return;
      const from=(bar.querySelector('[aria-pressed=true]')||b).getBoundingClientRect();
      try{await run(id)}
      catch(error){requestAnimationFrame(()=>{if(b.isConnected)b.focus({preventScroll:true})});throw error}
      const to=app.querySelector('[data-view="'+id+'"]');
      if(to){
        to.focus({preventScroll:true});
        // Slide the highlight between labels, without moving the labels themselves.
        if(!reduced()&&to.animate&&from.width>0&&Math.abs(from.y-to.getBoundingClientRect().y)<8){
          const rect=to.getBoundingClientRect(),chip=box('tab-slide');
          to.parentElement.append(chip);
          const anim=chip.animate([
            {transform:'translateX('+(from.x-rect.x)+'px) scaleX('+(from.width/rect.width)+')'},
            {transform:'none'}],{duration:245,easing:'cubic-bezier(.23,.86,.26,1)'});
          chip.style.cssText='left:'+to.offsetLeft+'px;width:'+rect.width+'px;height:'+rect.height+'px;top:'+to.offsetTop+'px';
          anim.onfinish=anim.oncancel=()=>chip.remove();
        }
      }

    });
    b.dataset.view=id;b.setAttribute('aria-pressed',String(id===active));bar.append(b)
  }return bar;
}
const need=(length=80,value='')=>input('text',value,{required:true,maxLength:length,pattern:'.*\\S.*'});
const number=(min=0.01,max=100000,step=.01,value='')=>input('number',value,{step,min,max,required:true,inputMode:'decimal'});
function required(n){n.required=true;return n}
function confirmAction(label,action,p,cls='sub',prompt){
  return button(label,()=>{if(confirm(prompt||'确认'+label+'？'))return update(action,p)},cls);
}
async function workspace(){
  const menus=admin?{directory:'家庭名册',events:'活动管理',review:'申请审核',access:'账号权限'}:{profile:'我的服务',events:'现场工作',wallet:'积分明细'};
  const slot=box('stack content-view '+tab);
  const nav=tabs(menus,tab,async k=>{
    // Another portal may just have enrolled a child, submitted a claim or updated an assignment.
    if(k!=='access')data=await work('dashboard');
    tab=k;return workspace();
  });nav.setAttribute('aria-label',admin?'管理功能':'志愿服务');
  const prior=app.querySelector('.work-shell');
  const shell=box('stack work-shell'+(prior?'':' enter'),box('work-head',title(admin?'会员管理':'志愿者工作台'),nav),slot);
  if(prior?.dataset.viewKey===tab)slot.classList.add('same-view');
  shell.dataset.viewKey=tab;app.replaceChildren(shell);
  if(tab==='directory')await directory(slot);
  if(tab==='events')(admin?events:volunteerEvents)(slot);
  if(tab==='review')review(slot);
  if(tab==='wallet')wallet(slot);
  if(tab==='profile'&&!admin)volunteerProfile(slot);
  if(tab==='access'){
    const u=need(100);
    slot.append(panel(h('开通家庭会员'),hint(FAMILY_SMS_ENABLED?'仅为已核实身份的家庭开通。新家庭可提供开通码；旧账号按用户名开通。':'仅为已核实身份的家庭开通，输入工作人员已创建的家长账号。'),
      form(async()=>{if(!confirm('确认已核实家长身份，并为该账号开通家庭权限？'))return;await rpc('member_enable_parent',{p_username:u.value.trim()});u.value='';notice('家庭权限已开通',true)},
        field(FAMILY_SMS_ENABLED?'家长用户名或开通码':'家长用户名',u),actions(submit('开通权限'))),Object.assign(node('a','','原积分管理 ›'),{href:'/admin/'})));
  }
}
async function directory(slot){
  const query=input('search',filters.query,{maxLength:80,placeholder:'姓名、电话、学校或会员编号'});
  const age=select(ages,filters.ageBand,'全部年龄'),interest=select(services,filters.interest,'不限意向');
  const psych=select({yes:'同意咨询联系',no:'明确不需要',unset:'未填写'},filters.psych,'全部意向'),tag=select(tagOptions,filters.tag,'全部标签');
  const results=panel(hint('正在读取家庭档案…'));
  const dateRange=select({week:'近 7 天',month:'近 30 天',calendar:'本月',custom:'自定义日期'},filters.range||'','不限日期');
  const from=input('date',filters.from||'',{max:chinaToday()}),to=input('date',filters.to||'',{max:chinaToday()});
  const dateFields=box('two',field('注册开始日期',from),field('注册截止日期',to));
  dateFields.classList.add('date-pair');
  dateRange.onchange=()=>{
    dateFields.hidden=dateRange.value!=='custom';
    from.disabled=to.disabled=dateFields.hidden;
  };
  dateRange.onchange();
  const grade=select(grades,filters.grade,'全部年级'),source=select(sourceOptions,filters.source,'全部来源');
  const school=input('text',filters.school||'',{maxLength:80,placeholder:'输入学校全名或简称'});
  const activity=select((data.events||[]).filter(e=>e.date<=chinaToday()).map(e=>[e.id,eventLabel(e)]),filters.activityId,'不限场次');
  const participation=select({none:'暂无到场记录',any:'到场至少 1 场',once:'只到场 1 场',repeat:'到场 2 场及以上'},filters.participation,'不限次数');
  const recency=select({month:'近 30 天',quarter:'近 90 天'},filters.recency,'不限时间');
  const support=select({article:supportFormats.article,workshop:supportFormats.workshop,private:supportFormats.private},filters.supportFormat,'不限方式');
  const sort=select({updated:'最近更新',newest:'最近注册',oldest:'最早注册',recentActivity:'最近到场'},filters.sort||'updated',null);
  const advanced=node('details','',node('summary','','更多筛选',passIcon('arrow')),box('stack',
    sub('孩子与来源'),box('two',field('学校',school),field('孩子年级',grade),field('孩子年龄段',age),field('注册来源',source)),
    sub('活动参与'),box('two',field('孩子到场场次',activity),field('家庭到场次数',participation),field('家庭最近到场',recency),field('儿童标签',tag)),
    sub('家长填写的意向'),box('two',field('服务意向',interest),field('咨询联系意向',psych),field('希望的支持方式',support)),
    hint('学校、年级、标签和场次须匹配同一个孩子。家庭到场次数按场次去重。')
  ));
  advanced.open=!!(filters.ageBand||filters.grade||filters.source||filters.interest||filters.tag||filters.psych||filters.school||filters.activityId||filters.participation||filters.recency||filters.supportFormat);
  // Keep impossible combinations out of the query; never silently drop another filter.
  function lockConflicts(){
    const noVisits=participation.value==='none',noContact=['no','unset'].includes(psych.value);
    activity.disabled=recency.disabled=noVisits;
    participation.querySelector('[value=none]').disabled=!!(activity.value||recency.value);
    support.disabled=noContact;
    for(const opt of psych.options)if(['no','unset'].includes(opt.value))opt.disabled=!!support.value;
    const notes=[];
    if(noVisits)notes.push('暂无到场记录，不能选择场次和最近到场时间。');
    else if(activity.value||recency.value)notes.push('如需查找未到场家庭，请先清空场次和到场时间。');
    if(noContact)notes.push('未同意咨询联系，不筛选支持方式。');
    else if(support.value)notes.push('选择支持方式时仅匹配已同意咨询联系的家庭。');
    constraints.textContent=notes.join(' ');
    constraints.hidden=!notes.length;
  }
  const constraints=hint('');constraints.setAttribute('role','status');
  advanced.lastElementChild.append(constraints);
  for(const el of [activity,recency,participation,psych,support])el.addEventListener('change',lockConflicts);
  lockConflicts();
  const find=submit('查找家庭');find.setAttribute('aria-label','查找家庭');
  const reset=button('重置',()=>{page=0;filters={};return workspace()},'link');
  const queryField=field('搜索',query);queryField.classList.add('query-field');queryField.append(passIcon('search'));
  function shiftDate(iso,days){const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
  const search=form(async()=>{
    const today=chinaToday(),range=dateRange.value;
    const start=range==='custom'?from.value:range==='week'?shiftDate(today,-6):range==='month'?shiftDate(today,-29):range==='calendar'?today.slice(0,7)+'-01':'';
    const end=range==='custom'?to.value:range?today:'';
    if(range==='custom'&&!start&&!end){from.focus();throw new UserError('请选择至少一个注册日期。')}
    if(start&&end&&start>end){to.focus();throw new UserError('注册起始日期不能晚于截止日期。')}
    if(participation.value==='none'&&(activity.value||recency.value)){participation.focus();throw new UserError('没有到场记录的家庭不能同时按到场场次或时间筛选。')}
    if(['no','unset'].includes(psych.value)&&support.value){support.focus();throw new UserError('支持方式仅适用于同意咨询联系的家庭。')}
    filters={school:school.value.trim(),activityId:activity.value,participation:participation.value,recency:recency.value,supportFormat:support.value,query:query.value.trim(),ageBand:age.value,grade:grade.value,source:source.value,interest:interest.value,tag:tag.value,psych:psych.value,range,from:start,to:end,sort:sort.value};
    page=0;await fetchPage(0);
    const pos=results.getBoundingClientRect();
    if(pos.top<68||pos.top+Math.min(220,pos.height)>innerHeight)
      results.scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'});
  },queryField,field('注册日期',dateRange),field('排列顺序',sort),dateFields,advanced,actions(reset,find));
  search.setAttribute('aria-label','查找家庭');
  const findPanel=panel(search);findPanel.classList.add('search-panel');
  results.classList.add('result-panel');results.setAttribute('aria-live','polite');slot.append(findPanel,results);
  async function fetchPage(i){
    const controls=Array.from(search.elements);
    for(const el of controls)el.disabled=true;
    search.setAttribute('aria-busy','true');
    find.textContent='读取中…';results.inert=true;
    results.setAttribute('aria-busy','true');
    try{await drawPage(i)}
    catch(error){
      results.replaceChildren(hint('未能读取家庭档案，请重新查找。'));
      throw error;
    }finally{
      results.inert=false;results.removeAttribute('aria-busy');
      for(const el of controls)el.disabled=false;
      find.textContent='查找家庭';search.removeAttribute('aria-busy');
      dateRange.onchange();lockConflicts();
    }
  }
  async function drawPage(i){
    const res=await work('directory',{school:filters.school||null,activityId:filters.activityId||null,participation:filters.participation||null,supportFormat:filters.supportFormat||null,
      activeSince:filters.recency?shiftDate(chinaToday(),filters.recency==='month'?-29:-89):null,ageBand:filters.ageBand||null,grade:filters.grade||null,source:filters.source||null,interest:filters.interest||null,
      psychology:filters.psych==='unset'?null:tri(filters.psych||''),psychologyUnset:filters.psych==='unset',offset:i*50,query:filters.query||'',tag:filters.tag||'',registeredFrom:filters.from||null,registeredTo:filters.to||null,sort:filters.sort||'updated'});
    page=i;
    const go=async p=>{await fetchPage(p);results.scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'})};
    const prev=button('上一页',()=>go(page-1)),next=button('下一页',()=>go(page+1));
    prev.disabled=page===0;next.disabled=(page+1)*50>=res.total;
    const labels=['家庭','孩子与学校','注册日期与来源','到场记录','服务意向'];
    const head=box('family-head',...labels.map(t=>node('span','',t)));head.setAttribute('aria-hidden','true');
    const rows=res.families.map(f=>{
      const children=f.children.map(c=>[c.name,c.grade,c.school].filter(Boolean).join(' · '));
      const registered=f.registeredDate?'注册 '+f.registeredDate:'注册日期未填';
      const attendance=f.activityCount?'到场 '+f.activityCount+' 场 · 最近 '+f.lastActivityDate:'暂无到场记录';
      const interests=(f.interests||[]).map(k=>services[k]).filter(Boolean).join('、')||'未填意向';
      const cells=box('family-cells',sub(f.parentName),text(children.join('\n')||'暂无孩子资料'),
        compact(text(registered),hint(sourceOptions[f.source]||'未填来源')),text(attendance),text(interests),passIcon('next'));
      const b=button(cells,()=>familyDetail(f),'rowbutton');
      b.setAttribute('aria-label',labels.map((name,j)=>name+'：'+cells.children[j].textContent).join('，'));
      return b;
    });
    results.replaceChildren(box('record-heading',h('家庭名册'),node('span','family-total',res.total+' 户')),
      rows.length?box('family-table',head,...rows):hint('没有符合条件的家庭。'),
      ...(res.total>50?[line(prev,hint('第 '+(page+1)+' 页'),next)]:[]));
  }
  await fetchPage(page);
}
function familyDetail(f){
  const link=node('a','',f.parentContact);link.href='tel:'+f.parentContact.replace(/[^+0-9]/g,'');
  sheet(f.parentName+'的家庭',link,f.registeredDate?hint('注册日期：'+f.registeredDate):null,hint('来源：'+(sourceOptions[f.source]||'未填写')),text((f.interests||[]).map(k=>services[k]).join('、')||'未选择服务意向'),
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
  if(!admin)return;
  const pending=[];
  for(const e of data.events||[])for(const c of e.roster||[]){
    const item=(name,open)=>button(compact(sub(c.name+' · '+name),hint(eventLabel(e))),()=>{
      eventId=e.id;section='roster';return open();
    },'rowbutton');
    if(c.report&&!c.report.published)pending.push(item('成长报告',()=>reportEditor(e,c)));
    if(c.consent)(c.photos||[]).forEach((p,i)=>{
      if(p.status==='pending')pending.push(item('照片 '+(i+1),()=>viewPhoto(p,()=>photos(e,c))));
    });
  }
  if(pending.length)slot.append(panel(line(h('待审核的报告与照片'),hint(pending.length+' 项')),list(pending)));
  slot.append(panel(h('关联活动申请'),list((data.links||[]).map(r=>box('tray stack',sub(r.title),hint(eventLabel(r,false)),text('临时登记：'+r.temporaryName+' · '+r.group),text('申请关联：'+r.name),
    r.status==='pending'?actions(confirmAction('驳回','link_status',{linkId:r.id,status:'rejected'},'danger'),confirmAction('已核验，确认关联','link_status',{linkId:r.id,status:'approved'},'')):hint(status(r.status)))))),
  panel(h('儿童积分预约'),requests(data.requests,'resolve')),panel(h('志愿者兑换'),requests(data.volunteerRequests,'vol_resolve')));
}
function requests(rows,action){
  return list((rows||[]).map(r=>box('tray management-row',compact(box('record-heading',sub((r.username||r.name)+' · '+r.item),node('span','role-chip',status(r.status))),hint([r.cost+' 积分',localTime(r.at)].join(' · '))),
    action&&r.status==='pending'?actions(confirmAction('取消并退回',action,{requestId:r.id,status:'cancelled'},'danger'),confirmAction('确认完成',action,{requestId:r.id,status:'completed'})):null)));
}
function volunteerProfile(slot){
  const history=data.volunteerHistory||(data.events||[]).filter(e=>e.confirmed);
  const upcoming=(data.events||[]).filter(e=>!e.closed&&e.date>=chinaToday())
    .sort((a,b)=>a.date.localeCompare(b.date)||String(a.startTime||'99:99').localeCompare(String(b.startTime||'99:99')));
  const metrics=box('vol-profile-metrics',compact(node('strong','big',String(data.volunteerPoints??0)),hint('可用积分')),
    compact(node('strong','big',String(history.length)),hint('已参加活动')));
  const trace=button('查看积分明细',()=>{tab='wallet';return workspace()},'link');trace.append(passIcon('go'));
  const points=panel(box('panel-toolbar',h(data.volunteerName?'你好，'+data.volunteerName:'我的服务记录'),trace),metrics);
  points.classList.add('vol-profile-hero');
  function serviceMeta(e){
    return box('when-where',eventClock(e)?box('meta',passIcon('time'),text(eventClock(e))):null,
      e.venue?box('meta',passIcon('place'),text(e.venue)):null,e.closed?text('已结束'):null);
  }
  function serviceDate(e,tile=false){
    const [year,month,day]=e.date.split('-');
    const label=(year!==chinaToday().slice(0,4)?year+'年':'')+Number(month)+'月';
    const date=tile?node('time','service-date',node('span','',label),node('strong','',day)):node('time','',label+Number(day)+'日');
    date.dateTime=e.date;date.setAttribute('aria-label',e.date);return date;
  }
  const badge=e=>node('span','role-chip',[roles[e.role],e.group].filter(Boolean).join(' · '));
  const records=panel(h('我参加的活动'),list(history.map(e=>box('vol-profile-row',serviceDate(e,true),
    compact(box('record-heading',sub(e.title),badge(e)),serviceMeta(e)),node('strong','num',String(e.points??0)+' 分'))),'还没有已确认的服务记录。'));
  records.classList.add('service-history');
  const next=upcoming[0];
  const start=button('进入现场工作',async()=>{
    data=await work('dashboard');
    if(!data.events?.some(x=>x.id===next.id&&!x.closed)){
      await workspace();notice('这场活动的安排有变化，请重新选择。');return;
    }
    eventId=next.id;section='roster';tab='events';await workspace();topPage();
  },'enter-work');start.append(passIcon('go'));
  const upcomingPanel=next?panel(compact(box('meta',passIcon('date'),serviceDate(next),text('下一场活动')),
    box('record-heading',h(next.title),badge(next)),serviceMeta(next)),box('upcoming-actions',start)):
    panel(h('近期安排'),hint('暂时没有新安排。'),(data.events||[]).some(e=>!e.closed)?button('查看现场工作',()=>{tab='events';return workspace()},'sub'):null);
  upcomingPanel.classList.add('vol-profile-next');
  slot.append(box('vol-profile-grid',points,upcomingPanel),records);
}
function wallet(slot){
  const item=need(),cost=number();
  slot.append(panel(box('panel-toolbar',compact(hint('可用积分'),node('strong','big',data.volunteerPoints)),button('申请兑换',()=>sheet('申请兑换',hint('与管理员核实奖品和所需积分，申请后等待审核。'),
    form(()=>update('vol_redeem',{cost:+cost.value,item:item.value.trim()}),field('奖品',item),field('积分',cost),submit('提交申请'))))),h('兑换记录'),requests(data.volunteerRequests)),panel(h('积分流水'),ledger(data.volunteerLedger)));
}
function eventClock(e){
  return [e.startTime,e.endTime].filter(Boolean).join('–');
}
function eventLabel(e,includeTitle=true){
  return [[e.date,eventClock(e)].filter(Boolean).join(' '),includeTitle?e.title:'',e.venue,e.closed?'已结束':''].filter(Boolean).join(' · ');
}
function newEvent(){
  const t=need(100),day=input('date',chinaToday(),{required:true}),summary=input('textarea','',{maxLength:1000});
  const venue=input('text','',{maxLength:120,placeholder:'场馆、楼层或集合地点'}),start=input('time'),end=input('time');
  sheet('新建活动',form(async()=>{
    if(end.value&&!start.value){start.focus();throw new UserError('请先填写开始时间。')}
    if(end.value&&end.value<=start.value){end.focus();throw new UserError('结束时间需晚于当天的开始时间。')}
    const result=await work('create_event',{title:t.value.trim(),date:day.value,summary:summary.value.trim(),venue:venue.value.trim(),startTime:start.value,endTime:end.value});
    dismiss();eventId=result.id;section='team';await refreshAfterWrite('活动已创建，可以安排岗位了。');
    app.querySelector('[data-view="team"]')?.focus({preventScroll:true});
  },field('活动名称',t),field('活动日期',day),
    box('two time-range',field('开始时间（选填）',start),field('结束时间（选填）',end)),
    field('活动地点（选填）',venue),field('活动简介（选填）',summary),submit('创建活动')));
}
function changeAssignment(control,previous){
  if(working||!(data.events||[]).some(e=>e.id===control.value)){control.value=previous;return}
  if(previous===control.value)return;
  const selectedEvent=control.value;
  const destination=data.events.find(x=>x.id===selectedEvent);
  if(control.id==='assigned-role'&&!confirm('将同时切换到「'+destination.title+'」'+eventLabel(destination,false)+'，并显示该场的'+(roles[destination.role]||'岗位')+'工作。继续吗？')){
    control.value=previous;return;
  }
  return act(control,async()=>{
    try{data=await work('dashboard')}
    catch(error){control.value=previous;throw error}
    const stillAssigned=data.events?.some(x=>x.id===selectedEvent);
    eventId=stillAssigned?selectedEvent:'';if(!admin||!stillAssigned)section='roster';await workspace();
    if(!stillAssigned)notice('活动或岗位安排有变化，请重新核对。');
    const next=$(control.id);
    next?.focus({preventScroll:true});
    if(control.id==='assigned-role'){
      const card=app.querySelector('.event-pass');
      if(card&&card.getBoundingClientRect().top<62)card.scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'});
    }
  });
}
function passIcon(kind){
  const n='http://www.w3.org/2000/svg',svg=document.createElementNS(n,'svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const p=document.createElementNS(n,'path');
  p.setAttribute('d',{
    date:'M7 5H5Q3 5 3 7V19Q3 21 5 21H19Q21 21 21 19V7Q21 5 19 5H7M7 3V7M17 3V7M3 10H21M8 14H10M14 14H16M8 17H10',
    place:'M19.5 10C19.5 16 12 22 12 22S4.5 16 4.5 10A7.5 7.5 0 0 1 19.5 10M14.5 10A2.5 2.5 0 1 1 9.5 10A2.5 2.5 0 1 1 14.5 10',
    time:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7v5l3 2',
    go:'M3 12H21M14 5L21 12L14 19',
    next:'M9 5L16 12L9 19',
    search:'M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15L21 21',
    check:'M4 13L10 19L20 5',
    arrow:'M7 9L12 14L17 9',
    role:'M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5M9 3V7M15 3V7M14 13A2 2 0 1 1 10 13A2 2 0 1 1 14 13M8 18Q12 13.5 16 18'
  }[kind]);svg.append(p);return svg;
}
function activityPass(e,all){
  const pick=select(all.map(x=>[x.id,eventLabel(x)]),e.id,null);
  pick.id='current-event';pick.onchange=()=>changeAssignment(pick,e.id);
  pick.setAttribute('aria-label','选择活动');pick.setAttribute('aria-describedby','active-title');
  const change=node('label','event-choose','选择活动',passIcon('arrow'),pick);
  const name=h(e.title);name.id='active-title';
  const info=box('stack event-detail',name,
    box('when-where',box('meta',passIcon('date'),text([e.date,eventClock(e)].filter(Boolean).join('　'))),
      e.venue?box('meta',passIcon('place'),text(e.venue)):null));
  info.setAttribute('aria-live','polite');info.setAttribute('aria-atomic','true');
  const flag=e.closed?'已结束':e.date===chinaToday()?'今天':'';
  if(all.length===1){pick.disabled=true;change.firstChild.data='仅此一场';change.querySelector('svg')?.remove()}
  const pass=panel(line(eyebrow('当前活动'+(flag?' · '+flag:'')),change),info);
  pass.classList.add('event-pass','vol-current');
  if(e.closed)pass.classList.add('archived');
  if(e.summary)pass.append(e.summary.length>65?node('details','pass-notes',node('summary','','查看活动简介'),text(e.summary)):text(e.summary));
  if(admin)pass.append(box('pass-footer',hint(e.roster.length+' 名到场 · '+e.assignments.length+' 名志愿者'),
    !e.closed?confirmAction('结束活动','close_event',{eventId},'danger','确认结束「'+e.title+'」？结束后将停止现场录入。'):null));
  return pass;
}
function volunteerEvents(slot){
  const all=data.events||[],today=chinaToday();
  const byTime=(a,b)=>a.date.localeCompare(b.date)||(a.startTime||'').localeCompare(b.startTime||'');
  const upcoming=all.filter(x=>!x.closed&&x.date>=today).sort(byTime);
  const e=all.find(x=>x.id===eventId)||upcoming[0]||all.find(x=>!x.closed)||all[0];
  if(!e){slot.append(panel(h('还没有安排给你的活动'),text('负责人为你分配岗位后，点右上角「刷新」查看。')));return}
  eventId=e.id;
  const roleName={sign:'现场签到',lead:'带队',stall:'摊位收款'};
  const job=x=>(roleName[x.role]||'岗位待确认')+(x.role==='lead'&&x.group?' · '+x.group:'');
  const rolePick=select([],null,null);rolePick.id='assigned-role';
  const others=all.filter(a=>a.id!==e.id&&roleName[a.role]).sort((a,b)=>Number(a.closed)-Number(b.closed)||byTime(a,b));
  const here=node('optgroup');here.label='本场岗位';here.append(new Option(job(e),e.id));rolePick.append(here);
  if(others.length){
    const elsewhere=node('optgroup');elsewhere.label='切换到其他活动的岗位';
    for(const x of others)elsewhere.append(new Option(job(x)+' · '+eventLabel(x),x.id));
    rolePick.append(elsewhere);
  }
  rolePick.disabled=!others.length;rolePick.value=e.id;rolePick.onchange=()=>changeAssignment(rolePick,e.id);
  const lead=e.role==='lead',stallRole=e.role==='stall',signer=e.role==='sign';
  const jobPanel=panel(box('job-header',box('meta',passIcon('role'),sub('我的岗位')),field('选择岗位',rolePick)));
  jobPanel.classList.add('job-panel');
  if(others.length){
    const note=hint('每场一个岗位。选择其他场次的岗位会同时切换活动。');
    note.id='assignment-note';note.classList.add('job-guidance');rolePick.setAttribute('aria-describedby',note.id);
    jobPanel.append(note);
  }
  slot.append(box('vol-hero',activityPass(e,all),jobPanel));
  if(e.closed){jobPanel.append(h('活动已结束'),hint('这场活动已停止录入。需要更正请联系负责人。'))}
  else if(signer||lead){
    jobPanel.append(compact(h('给到场孩子签到'),hint(lead?'扫描家长出示的会员码，核对孩子姓名后签到。本组名单会自动更新。':'扫描家长出示的会员码，核对孩子姓名和小组后再确认到场。')),
      box('vol-actions',button('开始签到',()=>scan(e),''),button('没有会员码，临时登记',()=>temporary(e))));
  }else if(stallRole){
    jobPanel.append(compact(h('摊位收款登记'),hint('收到款项后，记录商品、数量和实收金额。')),
      box('vol-actions',button('登记一笔收款',()=>sale(e,false),'')));
  }else{jobPanel.append(h('岗位还没确认'),hint('请联系现场负责人。'));return}
  if(lead){
    const view=section==='book'?'book':'roster';
    slot.append(tabs({roster:'本组名单与成长报告',book:'孩子积分记录'},view,async k=>{data=await work('dashboard');section=k;return workspace()}));
    if(view==='book')book(slot,e);
    else roster(slot,e,{skipStart:true});
  }else if(signer)roster(slot,e,{skipStart:true});
  else if(stallRole)stall(slot,e,{skipStart:true,showGame:true});
  slot.append(box('service-note',e.confirmed?passIcon('check'):null,hint(e.confirmed?'负责人已确认本场服务。':'服务记录待负责人确认。')));
}
function events(slot){
  const evs=data.events||[],e=evs.find(x=>x.id===eventId)||evs[0];
  if(!e){slot.append(panel(h('还没有活动'),hint('先创建活动，再为志愿者分配岗位。'),button('新建活动',newEvent,'')));return}
  eventId=e.id;
  const choices={roster:'现场名单',team:'人员分工',book:'公益积分',stall:'摊位流水'};
  if(!choices[section])section='roster';
  slot.append(activityPass(e,evs),box('event-tools',tabs(choices,section,async k=>{data=await work('dashboard');section=k;return workspace()}),button('新建活动',newEvent,'')));
  if(section==='roster')roster(slot,e);
  if(section==='team')team(slot,e);
  if(section==='book')book(slot,e);
  if(section==='stall')stall(slot,e);
}

function team(slot,e){
  const user=need(100),role=required(select(rolesForAssignment())),group=select(groups);
  const groupLabel=field('带队组别',group);groupLabel.hidden=true;
  role.onchange=()=>{groupLabel.hidden=role.value!=='lead';group.required=!groupLabel.hidden};
  if(!e.closed)slot.append(panel(h('安排岗位'),hint('每人每场一个岗位。确认服务前，可用同一用户名调整岗位。'),form(()=>update('assign',{eventId,username:user.value.trim(),role:role.value,group:role.value==='lead'?group.value:null}),
    box('three assignment-inputs',field('志愿者用户名',user),field('岗位',role),groupLabel),actions(submit('保存安排')))));
  slot.append(panel(h('本场志愿者'),list(e.assignments.map(v=>box('tray management-row',compact(box('record-heading',sub(v.username),node('span','role-chip',roles[v.role]+' '+(v.group||''))),
    hint((v.confirmed?'已确认':'待确认')+' · 本场 '+v.points+' 积分 · 余额 '+v.balance)),
    actions(!v.confirmed?confirmAction('确认服务','confirm_service',{eventId,username:v.username}):null,
      confirmAction('撤销访问','assign',{eventId,username:v.username,role:'remove'},'danger','撤销 '+v.username+' 对本场活动的访问？已有服务记录将保留。'),
      button('积分调整',()=>pointsDialog(e,v),'link')))))));
}
function rolesForAssignment(){return {lead:roles.lead,sign:roles.sign,stall:roles.stall}}
function roster(slot,e,{skipStart=false}={}){
  if(!e.closed&&!skipStart)slot.append(panel(line(h('现场签到'),button('临时登记',()=>temporary(e),'link')),hint('核验孩子的会员码并确认实际到场，每场只记一次。'),button('扫码或输入编号',()=>scan(e),'')));
  slot.append(panel(line(h('到场名单'),hint(e.roster.length+' 人')),e.role==='lead'&&!e.closed?hint('在已签到的孩子下方打开「成长报告」，记录活动表现并提交审核。'):null,list(e.roster.map(c=>box('tray stack',
    line(sub(c.name),hint(c.group)),(admin||e.role==='lead')?line(hint(c.report?.published?'已发布报告':c.report?'待审核':'尚无报告'),actions(
      button('成长报告',()=>reportEditor(e,c)),c.consent?button('照片 · '+(c.photos||[]).length,()=>photos(e,c),'link'):hint('未授权照片'))):null)),'还没有签到记录。')));
}
function groupPick(e){const group=required(select(groups,e.group||''));group.disabled=e.role==='lead';return group}
function temporary(e){
  const name=need(40),group=groupPick(e);
  sheet('临时登记',hint(eventLabel(e)),form(async()=>{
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
  sheet(admin?'核验会员':'给到场孩子签到',hint(eventLabel(e)),!admin?hint('先扫家长的会员码，或输入会员编号。查到孩子后，核对名字和小组，再确认到场。'):null,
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
  sheet(c.name+'的成长报告',hint(eventLabel(e)),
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
  sheet(c.name+'的活动照片',hint(eventLabel(e)),hint('仅上传本场已获监护人授权的照片，不上传未获授权的同伴影像。每位孩子每场最多 20 张。'),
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
  sheet(v?v.username+'的积分调整':'记录公益积分',hint(eventLabel(e)),form(async()=>{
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
  sheet(game?'积分核销':'登记收款',hint(eventLabel(e)),form(async()=>{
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
