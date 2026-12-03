"""Eight requested Duel additions; explicit references, no source MOD writes."""
import importlib.util,json,copy
from pathlib import Path
spec=importlib.util.spec_from_file_location('variants',Path(__file__).with_name('import-duel-variants.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);d=v.d
ROWS=[
 ('FA-78-1B','FA_78_1','FA_78_1','全装甲高达B型','Full Armor Gundam Type B','フルアーマー・ガンダムタイプB'),
 ('MS-09F_BR','MS_09F','MS_09F','大魔重装型','Dom Barrage','ドム・バラッジ'),
 ('MS-09R_TB','MS_09R','MS_09R','力克大魔［TB］','Rick Dom [Thunderbolt]','リック・ドム［TB］'),
 ('MS-14A_TB','MS_14A','MS_14A','勇士［TB］','Gelgoog [Thunderbolt]','ゲルググ［TB］'),
 ('RGC-80_TB','RGC_80','RGC_80','吉姆加农［TB］','GM Cannon [Thunderbolt]','ジム・キャノン［TB］'),
 ('RGM-79C[G]_TB','RGM_79C','RGM_79_G','陆战型吉姆改［TB］','GM Type C Ground Type [Thunderbolt]','陸戦型ジム改［TB］'),
 ('RX-79[GS]_TB','RX_79_G','RX_79_G','陆战型高达S型［TB］','Gundam Ground Type S [Thunderbolt]','陸戦型ガンダムS型［TB］'),
 ('WorkLoader','Type61','RGM_79','机动叉车','Work Loader','ワークローダー'),
]
CONFIG={v.ident(row[0]):row for row in ROWS}
EXPLICIT={
 'EF_FA_78_1B_BR':['FA_78_1','EF_FA_78_1_BR'],
 'EF_ArmBlade_BeamSaber':['FA_78_1','EF_BeamSaber_A'],
 'Common_ShellCannon_A':['FA_78_1','Common_Cannon'],
 'EF_FA_78_1B_MS':['FA_78_1','EF_FA_78_1_MS'],
 'ZN_Minigun':['MS_09F','ZN_MMP80MG'],
 'ZN_MS_09F_BR_BodyMS':['MS_06F2','ZN_Panzerfaust'],
 'ZN_ChestBeamGun':['MS_09F','ZN_MS_09_ChestBeam'],
 'ZN_MMP80MG_D_TB':['MS_09F','ZN_MMP80MG'],
 'ZN_HeatHawk':['MS_06F2','ZN_HeatHawk_A'],
 'ZN_MS_09_ChestBeam':['MS_09R','ZN_MS_09_ChestBeam'],
 'ZN_MS_14_A_BR':['MS_14A','ZN_MS_14_BR'],
 'ZN_TwinBeamSword':['MS_14A','ZN_TwinBeamSword_A'],
 'EF_BeamSprayGunB2':['RGC_80','EF_BeamSprayGun'],
 'EF_90mmMG_TB':['RGM_79C','EF_90mmMG'],
 'EF_GroundTypeBeamRifle_TB':['RX_79_G','EF_GroundTypeBeamRifle'],
 'EF_BeamJavelin_TB':['RX_78_2','EF_BeamJavelin_BF_B'],
 'HRL_WorkLoader_MG':['RGM_79','EF_90mmMG'],
 'HRL_WorkLoader_MS':['RGM_79_G','EF_GroundTypeMissileLauncher'],
}
def customize(p,data):
 v.customize(p,data)
 if p['id'] in ('RGM_79C_G__TB','RX_79_GS__TB'):
  p['stats']['adaptability']=copy.deepcopy(v.prefab('RX_79_G')['stats']['adaptability'])
 if p['id']=='WorkLoader':
  p['tags']=['EFSF','HRL','AD_2307_T1'];p['sourceStats'].update(technologyEra='AD_2307_T1',technologyWeight=1)
  p['stats']['en']=1000;p['presentation']['shield']=False
  p['stats'].pop('visualTurrets',None);p['stats']['partsBreakable']=True
  p['sourceStats']['nativeFaction']='HRL'
  p['sourceStats']['balanceAdaptation']='Light work machine: Type61 durability/cost reference; native 1000 energy; weapon references listed individually.'
 for key,w in p['weapons'].items():
  labels={
   'EF_FA_78_1B_BR':('三联装光束步枪','Triple Beam Rifle','3連装ビーム・ライフル'),
   'EF_ArmBlade_BeamSaber_Lv2':('腕部光束军刀','Arm Beam Saber','腕部ビーム・サーベル'),
   'EF_FA_78_1B_MS':('大型导弹','Large Missile','大型ミサイル'),
   'ZN_Minigun':('加特林机枪','Gatling Gun','ガトリング・ガン'),
   'ZN_MS_09F_BR_BodyMS':('机体导弹齐射','Body Missile Salvo','ミサイル一斉射撃'),
   'ZN_ChestBeamGun':('胸部光束炮','Chest Beam Gun','胸部ビーム砲'),
   'HRL_WorkLoader_MG':('机枪','Machine Gun','マシンガン'),
   'HRL_WorkLoader_MS':('导弹发射器','Missile Launcher','ミサイル・ランチャー')
  }.get(key)
  if labels:w.update(name=labels[0],localization=d.localized(labels))
  if key=='ZN_MS_09F_BR_BodyMS':w.update(category='missile',weaponClass='missile')
  if key=='ZN_ChestBeamGun':w.update(category='beam_gun',weaponClass='beam_gun')

def main():
 v.CONFIG=CONFIG;v.EXPLICIT.update(EXPLICIT)
 v.EFFECTS=json.loads((d.ASSETS/'effects/effects.json').read_text(encoding='utf-8'))
 d.NAMES={id:tuple(row[3:]) for id,row in CONFIG.items()};d.FILES={id:row[0]+'/'+row[0]+'.ini' for id,row in CONFIG.items()}
 policy=json.loads((d.PROJECT/'shared/thunderbolt-import-policy.json').read_text(encoding='utf-8'))
 for id,row in CONFIG.items():
  base=v.prefab(row[1]);profile={'stats':row[1],'handling':row[1]}
  if base['shield']['hp']>0:profile['shield']=row[1]
  else:profile['unshielded']=True
  policy['units'][id]=profile
 (d.PROJECT/'shared/thunderbolt-import-policy.json').write_text(json.dumps(policy,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');d.POLICY=policy
 def reference(id,key):
  if id=='RGC_80_TB' and key=='Common_ShellCannon_A':return ['RGC_80','Common_Cannon']
  return v.reference(id,key)
 d.main('duel-additional-eight.json',customize,reference)
 (d.ASSETS/'effects/effects.json').write_text(json.dumps(v.EFFECTS,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 spec=importlib.util.spec_from_file_location('registration',Path(__file__).with_name('register-duel-variants.py'))
 r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r);r.v=v
 r.main('duel-additions-availability.json')
if __name__=='__main__':main()
