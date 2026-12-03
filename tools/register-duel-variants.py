"""Reference-priced licenses/production and no technology unlocks."""
import importlib.util,json,copy
from pathlib import Path
spec=importlib.util.spec_from_file_location('variants',Path(__file__).with_name('import-duel-variants.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
root=v.d.PROJECT
def read(name):return json.loads((root/name).read_text(encoding='utf-8'))
def write(name,value):(root/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def main(report_name='duel-variants-availability.json'):
 catalog=read('shared/production-catalog.json');tree=read('shared/development-tree.json');native=read('shared/native-production.json');report=[]
 for id,row in v.CONFIG.items():
  base=row[1];p=v.prefab(id);model=id+'__default';offer=copy.deepcopy(catalog['offers'][catalog['baseModels'][base]])
  source={'file':p['source'],'action':'project-reference-adaptation','referenceUnit':base,'referenceSource':offer['source'],'outputs':[{'unitId':id,'quantity':offer['quantity'],'equipmentIndex':0}],'buildSeconds':offer['source'].get('buildSeconds',0),'queueSeconds':offer['source'].get('queueSeconds',0)}
  offer.update(unitId=id,faction=p['tags'][0],source=source,sourceAlternatives=[],equipmentIndex=0,output={'unitId':id,'kitId':'default','quantity':offer['quantity']})
  catalog['offers'][model]=offer;catalog['baseModels'][id]=model;catalog['defaultKits'][id]='default'
  license=copy.deepcopy(catalog['licenseOffers'][base]);license.update(unitId=id,faction=p['tags'][0],sourceType='adaptation',source=source);catalog['licenseOffers'][id]=license
  native[id]={'quantity':offer['quantity'],'source':p['source'],'action':source['action']}
  for nodes in tree.values():
   for node in nodes:node['unlocks']=[unit for unit in node['unlocks'] if unit!=id]
  report.append({'id':id,'reference':base,'era':p['sourceStats']['technologyEra'],'technology':[],'license':license})
 write('shared/production-catalog.json',catalog);write('shared/development-tree.json',tree);write('shared/native-production.json',native);write('docs/imports/reports/'+report_name,report)
if __name__=='__main__':main()
