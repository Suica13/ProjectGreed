"""Import missing playable 0079 hulls only; native flight/UI helpers stay excluded."""
import importlib.util,json,sys
from pathlib import Path
from mod_source import ROOT,ASSETS,load,parse
from weapon_store import loads,dumps
from weapon_policy import configure
from unit_eras import apply as apply_era
IDS=['AGX_04','FF_X_II_GP00','MS_06F2_EFSF','RGM_79Powered','RX_78GP00','RX_78GP04G','Type61A5_TroopCarrier']
NAMES={'AGX_04': ('Gerbera Tetra', 'ガーベラ・テトラ'), 'FF_X_II_GP00': ('Core Fighter II [GP00]', 'コア・ファイターII［GP00］'), 'MS_06F2_EFSF': ('Zaku II F2 [EFSF]', 'ザクII F2型［連邦軍仕様］'), 'RGM_79Powered': ('Powered GM', 'パワード・ジム'), 'RX_78GP00': ('Gundam GP00 Blossom', 'ガンダム試作0号機ブロッサム'), 'RX_78GP04G': ('Gundam GP04 Gerbera', 'ガンダム試作4号機ガーベラ'), 'Type61A5_TroopCarrier': ('Type 61 A5 [Troop Carrier]', '61式戦車A5型［兵員輸送型］')}
def main():
 sys.stdout.reconfigure(encoding='utf-8')
 spec=importlib.util.spec_from_file_location('missing_bulk',Path(__file__).with_name('import-0079-page-one.py'))
 bulk=importlib.util.module_from_spec(spec);spec.loader.exec_module(bulk)
 catalog=loads((ASSETS/'unit-catalog.json').read_text(encoding='utf-8'))
 effects=loads((ASSETS/'effects/effects.json').read_text(encoding='utf-8'));report=[]
 paths={parse(f).get('core',{}).get('name'):f for f in (ROOT/'Units/BattleUnits').rglob('*.ini') if 'Weapon' not in f.parts}
 for ident in IDS:
  target=ASSETS/'units'/ident/'unit.json'
  if target.exists():
   ref='units/'+ident+'/unit.json'
   if ref not in catalog['units']:catalog['units'].append(ref)
   print('Existing',ident,flush=True);continue
  source=paths[ident];data=load(source);core=data['core'];tags=[t.strip() for t in core['tags'].split(',')]
  row={'id':ident,'source':source.relative_to(ROOT).as_posix(),'name':core.get('displayText_zh',core.get('displayText',ident)),'faction':next(t for t in tags if t in ['EFSF','ZEON']),'tags':','.join(tags)}
  p=bulk.build(row,effects);configure(p,data);apply_era(p)
  if ident!='Type61A5_TroopCarrier':
   p['tags']=[t for t in p['tags'] if not t.startswith('UC_')]+['UC_0079_T2']
   p['sourceStats'].update(technologyEra='UC_0079_T2',technologyWeight=2)
  for lang,name in zip(('en','ja'),NAMES[ident]):p.setdefault('localization',{}).setdefault(lang,{})['name']=name
  target.write_text(dumps(p,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
  ref='units/'+ident+'/unit.json'
  if ref not in catalog['units']:catalog['units'].append(ref)
  report.append(row);print('Imported',ident,flush=True)
 (ASSETS/'effects/effects.json').write_text(dumps(effects,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 (ASSETS/'unit-catalog.json').write_text(dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 dest=ASSETS.parent/'docs/imports/reports/0079-missing-hulls.json'
 previous=json.loads(dest.read_text(encoding='utf-8')) if dest.exists() else []
 dest.write_text(json.dumps(list({r['id']:r for r in previous+report}.values()),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__':main()
