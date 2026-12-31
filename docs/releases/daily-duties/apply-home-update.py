from pathlib import Path as P
def change(s,a,b):
 assert s.count(a)==1,a
 return s.replace(a,b)
home=P('src/redesign/OperationsHome.tsx')
s=home.read_text()
lines=s.splitlines(True)
def tile(k):return next(l for l in lines if "kind: '"+k+"'," in l and 'title:' in l)
lab,desk,daily=map(tile,['lab','desk','daily'])
s=s.replace(lab,'').replace(desk,lab).replace(daily,daily+desk.replace('Your personal workspace','Daily duties & applications'))
s=change(s,'<ActionArtwork kind={tile.kind}/>','<span className="ft-symbol" aria-hidden="true"><Icon size={27} strokeWidth={1.8}/></span>')
s=change(s,'  return <button className={`oh-primary-action','  const Icon=tileIcons[tile.kind];\n  return <button className={`oh-primary-action')
home.write_text("""import * as TileLucide from 'lucide-react';
import './workspace-tiles.css';
const tileIcons={daily:TileLucide.Radio,desk:TileLucide.ClipboardList,shift:TileLucide.Newspaper,calendar:TileLucide.CalendarDays,roster:TileLucide.Users,case:TileLucide.MessageSquarePlus,systems:TileLucide.Monitor,vault:TileLucide.KeyRound,help:TileLucide.Headphones,lab:TileLucide.FlaskConical};
"""+s)
shell=P('src/redesign/RedesignShell.tsx')
s=shell.read_text()
s=change(s,'function PersonalDeskPage({initialSection, navigate})','function PersonalDeskPage({initialSection, navigate, selectedCentre})')
s=change(s,'<PersonalDeskPage initialSection=', '<PersonalDeskPage selectedCentre={branch} initialSection=')
s=change(s,'branch:profile?.branch_assigned||"",position:profile?.position','branch:((!profile?.branch_assigned||profile.branch_assigned==="global") && ["calicut","cochin"].includes(selectedCentre) ? selectedCentre : profile?.branch_assigned)||"",position:profile?.position')
shell.write_text(s)
