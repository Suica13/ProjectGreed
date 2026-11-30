"""Plain conversion configuration shared by importers and unit refresh."""
from weapon_store import loads as load_source_json, dumps as dump_source_json
import json
from mod_source import ASSETS

# source -> (kind, target, HP/EN recovery percent, fully repair parts)
PURGES = {
    "RX_78NT_1_FA": ("armor_purge", "RX_78NT_1", 35, False),
    "FA_78_1": ("armor_purge", "FA_78_1_NA", 35, False),
    "FF_X7Bst": ("armor_purge", "FF_X7", 100, False),
    "RX_79_G_Ez8_WithBackpack": ("armor_purge", "RX_79_G_Ez8", 0, False),
    "RX_79_G_WithBackpack": ("armor_purge", "RX_79_G", 0, False),
}

def result(unit_id, prefab, recovery=0, repair=False, inherit=True):
    path=ASSETS / "units" / unit_id / "unit.json"
    if not path.exists(): return None
    target=load_source_json(path.read_text(encoding="utf-8"))
    kits={k["id"]:max(target["weaponKits"],key=lambda t:len(set(k["weapons"])&set(t["weapons"])))["id"] for k in prefab["weaponKits"]}
    return dict(unitId=unit_id,kitId=target["weaponKits"][0]["id"],kitMap=kits,
        inheritResources=inherit,hpRecoveryPercent=recovery,enRecoveryPercent=recovery,
        shieldRecoveryPercent=0,repairAllParts=repair)

def apply_regz_custom_loadout(prefab, native):
    """Inherited fire actions are not usable when this form disables their trigger."""
    if prefab["id"] not in ("RGZ_91B", "RGZ_91B_MA"):
        return prefab
    disabled = {
        weapon for weapon in prefab.get("weapons", {})
        if native.get("hiddenAction_" + weapon + "_Trigger", {})
        .get("requireConditional", "").strip().lower() == "false"
    }
    for kit in prefab.get("weaponKits", []):
        kit["weapons"] = [weapon for weapon in kit["weapons"] if weapon not in disabled]
    return prefab


def attach(prefab,native):
    apply_regz_custom_loadout(prefab,native)
    attach_deployment(prefab,native)
    ident=prefab["id"]
    for skill in prefab.get("skills",[]):
        if skill["type"]=="escape":skill.update(range=1,minRange=1)
    kind=target=None
    if ident in PURGES:kind,target,recovery,repair=PURGES[ident]
    elif ident in ["YMT_05","YMT_05_ModeB"]:
        kind="transform";target="YMT_05_ModeB" if ident=="YMT_05" else "YMT_05";recovery=0;repair=False
    elif ident in ("TFA_2", "TFA_2_ModeB"):
        kind="transform";target="TFA_2_ModeB" if ident=="TFA_2" else "TFA_2";recovery=0;repair=False
    elif ident in ("GAT_X303", "GAT_X303_MA"):
        kind="transform";target="GAT_X303_MA" if ident=="GAT_X303" else "GAT_X303";recovery=0;repair=False
    elif ident in ("RGZ_91B", "RGZ_91B_MA"):
        kind="transform";target="RGZ_91B_MA" if ident=="RGZ_91B" else "RGZ_91B";recovery=0;repair=False
    elif ident=="FA_78_1_NA":kind="escape";target="FF_X7";recovery=100;repair=True
    elif ident=="MTank":kind="escape";target="MTank_Top";recovery=100;repair=True
    native_transform = None
    if not kind:
        # The inherited template contains both directions: select the other form.
        for action, raw in native.items():
            candidate = raw.get('convertTo') if action.startswith('action_Transform_') else None
            if candidate and candidate != ident and (ASSETS / 'units' / candidate / 'unit.json').exists():
                kind, target, recovery, repair = 'transform', candidate, 0, False
                native_transform = action
                break
    if not kind and not any(s.get('type') in ('escape', 'armor_purge') for s in prefab.get('skills', [])):
        import re
        action = native.get('action_ExitUnit', {})
        step = native.get('hiddenAction_ExitUnit_Step2', {})
        spawn = re.fullmatch(r'(\w+)\*1(?:\(.*\))?', action.get('spawnUnits', ''))
        if spawn and step.get('deleteSelf', '').lower() == 'true':
            kind, target, recovery, repair = 'escape', spawn[1], 100, True
        elif step.get('convertTo') and (ASSETS / 'units' / step['convertTo'] / 'unit.json').exists():
            kind, target, repair = 'armor_purge', step['convertTo'], False
            message = native.get('hiddenAction_Send_TryTransform_ExitUnit', {}).get('sendMessageWithData', '')
            match = re.search(r'RecoverHpPer=([0-9.]+)', message)
            recovery = float(match[1]) * 100 if match else 0
    if ident in ('RGZ_91','RGZ_91_MA','RGZ_91B','RGZ_91B_MA'):
        prefab['formOnly'] = ident in ('RGZ_91','RGZ_91B_MA')
    if not kind:return
    config=result(target,prefab,recovery,repair,kind!="escape")
    if config is None:return
    name={"transform":"变形","armor_purge":"爆甲","escape":"脱出"}[kind]
    skill=dict(id="Transform" if kind=="transform" else "ExitUnit",type=kind,name=name,
        localization={"zh":{"name":name},"en":{"name":{"transform":"Transform","armor_purge":"Armor Purge","escape":"Eject"}[kind]},"ja":{"name":{"transform":"変形","armor_purge":"装甲パージ","escape":"脱出"}[kind]}},
        range=1 if kind=="escape" else 0,minRange=1 if kind=="escape" else 0,
        maxUses=99 if kind=="transform" else 1,consumeAction=kind=="transform",
        **({"actionCost":1} if kind!="transform" else {}),
        effect="Light_75_NotAttached",sound={"file":"../../sounds/Transform_4.ogg","volume":.6},
        nativeAction="action_Transform_LandLand_TankB" if ident=="YMT_05" else "action_Transform_LandLand_TankA" if ident=="YMT_05_ModeB" else "action_ExitUnit")
    if native_transform:
        skill["nativeAction"] = native_transform
    if ident in ("RGZ_91B", "RGZ_91B_MA"):
        skill["nativeAction"] = "action_Transform_LandFlyB" if ident == "RGZ_91B" else "action_Transform_LandFlyA"
        for mechanic in prefab.get("mechanics", []):
            if mechanic["id"].startswith("Transform_LandFly"):
                mechanic.update(status="adapted", name="变形：保留资源比例与破损部位，不恢复HP或EN")
    if kind=="escape":
        skill.update(source={"mode":"remove"},spawn=config)
        if ident=="MTank":
            chassis=result("MTank_Chassis",prefab,100,True,False)
            if chassis is None:return
            skill["source"]={"mode":"transform",**chassis}
    else:skill["source"]={"mode":"transform",**config}
    prefab["skills"]=[s for s in prefab.get("skills",[]) if s["id"]!=skill["id"]]+[skill]
    for mechanic in prefab.get("mechanics",[]):
        if "ExitUnit" in mechanic["id"] or mechanic["id"].startswith("Transform_"):
            mechanic.update(status="adapted",name=name+"：原生形态转换，资源与部位规则使用显式配置")


def apply_action_cost(prefab):
    """Ejection and armor purge spend one AP and retain the remaining turn."""
    for skill in prefab.get("skills", []):
        if skill.get("type") in ("escape", "armor_purge"):
            skill.update(actionCost=1, consumeAction=False)
    return prefab


DEPLOYMENTS = {ident: ident + ("_Deploy" if ident == "AMS_Squad" else "_DeployState")
    for ident in ["AMS_Squad", "FatUncle", "FatUncleKai", "Gunperry", "Medea", "MedeaKai", "MS_06V", "RX_75R", "Type61_SPG", "ConnectedArmoredVehicle", "LinearArtillery", "VTOLTransport"]}

def attach_deployment(prefab, native):
    ident = prefab["id"]
    deployed = ident in DEPLOYMENTS.values()
    target = next((base for base, form in DEPLOYMENTS.items() if form == ident), None) if deployed else DEPLOYMENTS.get(ident)
    if not target: return
    config = result(target, prefab)
    if not config: return
    name = "解除部署" if deployed else "部署"
    prefab["stats"]["deployed"] = deployed
    if deployed: prefab["stats"]["move"] = 0
    skill = dict(id="ExitDeployMode" if deployed else "EnterDeployMode", type="transform", deploymentMode=True,
        name=name, range=0, maxUses=99, consumeAction=True,
        source={"mode":"transform", **config}, effect="Light_75_NotAttached",
        sound={"file":"../../sounds/Transform_4.ogg","volume":.6},
        nativeAction="action_ExitDeployMode" if deployed else "action_EnterDeployMode",
        localization={"zh":{"name":name}, "en":{"name":"Undeploy" if deployed else "Deploy"}, "ja":{"name":"展開解除" if deployed else "展開"}})
    prefab["skills"] = [s for s in prefab.get("skills",[]) if s["id"] not in ("EnterDeployMode","ExitDeployMode")] + [skill]
    for mechanic in prefab.get("mechanics",[]):
        if mechanic["id"] == "Deploy": mechanic.update(status="adapted",name="部署：切换原生形态，部署期间禁止移动")
