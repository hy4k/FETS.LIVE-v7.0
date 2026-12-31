from pathlib import Path
import re
path=Path('src/redesign/RedesignShell.tsx')
s=path.read_text()
pattern=r"""<div\s+className=["']nav-controls["']\s*>"""
assert len(re.findall(pattern,s))==1,'Check nav control location'
s=re.sub(pattern,lambda m:m[0]+"""
      <CaseInbox visit={centre=>{if(['calicut','cochin'].includes(centre))setBranch(centre);onNavigate({id:'case'})}} />
""",s)
first=re.search(r"(?m)^import\s",s)
assert first
path.write_text(s[:first.start()]+"import {CaseInbox} from './CaseInbox';\n"+s[first.start():])
