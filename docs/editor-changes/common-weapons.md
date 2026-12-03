# common-weapons 修改记录

由开发者编辑服务按成功保存的修改自动追加。详细字段前后值与来源IP记录在服务端 JSON 日志中。


## 开发者编辑例外（自动登记）

成功保存后自动登记，最新修改在前。详细字段前后值保存在服务器日志中；本节不改写上方人工维护的规则。

<!-- catalog-editor-exceptions:start -->

| 时间（日本时间） | 来源IP | 单位 | 修改对象 | 修改内容 | 详细日志 |
|---|---|---|---|---|---|
| 2026-12-03 23:52:41 | local | 扎古II后期型&#91;EFSF&#93;（（暂无受影响单位）） | 单位特例 | /weaponKits：&#91;{"id":"kit_1","name":"120mm机枪套件","cost":0,"weapons":&#91;"ZN_120mmMG","ZN_Panzerfaust","ZN_HeatHawk_A",… → &#91;{"id":"kit_1","name":"120mm机枪套件","cost":0,"weapons":&#91;"ZN_120mmMG","ZN_Panzerfaust","ZN_HeatHawk_A",… | [JSON](../../server-data/editor-changes/2026-12-03/2026-12-03T14-52-41-737Z-8045ddb7-95dc-4785-9c04-8051849f25b0.json) |
| 2026-11-23 04:56:06 | local | 精灵光束炮（（暂无受影响单位）） | 共用武器 AEUG_MSZ_006C1_BeamSmartGun_Sniper_Aim__lv1 | /weapons/AEUG_MSZ_006C1_BeamSmartGun_Sniper_Aim__lv1/~1damageComponents~1beam：4375 → 3281.25<br>/weapons/AEUG_MSZ_006C1_BeamSmartGun_Sniper_Aim__lv1/~1damageComponents~1beamAP：3750 → 2812.5<br>/weapons/AEUG_MSZ_006C1_BeamSmartGun_Sniper_Aim__lv1/~1damagePerShot：8125 → 6093.75 | [JSON](../../server-data/editor-changes/2026-11-23/2026-11-22T19-56-06-579Z-78987d5d-ffd0-47e2-8fff-e374966c187a.json) |
| 2026-11-14 11:36:11 | local | Preserve original weapon sources after COST adjustment（（暂无受影响单位）） | 单位特例 | /localization/ja/description："連邦軍の補給輸送機。" → （无）<br>/localization/ja/name："ミデア" → （无）<br>/weapons/Medea_Turret_MG/overrides/conversionMultipliers：{"stepAccuracy":&#91;null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,nul… → （无）<br>/localization/en/name："Fat Uncle" → "FatUncle"<br>/localization/ja/description："ジオン軍の補給輸送機。" → （无）<br>/localization/ja/name："ファット・アンクル" → （无）<br>/weapons/FatUncle_Turret_MG/overrides/conversionMultipliers：{"stepAccuracy":&#91;null,null,null,null,null,null,null,null,null,null&#93;} → （无）<br>/localization/en/name："Medea Kai" → "MedeaKai"<br>另有25项，见详细日志 | [JSON](../../server-data/editor-changes/2026-11-14/2026-11-14T02-36-11-564Z-8191c3fb-8937-4fbe-9705-c759850fda4b.json) |

<!-- catalog-editor-exceptions:end -->
