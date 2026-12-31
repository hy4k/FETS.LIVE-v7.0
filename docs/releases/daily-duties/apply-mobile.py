from pathlib import Path as P
def inject(f,imp,a,b):
 p=P('src/'+f+'.tsx')
 s=p.read_text()
 assert s.count(a)==1,a
 k=s.index('import ')
 p.write_text(s[:k]+imp+'\n'+s[k:].replace(a,b))
inject('redesign/CaseInbox',"import {PushControls} from './MobileControls';",'<section>','<PushControls/><section>')
inject('desk-workspace/PersonalDesk',"import {AttendanceScan} from '../redesign/MobileControls';","<div hidden={section!=='overview'}", """{section!=='applications' && <AttendanceScan key={identity.userId}/>}
    <div hidden={section!=='overview'}""")
