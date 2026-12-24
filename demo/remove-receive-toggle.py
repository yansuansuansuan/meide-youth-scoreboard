from pathlib import Path
import re
for p in [Path('demo/member/start.html'), Path('demo/member-admin/start.html'), Path('demo/volunteer/start.html')]:
    s=p.read_text(encoding='utf-8')
    start=s.index('function parentActivities(c,d){')
    end=s.index('function redeem(c,d){',start)
    orig=s[start:end]
    assert "允许接收本场照片" in orig and "viewPhoto(p" in orig
    patched="""function parentActivities(c,d){
  const acts=d?.activities||[];
  if(!acts.length){
    sheet('活动与照片',box('stack family-status-note',sub('还没有活动记录'),hint('孩子参加活动后，可以在这里回看。')));
    return;
  }
  sheet('活动与照片',button('拍摄隐私管理',()=>photoPrivacy(c,acts),'link'),list(acts.map(a=>{
    const photos=(a.photos||[]).filter(p=>['approved','normal','select'].includes(p.status));
    return box('stack tray',box('panel-toolbar',compact(sub(a.title),hint([a.date,[a.startTime,a.endTime].filter(Boolean).join('–'),a.venue].filter(Boolean).join(' · ')))),
      photos.length?box('two',photos.map((p,i)=>button(p.label||('查看照片 '+(i+1)),()=>viewPhoto(p,()=>parentActivities(c,d))))):
        hint('暂无已审核的活动照片。'));
  })));
}
// Independent optional capture permission screen; no viewing permission toggle.
function photoPrivacy(c,acts){
  sheet('拍摄隐私管理',hint('仅管理工作人员在活动现场拍摄孩子照片的授权。无需点击接收即可查看已审核的活动照片；撤回拍摄授权后停止展示对应照片。'),
    list(acts.map(a=>row(a.title,a.consent?'已授权拍摄':'未授权拍摄',
      button(a.consent?'撤回拍摄授权':'同意现场拍摄',()=>{
        const msg=a.consent?'确定撤回本场活动的拍摄授权？':'确认允许工作人员在本场活动中拍摄孩子照片？';
        if(confirm(msg))return update('consent',{eventId:a.eventId,memberId:c.memberId,consent:!a.consent},a.consent?'已撤回拍摄授权':'已确认拍摄授权')
      },'sub')))));
}
"""
    s=s[:start]+patched+s[end:]
    assert "允许接收本场照片" not in s
    assert "viewPhoto(p" in s and "function viewPhoto" in s
    # Growth report: same shared event details + child-specific observation and actual per-event gains.
    s=s.replace("function radar(reports){","function radar(reports,base=50){")
    s=s.replace("reports.reduce((a,r)=>a+Number(r.scores?.[k]||0),50)","reports.reduce((a,r)=>a+Number(r.scores?.[k]||0),base)")
    s=s.replace("const scale=Math.max(100,Math.ceil(Math.max(...scores)/50)*50);","const scale=base?Math.max(100,Math.ceil(Math.max(...scores)/50)*50):5;")
    s=s.replace("radar(reports).svg,hint('这里记录孩子在活动中的表现变化，不用于排名。'),","radar(reports).svg,")
    start=s.index('function reportView(r){');end=s.index('function parentActivities(c,d){',start)
    s=s[:start]+"""const demoEventDetails={
  '社区小小志愿者':{objective:'培养责任意识、合作能力与服务意识。',content:'小组认领服务任务，整理公益物资，向伙伴介绍分工，并完成活动分享。'},
  '冬日暖心公益实践':{objective:'练习同理心与表达，学习在合作中主动关照他人。',content:'围绕冬日暖心主题完成小组任务，交流互助体验，邀请伙伴共同参与。'},
  '社会实践体验课':{objective:'通过真实情境练习主动参与、沟通与独立完成任务。',content:'签到分组、体验社会实践任务，互相协助完成分工后分享收获。'},
  '公益市集':{objective:'练习社会沟通、责任分工及公益服务。',content:'分组参与公益摊位实践，与伙伴协作完成准备、服务与整理。'}
};
function reportView(r){
  const details=demoEventDetails[r.title]||{};
  const objective=r.objective||details.objective||'活动目的暂未填写。';
  const content=r.content||details.content||r.summary||'活动内容暂未填写。';
  sheet(r.title,hint(r.date),compact(sub('活动目的'),text(objective)),compact(sub('活动内容'),text(content)),
    h('本次六项成长表现'),radar([r],0).svg,
    list(ratingDimensions.map(([k,l])=>row(l,'',r.scores?.[k]!=null?'+'+r.scores[k]:'未观察'))),
    h('孩子的成长故事'),text(r.comment||'本次个人观察暂未填写。'),
    r.advice?compact(sub('成长建议'),text(r.advice)):null);
}
"""+s[end:]
    assert "本次六项成长表现" in s and "不用于排名" not in s
    # Staff role status reflects capture permission, separate from family receiving/viewing.
    s=s.replace("hint('未授权照片')","hint('未获现场拍摄授权')")
    s=s.replace("if(p.status==='pending')pending.push(item('照片 '","if(p.status==='pending'&&c.consent&&!c.captureRevoked)pending.push(item('照片 '")
    i=s.index('function photos(e,c){');j=s.index('function childPick(e,optional=false){',i)
    photo=s[i:j].replace("!e.closed?form(async()=>{","!e.closed&&c.consent&&!c.captureRevoked?form(async()=>{").replace("submit('上传审核')):null","submit('上传审核')):hint('未获有效现场拍摄授权，或活动已结束。不能上传照片。')")
    s=s[:i]+photo+s[j:]
    # Demo registration accepts arbitrary fictional aliases, never real SMS.
    s=s.replace("pattern:'1[3-9][0-9]{9}'","pattern:'[0-9]{11}'")
    s=s.replace("/^1[3-9][0-9]{9}$/","/^[0-9]{11}$/")
    s=s.replace("请输入11位中国大陆手机号。","请输入任意11位演示数字。")
    s=s.replace("11 位中国大陆手机号","任意11位演示数字")
    s=s.replace("验证码已发送，请查收短信。","001122 为演示验证码，不发送真实短信，不进入正式数据库。")
    s=s.replace('demo-api-single.js','demo-api-single-v3.js')

    # Existing illustrated child avatars from the original project; demo only.
    assert s.count("box('family-name',h(c.name),hint(")==1
    s=s.replace("box('family-name',h(c.name),hint(","box('family-name',demoProfileAvatar(c.memberId==='demo-child-a'?'avatar_girl1.png':'default-avatar.svg','插画头像'),h(c.name),hint(")
    s=s.replace("function editor(newFamily){","""function demoProfileAvatar(file,label){
  const img=node('img','demo-profile-avatar');img.src='/demo/'+file;img.alt=label;img.width=68;img.height=68;return img;
}
function editor(newFamily){""")
    s=s.replace("const guardian=box('stack',box('two',field('家长真实姓名'","const guardian=box('stack',family.id==='seed-family'?box('demo-parent-avatar',demoProfileAvatar('default-avatar.svg','演示家长插画头像'),hint('演示家长')):null,box('two',field('家长真实姓名'")
    s=s.replace("hint('暂无已审核的活动照片。')","box('demo-empty-album',demoProfileAvatar('no_photo.png','暂无活动照片'),hint('暂无已审核的活动照片。'))")
    s=s.replace("</head>","""<style>
.demo-profile-avatar{display:block;flex:0 0 auto;width:68px;height:68px;border-radius:50%;object-fit:contain;background:#fff8e5;border:2px solid #fff}
.demo-parent-avatar,.demo-empty-album{display:flex;gap:12px;align-items:center}
.demo-empty-album .demo-profile-avatar{width:64px;height:74px;border-radius:10px;background:#f1f6e9}
@media(max-width:600px){.family .family-name{column-gap:10px;flex-wrap:wrap}.demo-profile-avatar{width:54px;height:54px}.family .family-name p{padding-left:10px}}
</style></head>""")
    assert "demoProfileAvatar(c.memberId" in s
    p.write_text(s,encoding='utf-8')
    print('Patched',p)
