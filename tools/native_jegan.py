"""Jegan shield state and non-damaging decoy skill adaptation."""
SKILL = {'id': 'DecoyBalloons', 'type': 'decoy', 'name': '伪装气球', 'range': 0, 'enCost': 100, 'durationTurns': 1, 'cooldownTurns': 3, 'reactionBonus': 50, 'consumeAction': False, 'requiredParts': ['leftArm'], 'description': '反应系数+50，持续1回合；每3回合可使用一次，消耗100 EN。', 'localization': {'zh': {'name': '伪装气球', 'description': '反应系数+50，持续1回合；每3回合可使用一次，消耗100 EN。'}, 'en': {'name': 'Decoy Balloons', 'description': 'Reaction +50 for 1 turn. Available every 3 turns; costs 100 EN.'}, 'ja': {'name': 'ダミーバルーン', 'description': '反応係数+50（1ターン）。3ターンごとに使用可能、ENを100消費。'}}}
SKILL.update(effect="Light_75_NotAttached", sound={"file":"../../sounds/Transform_4.ogg", "volume":0.3})
def apply(prefab):
    if prefab["id"] != "RGM_89": return prefab
    for layer in prefab.get("layers", []):
        if layer["name"] == "Shield_Breaked": layer["visibleWhen"] = {"shieldVisible": False}
    prefab["skills"] = [s for s in prefab.get("skills", []) if s["id"] != SKILL["id"]] + [SKILL.copy()]
    for kit in prefab["weaponKits"]:
        kit["weapons"] = [w for w in kit["weapons"] if w != "EF_RGM_89_Decoy"]
    return prefab
