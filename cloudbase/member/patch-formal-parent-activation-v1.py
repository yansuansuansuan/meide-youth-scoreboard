from pathlib import Path
import sys
source=Path(sys.argv[1]); destination=Path(sys.argv[2])
s=source.read_text()
def once(old,new):
 global s
 assert s.count(old)==1, (old[:90],s.count(old))
 s=s.replace(old,new,1)
assert 'MEIDE_FORMAL_PARENT_ACTIVATION_V1' not in s
import re
assert re.search(r'const\s+PORTAL_BASE\s*=\s*["\']/v2["\']',s) and all(x in s for x in ('member_context','member_save_own','verifyAndContinue','regToken')), 'formal portal and auth anchor not recognized'
once('  let regToken = "", regChallenge = null, regNextSendAt = 0;', '  let regToken = "", regChallenge = null, regNextSendAt = 0, regRevision = 0, regFromLogin = false;')
once('      if (!rolesOf(ctx).length) throw new Error("此账号尚未开通对应入口权限，请联系管理员核实。");', '''      if (!rolesOf(ctx).length) {
        $("mPass").value="";
        showRegisterForm(); regToken=token; regFromLogin=true;
        await showParentActivation(); return;
      }''')
once('      send.textContent = "获取验证码";', '      send.textContent = "获取验证码"; send.disabled=!SMS_ON;')
once('      next.onclick = verifyAndContinue;', '      next.disabled=!SMS_ON; next.onclick = verifyAndContinue;')
once('      regToken = token;\n      regStep = 1; setRegMsg(""); renderRegStage();', '''      regToken=token; regChallenge=null; fields.otp.input.value=""; fields.pass.input.value="";
      const ctx=await rpc("member_context",{},regToken);
      if(ctx.parent===true){onAuthed(regToken,ctx,number);return;}
      if(ctx.staff===true||ctx.volunteer===true){regToken="";throw new Error("该手机号已关联工作人员或志愿者账号，请使用原账号进入对应入口；不能直接开通家庭权限。");}
      await showParentActivation();''')
once('  async function submitChildProfile() {', '''  // MEIDE_FORMAL_PARENT_ACTIVATION_V1: consume actual provider access token and existing staff activation RPC.
  // No child or parent profile is persisted before member_context confirms parent access.
  async function showParentActivation() {
    const box=$("mRegBox");if(!box||!regToken)return;
    let activation=null;
    try{activation=await rpc("member_request_activation",{},regToken)}catch(e){/* Existing manually created pending users may have to use normal staff activation instead. */}
    const code=activation?.code;
    const title=el("h3","","等待工作人员开通");
    const tip=el("p","hint","手机号身份验证及家庭权限是两个步骤。请联系工作人员核对监护人身份。");
    const detail=code?el("div","sms-notice",el("strong","","家庭开通码"),el("p","",code),el("p","hint","工作人员在账号权限中凭此码核验开通，开通码不是短信验证码。")):el("div","sms-notice","请工作人员核对已有账号并按正常权限开通。");
    const check=el("button","btn-primary","我已开通，继续填写",{type:"button"});
    check.onclick=async()=>{if(busy)return;busy=true;check.disabled=true;setRegMsg("");
      try{
        const ctx=await rpc("member_context",{},regToken);
        if(ctx.staff===true||ctx.volunteer===true){regToken="";throw new Error("该账号属于工作人员或志愿者，请切换对应入口。");}
        if(ctx.parent!==true){setRegMsg("尚未开通，请先由工作人员核验。");return;}
        if(regFromLogin){onAuthed(regToken,ctx,"");return;}
        const own=await rpc("member_get_own",{},regToken);
        if(own.registrationComplete&&own.children?.length){onAuthed(regToken,ctx,fields.phone.input.value);return;}
        regRevision=Number.isInteger(own.revision)?own.revision:0;
        regStep=1;setRegMsg("");renderRegStage();
      }catch(e){setRegMsg(e.message||"暂时无法核对开通状态，请稍后再试。");}
      finally{busy=false;check.disabled=false;}
    };
    const refresh=el("button","btn-outline","重新核对开通码",{type:"button"});refresh.onclick=async()=>{if(busy)return;busy=true;try{await showParentActivation()}finally{busy=false}};
    box.replaceChildren(el("div","reg-stage",title,tip,detail),el("div","reg-nav",refresh,check));resetAuthScroll();
  }
  async function submitChildProfile() {''')
once('    if (!SMS_ON || !regToken) return setRegMsg(SMS_CLOSED_TIP);', '    if (!SMS_ON || !regToken) return setRegMsg(SMS_CLOSED_TIP);\n    const currentContext=await rpc("member_context",{},regToken).catch(()=>null);if(currentContext?.parent!==true){await showParentActivation();return;}')
once('        p_revision: 0\n      }, regToken);', '        p_revision: regRevision\n      }, regToken);')
once('    regStep = 0; regToken = ""; regChallenge = null; regNextSendAt = 0;', '    regStep = 0; regToken = ""; regChallenge = null; regNextSendAt = 0; regRevision=0; regFromLogin=false;')
destination.write_text(s)
print("Patched only formal family wizard with existing activation gating; no SMS/DB operations.")
