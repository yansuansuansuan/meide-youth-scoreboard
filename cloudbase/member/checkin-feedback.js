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
