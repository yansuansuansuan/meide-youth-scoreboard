from pathlib import Path
import sys
helper=Path(sys.argv[1]).read_text()
generic="box('family-name',h(c.name),hint("
demo="box('family-name',demoProfileAvatar(c.memberId==='demo-child-a'?'avatar_girl1.png':'default-avatar.svg','插画头像'),h(c.name),hint("
new="box('family-name',yayaDefaultAvatar(),h(c.name),hint("
old_guardian="demoProfileAvatar('default-avatar.svg','演示家长插画头像')"
new_guardian="yayaDefaultAvatar()"
marker='meide-yaya-default-avatar-v1'
def patch(s,role):
    if (role!='live' and s.count(old_guardian)==1): guardian=True
    else: guardian=False
    if marker in s:
        assert s.count(marker)==1 and s.count(new)==1
        return s
    old=demo if demo in s else generic
    assert s.count(old)==1 and s.count('function home(){')==1, f'{role}: changed markup, stop'
    assert old==generic if role=='live' else True
    assert s.count(marker)==0
    changed=s.replace(old,new,1).replace('function home(){',helper+'\nfunction home(){',1)
    if guardian: changed=changed.replace(old_guardian,new_guardian,1)
    # Confirm no unrelated bytes were changed.
    reverse=changed.replace(helper+'\n','',1).replace(new,old,1)
    if guardian: reverse=reverse.replace("box('demo-parent-avatar',"+new_guardian,"box('demo-parent-avatar',"+old_guardian,1)
    assert reverse==s
    return changed
for role,src,dst in [tuple(sys.argv[n:n+3]) for n in range(2,len(sys.argv),3)]:
    s=Path(src).read_text()
    if role in ('live','demo'):
        assert 'meide-family-checkin-feedback-v1' in s and 'openMemberCodeWithFeedback(c)' in s
    changed=patch(s,role)
    assert marker in changed and new in changed
    Path(dst).write_text(changed)
    print('PASS scoped patch',role)
