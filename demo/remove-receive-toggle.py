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
      photos.length?box('two',photos.map((p,i)=>button('查看照片 '+(i+1),()=>viewPhoto(p,()=>parentActivities(c,d))))):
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
    p.write_text(s,encoding='utf-8')
    print('Patched',p)
