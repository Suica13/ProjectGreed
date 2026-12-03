# 0079 缺失机体与全装甲艾历克斯、水中型 GP01

本次定向增加九台单位，原 MOD 仅读取。单位名称提供中、英、日三语，保留许可、生产及默认装备数据，不接入科技树。

| 单位 ID | 单位 | 来源 | 科技入口 |
| --- | --- | --- | --- |
| FA_78NT_1 | 全装甲高达艾历克斯 | GundamWars_Duel_A0 / FA-78NT-1 | 不接入 |
| RX_78GP01_Aqua | 高达 GP01 水中型 | GundamWars_BattleOperation2_V5 | 不接入 |
| RX_78GP00 | 高达试作 0 号机 | BattleUniverse DLC 0079 | 不接入 |
| RX_78GP04G | 高达试作 4 号机 | BattleUniverse DLC 0079 | 不接入 |
| FF_X_II_GP00 | GP00 核心战斗机 | BattleUniverse DLC 0079 | 不接入 |
| MS_06F2_EFSF | 扎古 II F2 联邦军型 | BattleUniverse DLC 0079 | 不接入 |
| RGM_79Powered | 动力吉姆 | BattleUniverse DLC 0079 | 不接入 |
| AGX_04 | 卡贝拉·迪特拉 | BattleUniverse DLC 0079 | 不接入 |
| Type61A5_TroopCarrier | 61 式 A5 运兵型 | BattleUniverse DLC 0079 | 不接入 |

用户提供的 Duel 来源位于 `H:/RW_Modding/Locker/A/GundamWars/duel/GundamWars_Duel_A0/Units/BattleUnits`。FA_NT_1 在该源中的实际标识为 FA-78NT-1；GP-01AQUA 对应 GBO2 源的 RX-78GP01_Aqua。

## 转换与来源记录

- GP00 主动脱出连接到本次补齐的核心战斗机，沿原生动作记录转换。
- 艾历克斯普通武器保留原动作时序，左腕机枪依赖左臂。全武装齐射保留 21 发加农炮、光束及导弹混合载荷；回合制适配为 100 EN、3 回合冷却，占用攻击行动。整轮伤害以既有全装甲高达对应武器为参考，倍率记录在 `thunderboltReferences`，不是原 MOD 的绝对伤害。
- 齐射按原生炮口索引分别加载光束、导弹和加农炮贴图；右臂及背包破损分别禁用相应发射段。
- 水中型 GP01 保留四个有效原生武器动作、水域适应、盾牌和仅水中隐蔽。即时制自动防御、硬直和自动火神炮等未映射被动保留 `review`；不能视为已实现的回合制技能。
- 动力吉姆、水中型 GP01、全装甲艾历克斯缺少可直接沿用的原 0079 工厂报价，分别参考吉姆改、GP01、全装甲高达，明确标记 `adaptation`。其余报价来自原工厂队列，普通许可按队列数量折算。
- 未将 CloseState、OverLine、潜航及飞行状态辅助文件重复导入为独立可购买机体。本次补齐的是核对出的七台独立机体，不代表全部辅助形态机制均已实现。

## 定向刷新

依次运行 `tools/import-0079-missing.py`、`tools/import-gp01-aqua.py`、`tools/import-fa-78nt1.py` 和 `tools/register-0079-missing.py`。第一个脚本跳过已存在的机体，避免覆盖人工维护；其余两个构造器仅刷新对应单台机体。

来源与价格清单见 [缺失机体](reports/0079-missing-hulls.json)、[许可与生产](reports/0079-missing-availability.json) 和 [艾历克斯源动作](reports/fa-78nt1-duel.json)。现行数值仍以自动生成的 [战斗规则](../rules/combat.md) 为准。

## 验证

新增单位 Node 检查涵盖编组、科技与价格入口、武器合法性及造成伤害、GP00 脱出、左腕破损和水中隐蔽。浏览器检查涵盖九台预览、左右射击姿态、弹丸资源和音效解码。联合 AP、伤害取整、自动应战网络与原 Thunderbolt 回归通过 21 项。

扩展检查另有五项失败，涉及旧 GBO2 GN_003 中性倍率加载、旧 ACE 成长及三项旧命中率断言；本次没有修改已有武器模板值，不将这些结果表述为全量回归通过。
