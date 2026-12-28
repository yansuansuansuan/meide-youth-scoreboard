import re,sys,pathlib,subprocess
src,dst,kind=sys.argv[1:4];s=pathlib.Path(src).read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
assert 'MEIDE_REPORT_RANKS_V1' not in s
if kind=='api':
 a=s.index("  else if(a==='report'){");b=s.index('\n',a)
 line=s[a:b];assert "c.report={" in line
 line=line.replace("c.report={","const ranks={};for(const k of ['teamRank','personalRank']){if(Object.hasOwn(q,k)){if(!ctx.staff)fail('仅工作人员可记录活动名次');if(q[k]!==null&&(!Number.isInteger(q[k])||q[k]<1||q[k]>1000))fail('名次须为1至1000的整数');if(q[k]!==null)ranks[k]=q[k]}else if(c.report?.[k]!=null)ranks[k]=c.report[k]}c.report={...ranks,")
 s=s[:a]+"  // MEIDE_REPORT_RANKS_V1\n"+line+s[b:]
 one("scores:c.report.scores,group:c.group,points:", "scores:c.report.scores,group:c.group,teamRank:c.report.teamRank??null,personalRank:c.report.personalRank??null,points:")
else:
 one("function reportEditor(e,c){","// MEIDE_REPORT_RANKS_V1\nfunction reportEditor(e,c){")
 one("const comment=input('textarea',r?.comment,{required:true,maxLength:500}),advice=input('textarea',r?.advice,{maxLength:500});","const comment=input('textarea',r?.comment,{required:true,maxLength:500}),advice=input('textarea',r?.advice,{maxLength:500});\n const teamRank=input('number',r?.teamRank??'',{min:1,max:1000,step:1,inputMode:'numeric'}),personalRank=input('number',r?.personalRank??'',{min:1,max:1000,step:1,inputMode:'numeric'});")
 # Save buttons outside default form validation also explicitly validate.
 one("if(!comment.reportValidity())return;","if(!comment.reportValidity()||(admin&&(!teamRank.reportValidity()||!personalRank.reportValidity())))return;")
 # work payload accepted by existing schema, only staff includes optional ranks.
 one("advice:admin?advice.value.trim():'',","advice:admin?advice.value.trim():'',...(admin?{teamRank:teamRank.value?+teamRank.value:null,personalRank:personalRank.value?+personalRank.value:null}:{}),")
 needle="admin?field('成长建议',advice):null," if "admin?field('成长建议',advice):null," in s else "admin?field('家庭成长建议（选填）',advice):null,"
 one(needle,"admin?box('two',field('团队名次（选填）',teamRank),field('个人名次（选填）',personalRank)):null,"+needle)
 if "hint([e.date,x.group].filter(Boolean).join(" in s: one("hint([e.date,x.group].filter(Boolean).join(' · ')),","hint([e.date,x.group,x.teamRank?'团队第'+x.teamRank+'名':'',x.personalRank?'个人第'+x.personalRank+'名':''].filter(Boolean).join(' · ')),")
 m=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_REPORT_RANKS_V1' in x];assert len(m)==1
 pathlib.Path('/tmp/ranks-ui-check.js').write_text(m[0]);subprocess.run(['node','--check','/tmp/ranks-ui-check.js'],check=True)
pathlib.Path(dst).write_text(s)
