"""Register only the newly imported UC hulls in production, without technology unlocks."""
import json,copy,re,importlib.util
from pathlib import Path
from mod_source import ASSETS,ROOT,load
from weapon_store import loads
from native_weapon_layout import conditions
spec=importlib.util.spec_from_file_location('production',Path(__file__).with_name('import-production.py'))
prod=importlib.util.module_from_spec(spec);spec.loader.exec_module(prod)
IDS=['AGX_04','FF_X_II_GP00','MS_06F2_EFSF','RGM_79Powered','RX_78GP00','RX_78GP04G','Type61A5_TroopCarrier','RX_78GP01_Aqua','FA_78NT_1']
REFERENCES={'RGM_79Powered':'RGM_79C','RX_78GP01_Aqua':'RX_78GP01','FA_78NT_1':'FA_78_1'}
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def main():
 root=ASSETS.parent;file=root/'shared/production-catalog.json';catalog=json.loads(file.read_text(encoding='utf-8'))
 factory=prod.factory_offers();native_prod=json.loads((root/'shared/native-production.json').read_text(encoding='utf-8'));report=[]
 for ident in IDS:
  p=loads((ASSETS/'units'/ident/'unit.json').read_text(encoding='utf-8'))
  native=load(ROOT/p['source'].split('/',1)[1]) if p['source'].startswith(ROOT.name+'/') else None
  indices={}
  if native:
   for key,w in p['weapons'].items():
    values={int(m[1]) for c in conditions(native,w) for m in re.finditer(r'\bEquipmentIndex\s*==\s*(\d+)',c)}
    if len(values)==1:indices[key]=next(iter(values))
  defaults=[k for k in p['weaponKits'] if {indices[w] for w in k['weapons'] if w in indices}=={0}]
  default=(defaults or p['weaponKits'])[0]['id']
  catalog['defaultKits'][ident]=default;catalog['baseModels'][ident]=ident+'__'+default
  for kit in p['weaponKits']:
   selected_indices={indices[w] for w in kit['weapons'] if w in indices};index=next(iter(selected_indices),0)
   choices=factory.get((ident,index),[])
   if not choices and len(p['weaponKits'])==1:choices=[o for (u,i),rows in factory.items() if u==ident for o in rows]
   reference=REFERENCES.get(ident)
   if choices:selected=copy.deepcopy(max(choices,key=lambda o:o['source']['buildSeconds']))
   elif reference:
    ref=catalog['offers'][catalog['baseModels'][reference]]
    selected={k:copy.deepcopy(ref[k]) for k in ['money','supplies','quantity','source','equipmentIndex']}
    selected['source']={'file':p['source'],'action':'project-adaptation','referenceUnit':reference,'referenceSource':ref['source'],'outputs':[{'unitId':ident,'quantity':selected['quantity'],'equipmentIndex':index}],'buildSeconds':ref['source']['buildSeconds'],'queueSeconds':ref['source'].get('queueSeconds',0)}
   else:raise ValueError('Missing native price '+ident+'/'+kit['id'])
   model=ident+'__'+kit['id']
   catalog['offers'][model]={'output':{'unitId':ident,'kitId':kit['id'],'quantity':selected['quantity']},'unitId':ident,'faction':next(t for t in p['tags'] if t in ('EFSF','ZEON')),**selected,'sourceAlternatives':[]}
  base=catalog['offers'][catalog['baseModels'][ident]]
  round_price=lambda v:max(50,int(v/50+.5)*50) if v>0 else 0
  catalog['licenseOffers'][ident]={'unitId':ident,'faction':next(t for t in p['tags'] if t in ('EFSF','ZEON')),'money':round_price(base['money']/base['quantity']),'supplies':round_price(base['supplies']/base['quantity']),'sourceType':'factory' if ident not in REFERENCES else 'adaptation','source':base['source']}
  native_prod[ident]={'quantity':base['quantity'],'source':base['source']['file'],'action':base['source']['action']}
  if reference:catalog.setdefault('repairPriceReferences',{})[ident]=reference
  report.append({'id':ident,'price':catalog['licenseOffers'][ident],'defaultKit':default,'technology':[]})
 tree=json.loads((root/'shared/development-tree.json').read_text(encoding='utf-8'))
 for nodes in tree.values():
  for n in nodes:n['unlocks']=[ident for ident in n['unlocks'] if ident not in IDS]
 write(file,catalog);write(root/'shared/native-production.json',native_prod);write(root/'shared/development-tree.json',tree)
 write(root/'docs/imports/reports/0079-missing-availability.json',report)
if __name__=='__main__':main()
