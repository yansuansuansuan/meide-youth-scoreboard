const ages=[["0-3","0–3岁"],["4-6","4–6岁"],["7-9","7–9岁"],["10-12","10–12岁"],["13-15","13–15岁"],["16-18","16–18岁"],["18+","18岁以上"]];
const services={social:"社会实践活动",family:"家庭教育活动",volunteer:"亲子志愿服务"};
function chinaToday(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
function birthAge(birth,day=chinaToday()){if(!/^\d{4}-\d{2}-\d{2}$/.test(birth||"")||birth>day)return null;const date=new Date(birth+"T00:00:00Z");if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==birth)return null;return Number(day.slice(0,4))-Number(birth.slice(0,4))-(day.slice(5)<birth.slice(5)?1:0)}
const grades=["未入学","幼儿园小班","幼儿园中班","幼儿园大班",...Array.from({length:6},(_,i)=>"小学"+(i+1)+"年级"),"初一","初二","初三","高一","高二","高三","中职/技校","大学及以上","毕业/待确认","其他"];const sourceOptions={wechat:"微信公众号/朋友圈",school:"学校或老师推荐",community:"社区活动",mall:"商场/线下公益活动",friend:"亲友推荐",social:"小红书/抖音等平台",other:"其他",skip:"暂不透露"};const supportTopics={communication:"亲子沟通与家庭教育",emotion:"情绪管理与心理健康科普",peer:"同伴交往与社会适应",learning:"学习习惯与成长规划",none:"暂时没有需求"};const supportFormats={article:"公益科普资料",workshop:"家长课堂或公益讲座",private:"自行预约一对一咨询",none:"暂不需要"};function bandForAge(n){return n<=3?"0-3":n<=6?"4-6":n<=9?"7-9":n<=12?"10-12":n<=15?"13-15":n<=18?"16-18":"18+"}function validAge(n){return Number.isInteger(n)&&n>=0&&n<=25}function childAgeText(c){return c.birthday&&birthAge(c.birthday)!==null?birthAge(c.birthday)+"岁":Number.isInteger(c.age)?c.age+"岁（待补生日）":ageName(c.ageBand)}
const ratingDimensions=[["participation","参与主动性","是否愿意尝试并投入活动"],["responsibility","责任意识","是否认真完成分工、遵守约定"],["cooperation","团队协作","是否愿意倾听、分享、互相帮助"],["communication","沟通表达","是否能表达想法并回应他人"],["empathy","关爱与同理","是否尊重他人、关注他人的需要"],["reflection","实践与反思","是否尝试解决问题并总结收获"]];
const tri=v=>v===''?null:v==='yes';
function editor(newFamily){
  const required={required:true,maxLength:40,pattern:'.*\\S.*'};
  const name=input('text',family.parentName,{...required,id:'parentName',autocomplete:'name'});
  const contact=input('tel',family.parentContact,{id:'parentContact',autocomplete:'tel',required:true,maxLength:25,pattern:'[+]?[0-9][0-9 \\(\\)\\-]{5,23}'});
  const source=select(sourceOptions);source.required=true;
  contact.readOnly=family.contactLocked===true;
  if(contact.readOnly)contact.autocomplete='off';
  const guardian=box('stack',box('two',field('家长真实姓名',name),field('联系电话',contact)),contact.readOnly?hint('已使用开通家庭账号时的手机号。如需更换，请联系工作人员核对。'):null,newFamily?field('您从哪里了解到我们？',source):null);
  const children=stack(),add=button('＋ 添加孩子',()=>addChild({}));
  function addChild(c){
    if(children.childElementCount>=10)throw new UserError('最多可登记十位孩子。');
    const who=input('text',c.name,{...required,className:'childName'});
    const birth=input('date',c.birthday,{required:true,max:chinaToday(),className:'childAge'});
    const school=input('text',c.school,{...required,maxLength:100,placeholder:'尚未上学请填“未入学”',className:'childSchool'});
    const grade=select(grades,c.grade);grade.required=true;grade.className='childGrade';
    const remove=button('移除',()=>{section.remove();renumber()},'danger');
    const section=box('stack',line(sub(''),!c.memberId?remove:null),box('two',field('孩子姓名',who),field('出生日期',birth),field('就读学校',school),field('当前年级',grade)));
    section.values=()=>{const age=birthAge(birth.value);return {name:who.value.trim(),birthday:birth.value,age,ageBand:bandForAge(age),school:school.value.trim(),grade:grade.value,...(c.memberId?{memberId:c.memberId}:{})}};
    section.birth=birth;children.append(section);renumber();
  }
  function renumber(){
    [...children.children].forEach((s,i)=>{s.querySelector('h3').textContent='孩子 '+(i+1);s.classList.toggle('divider',i>0);
      const del=s.querySelector('.danger');if(del)del.hidden=children.childElementCount===1});
    add.hidden=children.childElementCount>=10;
  }
  (family.children.length?family.children:[{}]).forEach(addChild);
  const kids=box('stack family-kids',children,add);
  const contactOk=select({yes:'愿意，由工作人员联系我',no:'不需要'},'','暂不选择');
  const topic=select(supportTopics,'','暂不选择'),format=select(supportFormats,'','暂不选择');
  const choices=Object.entries(services).map(([key,label])=>check(label,input('checkbox',false,{value:key})));
  const needs=stack(node('fieldset','family-interests',node('legend','','想了解的活动（可多选）'),choices),
    field('是否愿意就心理咨询服务接受联系？',contactOk),box('two',field('希望了解的主题',topic),field('偏好的服务方式',format)));
  function skip(){for(const n of needs.querySelectorAll('input'))n.checked=false;for(const n of needs.querySelectorAll('select'))n.value=''}
  const consent=input('checkbox',false,{required:true});
  const privacy=box('stack compact divider',check('我是孩子的监护人，已阅读并同意以下资料使用说明。',consent),hint('姓名、电话及孩子资料用于家庭建档、活动核验与成长记录，仅本人和授权工作人员可按职责查看。活动照片另行征得同意。如需更正或撤回授权，请联系活动工作人员。'));
  const stages=[guardian,kids,needs],names=['家长信息','孩子资料','家庭教育服务需求'];
  const descriptions=['留下工作人员能联系到你的方式。','一次可以添加多个孩子，每个孩子有自己的会员码。','需要时再选。不填也可以正常建档和参加活动。'];
  const head=h(''),mark=eyebrow(''),bar=box('progress',...names.map(()=>node('span'))),buttons=actions(),intro=hint('');
  bar.setAttribute('aria-hidden','true');head.tabIndex=-1;
  buttons.classList.add('wizard-actions');
  let step=0;
  function show(i){
    step=i;head.textContent=newFamily?names[i]:'家庭档案';mark.textContent='第 '+(i+1)+' 步，共 3 步';intro.textContent=newFamily?descriptions[i]:'修改家长联系方式或孩子资料，保存后立即生效。';
    [...bar.children].forEach((n,j)=>n.classList.toggle('done',j<=i));
    stages.forEach((s,j)=>{s.hidden=newFamily?j!==i:j===2;s.classList.toggle('enter',!s.hidden)});
    privacy.hidden=!newFamily||i!==2;
    buttons.replaceChildren(newFamily?(i>0?button('上一步',()=>{show(i-1);topPage();head.focus({preventScroll:true})}):''):button('取消',()=>{home();topPage()}),
      newFamily&&i===2?button('跳过选填',()=>{skip();consent.focus();notice('已清空选填项，请确认资料使用说明。',true)},'link'):'',
      submit(newFamily?(i===2?'完成注册':'下一步'):'保存修改'));
  }
  const f=form(async()=>{
    if(!newFamily||step===0){
      if(!name.reportValidity()||!contact.reportValidity()||(newFamily&&!source.reportValidity()))return;
      if(contact.value.replace(/\D/g,'').length<7)throw new UserError('请填写有效的联系电话。');
    }
    if(!newFamily||step===1){
      for(const s of children.children){
        if([...s.querySelectorAll('input,select')].some(n=>!n.reportValidity()))return;
        if(!validAge(s.values().age)){s.birth.focus();throw new UserError('请检查出生日期，年龄应为0至25周岁。')}
      }
    }
    if(newFamily&&step<2){show(step+1);topPage();head.focus({preventScroll:true});return}
    if(newFamily&&!consent.reportValidity())return;
    const p={p_parent_name:name.value.trim(),p_parent_contact:contact.value.trim(),p_revision:family.revision,
      p_source:newFamily?source.value:null,p_support_topic:topic.value||null,p_support_format:format.value||null,
      p_psychology_interest:tri(contactOk.value),p_interests:[...needs.querySelectorAll('input:checked')].map(n=>n.value),
      p_children:[...children.children].map(s=>s.values())};
    await rpc('member_save_own',p);await refreshAfterWrite('家庭资料已保存');topPage();
  },compact(newFamily?mark:null,head,intro,newFamily?bar:null),...stages,privacy,buttons);
  f.noValidate=true;f.dataset.dirty='';show(0);app.replaceChildren(box('wizard',panel(f)));topPage();
}
const statusName={normal:'普通',select:'精选',pending:'待审核',approved:'已通过',rejected:'未通过',completed:'已完成',cancelled:'已取消',confirmed:'已确认',refunded:'已退款'};
const status=s=>statusName[s]||s||'';
function ledger(records){return list((records||[]).map(r=>row(r.reason,localTime(r.at),node('strong','num',(r.delta>0?'+':'')+r.delta))),'暂无积分变化')}
// meide-family-checkin-feedback-v1
// Only the authenticated family's own dashboard is read, while its member-code dialog is open.
function openMemberCodeWithFeedback(c){
  const baseline=new Set((data.children?.find(x=>x.memberId===c.memberId)?.activities||[]).map(a=>String(a.eventId||a.id||'')).filter(Boolean));
  const openedToken=token, statusLine=hint('等待工作人员确认签到…');
  statusLine.setAttribute('role','status');statusLine.setAttribute('aria-live','polite');
  sheet('会员码',codeCard(c.memberCode),statusLine,hint('仅向本场活动工作人员出示。'));
  let active=true, pending=false, next=0;
  function stop(){active=false;clearTimeout(next);document.removeEventListener('visibilitychange',wake);window.removeEventListener('storage',wake)}
  function stillOpen(){return active&&token===openedToken&&!!token&&dialog.open&&$('sheetTitle').textContent==='会员码'&&statusLine.isConnected}
  function queue(ms=2500){clearTimeout(next);if(stillOpen()&&!document.hidden)next=setTimeout(poll,ms)}
  function wake(){if(stillOpen()&&!pending&&!document.hidden)queue(0)}
  async function poll(){
    if(!stillOpen()||pending||document.hidden)return;
    pending=true;
    try {
      const fresh=await work('dashboard');
      if(!stillOpen())return;
      const own=fresh?.children?.find(x=>x.memberId===c.memberId);
      if(!own){statusLine.textContent='当前无法核对签到，请确认网络或刷新。';return}
      const incoming=(own.activities||[]).filter(a=>{const key=String(a.eventId||a.id||'');return !!key&&!baseline.has(key)});
      if(incoming.length){
        const latest=incoming[0];
        data=fresh;stop();home();
        const title=latest.title||'本场活动';
        const subtitle=[latest.date,latest.group?'分组：'+latest.group:''].filter(Boolean).join(' · ');
        const badge=node('div','family-status-note',sub('✓ 签到成功'),text(title),subtitle?hint(subtitle):null,hint('到场记录已同步到孩子的成长档案。'));
        badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');
        sheet('签到成功',badge,button('完成',dismiss));
        return;
      }
      statusLine.textContent='等待工作人员确认签到…';
    } catch(e){if(stillOpen())statusLine.textContent='连接暂时不稳定，正在等待同步…'}
    finally{pending=false;if(stillOpen())queue()}
  }
  stopMedia=stop;
  document.addEventListener('visibilitychange',wake);
  window.addEventListener('storage',wake);
  queue(2500);
}

function codeCard(code){
  if(!code)throw new UserError('暂未生成会员码，请联系管理员。');
  const qr=qrcode(0,'M');qr.addData(code);qr.make();
  const img=node('img');img.alt='现场核验二维码';img.src=qr.createDataURL(6,24);
  return box('stack qr',img,text(code),button('复制编号',async()=>{try{await navigator.clipboard.writeText(code);notice('编号已复制',true)}catch{throw new UserError('请长按编号复制。')}}));
}
function linkRecord(c){
  const code=input('text','',{required:true,maxLength:64,autocapitalize:'characters',autocomplete:'off',spellcheck:false,placeholder:'粘贴以 T- 开头的编号'});
  const claims=(data.links||[]).filter(l=>l.memberId===c.memberId);
  sheet('关联临时登记',text('现场没用会员码签到？请粘贴志愿者给你的临时编号。'),
    hint('当前孩子：'+c.name+'。工作人员核验通过后，活动记录会出现在这个孩子的档案中。'),
    form(()=>{
      const normalized=code.value.normalize('NFKC').replace(/\s+/g,'').toUpperCase();
      if(!/^T-[0-9A-F]{32}$/.test(normalized))throw new UserError('请粘贴完整的临时编号。');
      return update('link',{memberId:c.memberId,code:normalized},'已提交，核对后会补上这场活动记录');
    },field('临时编号',code),submit('提交给工作人员')),
    claims.length?compact(sub('申请进度'),list(claims.map(l=>row(l.title,l.temporaryName,status(l.status))))):null);
}
function radar(reports){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  function shape(tag,attrs){const s=document.createElementNS(svg.namespaceURI,tag);for(const k in attrs)s.setAttribute(k,attrs[k]);svg.append(s);return s}
  svg.setAttribute('viewBox','0 0 300 244');svg.setAttribute('class','radar');svg.setAttribute('aria-hidden','true');
  const scores=ratingDimensions.map(([k])=>reports.reduce((a,r)=>a+Number(r.scores?.[k]||0),50));
  const scale=Math.max(100,Math.ceil(Math.max(...scores)/50)*50);
  const xy=(i,r)=>[150+r*Math.sin(i*Math.PI/3),122-r*Math.cos(i*Math.PI/3)];
  const polygon=(values,attrs)=>shape('polygon',{points:values.map((v,i)=>xy(i,v*91/scale).join(',')).join(' '),...attrs});
  for(let i=1;i<5;i++)polygon(scores.map(()=>scale*i/4),{fill:'none',stroke:'#cdded7'});
  polygon(scores,{fill:'#dff695','fill-opacity':.84,stroke:'#669135','stroke-width':2});
  ratingDimensions.forEach(([,label],i)=>{const [x,y]=xy(i,116);shape('text',{x,y:y+4,'font-size':12,'text-anchor':'middle',fill:'#245346'}).textContent=label});
  return {svg,scores};
}
function growth(c,reports,scores){
  sheet(c.name+'的成长画像',radar(reports).svg,hint('这里记录孩子在活动中的表现变化，不用于排名。'),
    ...ratingDimensions.map(([k,label,help],i)=>row(label,help,compact(node('strong','num',scores[i]),hint('最新 +'+(reports[0]?.scores?.[k]||0))))));
}
function reportView(r){
  sheet(r.title,hint(r.date),r.summary?compact(sub('活动回顾'),text(r.summary)):null,h('活动观察'),text(r.comment),list(ratingDimensions.map(([k,l])=>row(l,'',r.scores?.[k]?'+'+r.scores[k]:'未观察'))),
    r.advice?compact(sub('成长建议'),text(r.advice)):null);
}
function parentActivities(c,d){
  const acts=d?.activities||[];
  if(!acts.length){
    sheet('活动与照片',box('stack family-status-note',sub('还没有活动记录'),hint('孩子参加活动后，可以在这里回看。')));
    return;
  }
  sheet('活动与照片',list(acts.map(a=>{
    const photos=(a.photos||[]).filter(p=>['approved','normal','select'].includes(p.status));
    const ask=a.consent?'撤回后，你将看不到这场活动的照片。确定撤回？':'允许工作人员拍摄并在家庭账号里展示这场活动中孩子的照片？你可以随时撤回。';
    return box('stack tray',box('panel-toolbar',compact(sub(a.title),hint([a.date,[a.startTime,a.endTime].filter(Boolean).join('–'),a.venue].filter(Boolean).join(' · '))),
      button(a.consent?'撤回照片授权':'允许接收本场照片',()=>{if(confirm(ask))return update('consent',{eventId:a.eventId,memberId:c.memberId,consent:!a.consent},a.consent?'已撤回照片授权':'已允许接收本场照片')},'sub')),
      photos.length?box('two',photos.map((p,i)=>button('查看照片 '+(i+1),()=>viewPhoto(p,()=>parentActivities(c,d))))):
        hint(a.consent?'照片准备好后会在这里显示。':'你可以选择是否接收本场活动的照片。'));
  })));
}
function redeem(c,d){
  const pending=(d.requests||[]).some(r=>r.status==='pending'||r.status==='completed');
  const b=button('申请预约',()=>{if(confirm('为'+c.name+'预约首次一对一咨询，使用 20 积分？'))return update('redeem',{memberId:c.memberId},'已提交预约')},'');
  b.disabled=pending||d.balance<20;
  sheet('公益积分兑换',h('首次一对一咨询'),text('20 积分 · 可用 '+d.balance+' 积分'),hint(pending?'您已提交过预约。':d.balance<20?'积分不足，参与活动后再来看看。':'自愿预约，取消后退回积分。'),b,
    list((d.requests||[]).map(r=>row(status(r.status),localTime(r.at),r.status==='pending'?button('取消预约',()=>{if(confirm('确认取消这次预约？'))return update('resolve',{requestId:r.id,status:'cancelled'})}):null)),'暂无预约'));
}
function home(){
  if(!family.children[selected])selected=0;
  const c=family.children[selected],d=data.children?.find(x=>x.memberId===c.memberId);
  const reports=(d?.reports||[]).filter(r=>r.published===true).map(r=>({...r,summary:d.activities?.find(a=>a.eventId===r.eventId)?.summary})).sort((a,b)=>b.date.localeCompare(a.date));
  const latest=reports[0], chart=latest?radar(reports):null;
  const childSwitch=family.children.length>1?select(family.children.map((child,i)=>[String(i),child.name]),String(selected),null):null;
  if(childSwitch)childSwitch.onchange=()=>{
    if(working){childSwitch.value=String(selected);return}
    const i=Number(childSwitch.value);if(!family.children[i])return;
    selected=i;home();app.querySelector('[aria-label="切换孩子"]')?.focus({preventScroll:true});
  };

  const head=box('family-header',title('我的成长空间'),
    box('family-choice inline',childSwitch?field('切换孩子',childSwitch):null,
      familyAction('家庭档案','family',()=>editor(false),'family-outline')));
  const identity=box('family-band',
    box('family-name',h(c.name),hint([c.age!=null?c.age+' 岁':null,c.grade].filter(Boolean).join(' · '))),
    box('family-primary-actions',familyAction('会员码','code',()=>openMemberCodeWithFeedback(c)),
      familyAction('关联临时登记','arrow',()=>linkRecord(c),'link')));
  const points=box('family-block family-balance',
    familyLabel('公益积分','seed'),
    d?box('family-amount',node('strong','big',d.balance),hint('累计获得 '+d.lifetime+' 分')):hint('未能读取积分'),
    d?box('family-transactions',button('明细',()=>sheet('积分明细',ledger(d.ledger)),'link'),button('兑换',()=>redeem(c,d),'link')):null);
  const portrait=box('family-block family-portrait',
    familyLabel('成长画像','star'),chart?chart.svg:hint('第一份报告发布后，就能看到孩子在活动中的表现。'),
    chart?familyAction('查看六维详情','arrow',()=>growth(c,reports,chart.scores),'link'):null);
  const history=box('family-block family-history',
    box('family-log',familyLabel('成长记录','book'),
      box('family-log-actions',familyAction('活动与照片','photo',()=>parentActivities(c,d)),
        latest?familyAction('阅读报告','read',()=>reportView(latest),'family-outline'):null,
        latest?familyAction('历次报告','clock',()=>sheet('历次报告',list(reports.map(r=>button(compact(sub(r.title),hint(r.date)),()=>reportView(r),'rowbutton')))),'link'):null)),
    latest?box('family-latest',hint(latest.date),sub(latest.title),text(latest.comment)):hint('参加活动后，可在这里查看老师发布的成长报告。'));
  app.replaceChildren(box('family-overview enter',head,identity,points,portrait,history));
}
const familyGlyphs={
  family:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20q.5-6 7-6t7 6M17 5q5 3 0 6m1 3q3.5 1 3.5 5',
  code:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h3v3h4m-7 1v3h3m4-7v.1m0 6.9v.1',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  seed:'M12 21v-7Q2 14 2 4Q12 4 12 14Q12 4 22 4Q22 14 12 14Z',
  star:'M12 2.4l3 6 6.7 1-4.9 4.7 1.2 6.7-6-3.2-6 3.2 1.2-6.7-4.9-4.7 6.7-1Z',
  book:'M5 3h14v18H5ZM9 8h6m-6 4h6m-6 4h3',
  read:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2',
  photo:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 13 5-5 4 4 4-5 5 5M16 8h.1'
};
function familyIcon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const shape=document.createElementNS(svg.namespaceURI,'path');
  shape.setAttribute('d',familyGlyphs[name]);svg.append(shape);
  svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('class','family-icon family-icon-'+name);
  return svg;
}
function familyAction(label,icon,run,cls=''){
  const b=button(label,run,cls);
  if(icon==='arrow')b.append(familyIcon(icon));else b.prepend(familyIcon(icon));
  return b;
}
function familyLabel(label,icon){const el=h(label);el.prepend(familyIcon(icon));return el}
