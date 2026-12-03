"""Import GP01 Aqua from its native GBO2 V5 equipped actions."""
import importlib.util,copy,re,json
from pathlib import Path
spec=importlib.util.spec_from_file_location('gbo',Path(__file__).with_name('import-gbo2-hfa7.py'))
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
def main():
 ident='RX_78GP01_Aqua';source=g.ROOT/'Units/BattleUnits/RX-78GP01_Aqua/RX-78GP01_Aqua.ini'
 data=g.load(source);g.current_data=data
 values={k:float(v) for k,v in re.findall(r'(\w+)=(-?[\d.]+)',g.parse(source)['hiddenAction_InitializeStats']['setUnitMemory'])}
 data=copy.deepcopy(data);data['graphics']['icon_build']=data['graphics']['icon_zoomed_out']
 p=g.bulk.visual({'id':ident,'source':source.relative_to(g.ROOT).as_posix()},data)
 p.update(name='高达试作1号机[水中型]',localization=g.localized(('高达试作1号机[水中型]','Gundam GP01 [Aqua]','ガンダム試作1号機［アクア］')),tags=['EFSF','UC_0079_T2'],unitTags=['MS','Amphibious'],weapons={},weaponKits=[],skills=[],mechanics=[])
 p['stats'].update(hp=values['baseHpMax'],en=values['baseEnMax'],cost=values['unitLevel']*250,move=round(5*values['baseBoostMoveSpeed']/1.4)+1,mobility=100,accuracy=100,actionPoints=10,speed=100,partStructuralStrength=100,vision=round(values['baseFogOfWarSightRange']/5),movementType='amphibious',adaptability={k:min(100,values[v+'Adaptability']) for k,v in [('ground','ground'),('water','water'),('air','sky'),('space','space')]})
 p['sourceStats'].update(nativeLevel=values['unitLevel'],hp=values['baseHpMax'],en=values['baseEnMax'],boostSpeed=values['baseBoostMoveSpeed'],technologyEra='UC_0079_T2',technologyWeight=2,costPolicy='GBO2 tier x 250',adaptability=copy.deepcopy(p['stats']['adaptability']))
 p['shield'].update(hp=values['baseShieldMax'],blockChance=.5,coverage=1,requiredParts=['leftArm'])
 labels={
 'EF_AquaMissileLauncher':('水中用导弹发射器','Aqua Missile Launcher','水中用ミサイル・ランチャー','missile',2,5,'leftArm'),
 'EF_BeamSaber_E':('光束军刀','Beam Saber','ビーム・サーベル','melee',1,1,'rightArm'),
 'EF_RX_78GP01_BR':('试作1号机光束步枪','GP01 Beam Rifle','試作1号機用ビーム・ライフル','beam_rifle',2,4,'rightArm'),
 'EF_RAG_79_ShoulderMS':('肩部导弹','Shoulder Missiles','肩部ミサイル','missile',2,4,'backpack')}
 effects=g.bulk.read(g.ASSETS/'effects/effects.json')
 for i in range(6):
  action='action_Weapon'+str(i);parent=data.get(action,{}).get('@copyFromSection','')
  if parent in ('template_NoWeapon','') :continue
  source_weapon=next(f for f in reversed(g.bulk.graph(source)) if '/Weapon/' in f.as_posix() and parent in g.load(f))
  key,w=g.bulk.weapon(p,source_weapon,effects)[0];w['source']['entry']=action;g.native_weapon(p,w,data)
  base=re.sub(r'_Lv\d+$','',source_weapon.stem);label=labels[base]
  w.update(name=label[0],localization=g.localized(label[:3]),actionCost=1,category=label[3],min=label[4],max=label[5],requiredParts=[label[6]],sourceName='GBO2_'+base,level=2 if '_Lv2' in source_weapon.stem else 1)
  p['weapons'][base]=w
 p['weaponKits']=[{'id':'default','name':'标准武装','weapons':list(p['weapons']),'primary':next(iter(p['weapons'])),'cost':0}]
 for layer in p['layers']:
  condition=layer.pop('_nativeVisibility','') or '';index=re.search(r'nowWeaponIndex\s*==\s*(\d+)',condition)
  if index:layer.setdefault('visibleWhen',{})['weaponDisplayIndex']=int(index[1])
 from native_presentation import correct
 saved=copy.deepcopy(p['stats']);saved_source=copy.deepcopy(p['sourceStats'])
 legacy=copy.deepcopy(data);legacy['hiddenAction_GBO2Compatibility']={'setUnitMemory':'enMax=1000, boostMoveSpeed='+str(values['baseBoostMoveSpeed'])+', baseReactionLevel=100, baseAccuracyLevel=100'}
 correct(p,legacy);p['stats']=saved;p['sourceStats']=saved_source
 p['transport']={'slotCost':1,'loadTags':['CanLoadInto','CanUseSFS']};p['presentation']['shield']=True
 p['stats']['stealth']={'waterOnly':True}
 for f in g.bulk.graph(source):
  if '/Skills/' in f.as_posix():p['mechanics'].append({'id':f.stem,'source':f.relative_to(g.ROOT).as_posix(),'status':'adapted' if f.stem=='Stealth_Aqua' else 'review','name':f.stem})
 p=g.aliases(p);g.bulk.write(g.ASSETS/'units'/ident/'unit.json',p)
 catalog=g.bulk.read(g.ASSETS/'unit-catalog.json');ref='units/'+ident+'/unit.json'
 if ref not in catalog['units']:catalog['units'].append(ref)
 g.bulk.write(g.ASSETS/'unit-catalog.json',catalog);g.bulk.write(g.ASSETS/'effects/effects.json',effects)
 print('Imported',ident)
if __name__=='__main__':main()
