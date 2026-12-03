"""Scoped Duel full-armor Alex import, including its native mixed SP sequence."""
import importlib.util,copy,json
from pathlib import Path
spec=importlib.util.spec_from_file_location('duel',Path(__file__).with_name('import-thunderbolt.py'))
d=importlib.util.module_from_spec(spec);spec.loader.exec_module(d)
d.NAMES={'FA_78NT_1':('全装甲高达艾历克斯','Full Armor Gundam Alex','フルアーマー・ガンダムアレックス')}
d.FILES={'FA_78NT_1':'FA-78NT-1/FA-78NT-1.ini'}
d.POLICY=copy.deepcopy(d.POLICY)
d.POLICY['units']['FA_78NT_1']={'stats':'FA_78_1','handling':'RX_78NT_1','unshielded':True}
d.POLICY['weapons'].update({'EF_FA_78_1_BR':['FA_78_1','EF_FA_78_1_BR'],'EF_RX_78_NT_1_ArmMG':['RX_78NT_1','Common_ArmMG_L']})
def customize(p,data):
 source=d.ROOT/'Units/BattleUnits'/d.FILES[p['id']]
 native=d.adapted_load(source)
 base=d.loads((d.ASSETS/'units/FA_78_1/unit.json').read_text(encoding='utf-8'))
 w=copy.deepcopy(base['weapons']['Common_Cannon'])
 barrels=['Common_ShellCannon_A','EF_FA_78_1_BR','EF_FA_78_1_BodyMS_L','EF_FA_78_1_BodyMS_R']
 barrels=[key[7:] for key in native if key.startswith('turret_') and ('Common_ShellCannon_A'==key[7:] or key[7:].startswith(('EF_FA_78_1_BR','EF_FA_78_1_BodyMS'))) and d.section(native,key).get('projectile') not in (None,'IGNORE')]
 w.update(name='全武装齐射',localization=d.localized(('全武装齐射','Full Armament Salvo','全武装一斉射撃')),sourceName='Duel_FA_78NT_1_FullSalvo',slot='skill',category='cannon',min=2,max=5,en=100,requiredParts=[],muzzle={'mounts':[]},source={'file':source.relative_to(d.ROOT).as_posix(),'entry':'action_Weapon3','barrels':[{'id':b} for b in barrels]})
 for barrel in barrels:
  turret=d.section(native,'turret_'+barrel)
  layer=next((l for l in p['layers'] if l['name']==barrel),None)
  if layer:w['muzzle']['mounts'].append(d.bulk.base.mount(p,turret,layer['name']))
  else:
   bone='RightArm' if barrel.startswith('EF_FA_78_1_BR') else 'Body';joint=p['skeleton'][bone]
   w['muzzle']['mounts'].append({'bone':bone,'offset':{'x':float(turret.get('barrelX',0))-joint['x'],'y':float(turret.get('barrelY',0))-joint['y']}})
 d.native_combat.native_weapon(p,w,native)
 for step in w['attack']['steps']:
  if step.get('shots'):
   barrel=barrels[step.get('muzzleIndex',0)]
   step['requiredParts']=['rightArm'] if 'BR' in barrel else ['backpack'] if 'Cannon' in barrel else []
 w['thunderboltReference']=['FA_78_1','Common_Cannon']
 w['thunderboltReferences']=[['FA_78_1','Common_Cannon',3],['FA_78_1','EF_FA_78_1_BR',1.5],['FA_78_1','EF_FA_78_1_MS',1]]
 w['en']=100;w['cooldownTurns']=3;w['attackRounds']=1
 w['projectile']['muzzleVariants']=[{key:base['weapons']['EF_FA_78_1_BR' if 'BR' in b else 'EF_FA_78_1_MS' if 'BodyMS' in b else 'Common_Cannon']['projectile'][key] for key in ('texture','scale') } for b in barrels]
 w['muzzleEffects']=['Beam_Fire_1_Pink' if 'BR' in b else base['weapons']['Common_Cannon'].get('muzzleEffects',[None])[0] for b in barrels]
 # Keep native provenance and each shot's mixed beam/shell damage; skill occupies the action.
 p['weapons']['FullArmamentSalvo']=w;p['weaponKits'][0]['weapons'].append('FullArmamentSalvo')
 p['mechanics'].append({'id':'FullArmamentSalvo','name':'全武装齐射：原生加农炮、光束步枪及导弹连射，冷却3回合','status':'adapted','source':p['source']})
 p['sourceStats']['spAdaptation']={'nativeAction':'action_Weapon3','enCost':100,'cooldownTurns':3}
 for key,w in p['weapons'].items():
  if key!='FullArmamentSalvo':
   w['sourceName']='Duel_FA_78NT_1_'+key
   w.pop('availability',None)
   w.pop('pairedFire',None)
 p['tags']=['EFSF','UC_0079_T2'];p['sourceStats'].update(technologyEra='UC_0079_T2',technologyWeight=2)
def main():d.main(report_name='fa-78nt1-duel.json',customize=customize)
if __name__=='__main__':main()
