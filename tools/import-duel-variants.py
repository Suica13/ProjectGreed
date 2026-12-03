"""User-selected Duel variants. Original MOD is read-only; references are explicit."""
import copy,json,re,importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location('duel',Path(__file__).with_name('import-thunderbolt.py'))
d=importlib.util.module_from_spec(spec);spec.loader.exec_module(d)
ROWS=[
 ('RX-78HMT','RX_78_2','FA_78_1','高达高机动型','Gundam High Mobility Type','ガンダム高機動型'),
 ('RX-78XX_CortesCustom','RX_78XX','RX_78XX','妖精高达［科尔特斯专用］','Gundam Pixy [Cortes Custom]','ガンダム・ピクシー［コルテス機］'),
 ('RX-78XX_SW','RX_78XX','RX_78XX','妖精高达［SW］','Gundam Pixy [SW]','ガンダム・ピクシー［SW］'),
 ('RGM-79[G]SW','RGM_79_G','RGM_79_G','陆战型吉姆［SW］','GM Ground Type [SW]','陸戦型ジム［SW］'),
 ('RX-79[G]SW','RX_79_G','RX_79_G','奴隶幽灵','Slave Wraith','スレイヴ・レイス'),
 ('RX-77-3D_SW','RX_77_3D','RX_77_3D','钢加农重装型D［SW］','Guncannon Heavy Type D [SW]','ガンキャノン重装型D［SW］'),
 ('MS-07B_VD','MS_07B','MS_07B','老虎［VD］','Gouf [VD]','グフ［VD］'),
 ('MS-14G_VD','MS_14B','MS_14G','勇士［VD］','Gelgoog Ground Type [VD]','陸戦型ゲルググ［VD］'),
 ('RX-77D_WD','RX_77D','RX_77D','量产型钢加农［WD］','Guncannon Mass Production Type [WD]','量産型ガンキャノン［WD］'),
 ('RGM-79_WD','RGM_79','RGM_79','吉姆［WD］','GM [WD]','ジム［WD］'),
 ('RGC-80_WD','RGC_80','RGC_80','吉姆加农［WD］','GM Cannon [WD]','ジム・キャノン［WD］'),
 ('RGM-79SP2_WD','RGM_79SP2','RGM_79SP2','吉姆狙击型II［WD］','GM Sniper II [WD]','ジム・スナイパーII［WD］'),
 ('RMS-179_SemiStriker','RMS_179_AEUG','RGM_79FP','吉姆II半强袭型','GM II Semi Striker','ジムII・セミストライカー'),
 ('RX-77[G]','RX_77_2','RX_79_G','陆战型钢加农','Guncannon Ground Type','陸戦型ガンキャノン'),
 ('RGM-79N_SilverHazeKai','RGM_79N','RGM_79N','吉姆特装型［银色霞改］','GM Custom [Silver Haze Kai]','ジム・カスタム［シルバーヘイズ改］'),
 ('RAG-79_0096ver','RAG_79','RAG_79','水中型吉姆［0096］','Aqua GM [0096]','アクア・ジム［0096］'),
]
def ident(name):return name.replace('-','_').replace('[','_').replace(']','_').rstrip('_')
CONFIG={ident(r[0]):r for r in ROWS}
def prefab(id):return d.loads((d.ASSETS/'units'/id/'unit.json').read_text(encoding='utf-8'))
EXPLICIT={
 'EF_FA_78_1_BR_RGM_79DO':('FA_78_1','EF_FA_78_1_BR'),
 'EF_EarlyStandardTypeShield_Throw':('RX_78_2','Common_Push_A'),
 'EF_75mmMG_D':('RX_78XX','EF_75mmMG_Double'),
 'EF_BeamDagger':('RX_78XX','EF_BeamDagger_Double_AALDF'),
 'EF_GrenadeKai':('RX_78XX','Common_Grenade_B'),
 'EF_HeadVulcan':('RX_78_2','Common_DoubleVulcan_MS'),
 'EF_GroundTypeBeamRifle_PR':('RX_79_G','EF_GroundTypeBeamRifle'),
 'EF_RX_79G_ChestMG':('RX_79_G','Common_SingleVulcan_RX_79_G'),
 'Common_ShellCannon_A_D':('RX_77_3D','Common_DoubleCannon'),
 'Common_ShellCannon_A':('RGC_80','Common_Cannon'),
 'ZN_HeatSword':('MS_07B','ZN_HeatSword_A'),
 'ZN_MS_07B_ArmMG':('MS_07B','ZN_MS_07B_HandMG'),
 'ZN_HeatRod':('MS_07B','ZN_MS_07B_HeatRod'),
 'ZN_MS_14_A_BR':('MS_14G','ZN_MS_14G_BR'),
 'ZN_TwinBeamSword':('MS_14G','ZN_TwinBeamSword_BF_B'),
 'ZN_MS_14A_ArmMG':('MS_14G','ZN_MMP80MG_Kai'),
 'ZN_MS_14_A_ArmGL':('MS_14G','ZN_360mmBazooka'),
 'EF_LongRangeBeamSniperRifle_WD':('RGM_79SP2','EF_R4_BeamSniperRifle'),
 'EF_BeamSaber_D':('RGM_79SP2','EF_BeamSaber_AF_A'),
 'EF_VulcanPod':('RGM_79','Common_DoubleVulcan_MS'),
 'EF_RGM_179_BR':('RMS_179_AEUG','EF_RMS_179_BR_Yellow'),
 'EF_BeamLancer_ModeA':('RGM_79FP','EF_BeamLancer_BF_B'),
 'EF_HeatDagger':('RGM_79_G','EF_BeamSaber_A'),
 'EF_BeamJavelin_SilverHazeKai':('RX_78_2','EF_BeamJavelin_BF_B'),
 'EF_ArmMG':('RX_78NT_1','Common_ArmMG_L'),
 'EF_BeamPickaxe':('RAG_79','EF_BeamPickaxe_B'),
 'EF_RAG_79_ShoulderMS':('RAG_79','EF_RAG_79_MS'),
 'EF_RAG_79_Anchor':('RAG_79','EF_RAG_79_Anchor_L'),
}
def reference(id,key):
 row=CONFIG[id];stem=re.sub(r'_Lv\d+$','',key)
 if stem in EXPLICIT:return list(EXPLICIT[stem])
 for unit in dict.fromkeys([row[2],row[1],'RGM_79_G','RGM_79','MS_06F2']):
  weapons=prefab(unit)['weapons']
  if stem in weapons:return [unit,stem]
  if stem=='EF_BeamSaber':
   found=next((k for k in weapons if k.startswith('EF_BeamSaber')),None)
   if found:return [unit,found]
  if stem=='Common_Cqb':
   found=next((k for k in weapons if k.startswith('Common_Cqb')),None) or ('Common_Push_A' if 'Common_Push_A' in weapons else None)
   if found:return [unit,found]
 raise ValueError('Missing explicit reference '+id+'/'+key)

def presentation(p,data,effects):
 # Duel does not declare an idle clip. Use the project's current animated idle,
 # filtering only joints absent from the native rig (curves are relative offsets).
 idle=json.loads((d.ASSETS/'animations/Common_Idle__EMS_10.json').read_text(encoding='utf-8'))
 idle['curves']={k:v for k,v in idle['curves'].items() if k in p['skeleton']}
 path=d.ASSETS/'animations'/(p['id']+'__ProjectIdle.json')
 path.write_text(json.dumps(idle,indent=2)+'\n',encoding='utf-8')
 p['animations']['ProjectIdle']='../../animations/'+path.name;p['presentation']['idle']='ProjectIdle'
 for layer in p['layers']:
  if layer['name']=='Movement' and 'HoverMove' in layer.get('texture',''):
   layer['visibleWhen']={'moving':True,'onLand':True};layer['frameFps']=10
 for key,w in p['weapons'].items():
  if w.get('projectile'):w['projectile'].setdefault('forwardOffset',0)
  if w['type']=='melee':continue
  source=d.ROOT/w['source']['file'];native=d.load(source)
  names=[]
  for barrel in w['source']['barrels']:
   turret=d.section(native,'turret_'+barrel['id']);name=turret.get('shoot_flame','').strip()
   if not name or name=='NONE':names.append(None);continue
   value=d.section(native,'effect_'+name)
   if not value.get('image'):value=d.section(data,'effect_'+name)
   if not value.get('image'):raise ValueError('Missing flash '+p['id']+'/'+key+'/'+name)
   image=d.resolve(value['image']);filename=d.asset(image,d.ASSETS/'effects/textures'/('Duel_'+image.name))
   effect='Duel_'+p['id']+'_'+name
   n=lambda k,default:d.bulk.numeric(value.get(k,default),native,default)
   effects[effect]={'texture':'textures/'+filename,'frames':int(n('total_frames',1)),'startFrame':int(n('animateFrameStart',0)),'endFrame':int(n('animateFrameEnd',0)),'fps':n('animateFrameSpeed',1)*60,'scaleFrom':n('scaleFrom',1),'scaleTo':n('scaleTo',1),'alpha':n('alpha',1),'rotation':n('dirOffset',0),'offset':{'x':n('xOffsetRelative',0),'y':n('yOffsetRelative',0)},'drift':n('ySpeedRelative',0)*60,'attached':value.get('attachedToUnit','false')=='true','sounds':[],'source':str(source.relative_to(d.ROOT))+': '+name}
   if effects[effect]['endFrame']>=effects[effect]['frames']:
    effects[effect]['nativeEndFrame']=effects[effect]['endFrame'];effects[effect]['endFrame']=effects[effect]['frames']-1
   names.append(effect)
  if names and all(names):w['muzzleEffects']=names
  else:w.pop('muzzleEffects',None)
 return p

def customize(p,data):
 row=CONFIG[p['id']];base=prefab(row[1]);era='UC_0087_T1' if p['id'] in ('RGM_79N_SilverHazeKai','RMS_179_SemiStriker') else 'UC_0093_T1' if p['id']=='RAG_79_0096ver' else base.get('sourceStats',{}).get('technologyEra') or next((t for t in base['tags'] if t.startswith(('UC_','0079','0083'))),'UC_0079_T1')
 era={'0079T1':'UC_0079_T1','0079T2':'UC_0079_T2','0083':'UC_0079_T2'}.get(era,era)
 p['tags']=['ZEON' if p['id'].startswith('MS_') else 'EFSF',era]
 p['sourceStats'].update(technologyEra=era,technologyWeight={'UC_0079_T1':1,'UC_0079_T2':2,'UC_0087_T1':3,'UC_0093_T1':5}[era])
 if p['id']=='RX_77_G':p['stats']['adaptability']=copy.deepcopy(prefab('RX_79_G')['stats']['adaptability'])
 for key,w in p['weapons'].items():
  w['sourceName']='Duel_'+p['id']+'_'+key;w.pop('availability',None);w.pop('pairedFire',None)
  # Ordinary attack and skill slots follow this native weapon, not an inherited special.
  w.pop('special',None)
  label={
   'EF_EarlyStandardTypeShield_Throw':('盾牌投掷','Shield Throw','シールド投擲'),
   'EF_HeatDagger':('热能匕首','Heat Dagger','ヒート・ダガー'),
   'ZN_MS_14_A_ArmGL_Lv2':('腕部榴弹发射器','Arm Grenade Launcher','腕部グレネード・ランチャー'),
   'ZN_MS_14A_ArmMG':('腕部机枪','Arm Machine Gun','腕部マシンガン'),
   'ZN_TwinBeamSword':('双头光束剑','Twin Beam Sword','ビーム・ナギナタ')
  }.get(key)
  if label:w.update(name=label[0],localization=d.localized(label))
  if key=='EF_EarlyStandardTypeShield_Throw':w.update(category='grenade',weaponClass='grenade',min=1,max=3,slot='primary')
  if key=='ZN_MS_14_A_ArmGL_Lv2':w.update(category='grenade_launcher',weaponClass='grenade_launcher')

 if p['id']=='RAG_79_0096ver':
  p['sourceStats']['appearanceSource']='GundamWars_Duel_A0/Units/BattleUnits/RAG-79_0096ver/Image'
  p['sourceStats']['appearanceAdaptation']='Source has textures only; use RAG-79 native rig and firing actions.'
  for key,folder in [('EF_AquaMissileLauncher','Shell'),('EF_BeamPickaxe','Cqb')]:
   image=d.ROOT/'Units/BattleUnits/Weapon'/folder/'Image'/(key+'_0096ver.png')
   name=d.asset(image,d.ASSETS/'units'/p['id']/'textures'/image.name)
   if key+'.png' in p['materials']['textures']:p['materials']['textures'][key+'.png']='textures/'+name
 presentation(p,data,EFFECTS)

def main():
 global EFFECTS
 EFFECTS=json.loads((d.ASSETS/'effects/effects.json').read_text(encoding='utf-8'))
 d.NAMES={id:tuple(row[3:]) for id,row in CONFIG.items()}
 d.FILES={id:(row[0]+'/'+row[0]+'.ini') if id!='RAG_79_0096ver' else 'RAG-79/RAG-79.ini' for id,row in CONFIG.items()}
 policy=json.loads((d.PROJECT/'shared/thunderbolt-import-policy.json').read_text(encoding='utf-8'))
 for id,row in CONFIG.items():
  profile={'stats':row[1],'handling':row[1]}
  if prefab(row[1])['shield']['hp']>0:profile['shield']=row[1]
  else:profile['unshielded']=True
  policy['units'][id]=profile
 (d.PROJECT/'shared/thunderbolt-import-policy.json').write_text(json.dumps(policy,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');d.POLICY=policy
 original=d.load
 def load(path,*args,**kwargs):
  data=original(path,*args,**kwargs)
  if Path(path)==d.ROOT/'Units/BattleUnits/RAG-79/RAG-79.ini':
   data=copy.deepcopy(data)
   for section in data.values():
    image=section.get('image','');name=Path(image.replace('\\','/')).name
    candidate=d.ROOT/'Units/BattleUnits/RAG-79_0096ver/Image'/name.replace('RAG-79_','RAG-79_0096ver_')
    if name.startswith('RAG-79_') and candidate.exists():section['image']='ROOT:'+candidate.relative_to(d.ROOT).as_posix()
  return data
 d.load=load
 d.main('duel-selected-variants.json',customize,reference)
 # Refresh only presentation of the existing TB chassis and their linked forms.
 for id in ['FA_78_1_TB','FA_78_1_TB_WeaponModeB','FA_78_1_TB_NA','MS_06R_TB','MS_06R_TB_WeaponModeB','MS_06F_TB','RGM_79_TB','FA_78NT_1']:
  p=prefab(id);source=d.ROOT.parent/p['source'];presentation(p,original(source),EFFECTS)
  (d.ASSETS/'units'/id/'unit.json').write_text(d.dumps(p,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 (d.ASSETS/'effects/effects.json').write_text(json.dumps(EFFECTS,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__':main()
