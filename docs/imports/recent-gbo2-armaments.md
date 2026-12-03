# 最近移植单位：战斗行动2武装核对

执行工具：`python tools/import-recent-gbo2-armaments.py`。原 MOD 只读。完整清单由工具生成：[核对报告](reports/recent-gbo2-armaments.json)。

优先级：原战争宇宙机体保留；其余单位只采用战斗行动2同款机体的完整配置；同名公共武器优先战争宇宙，独有武器按现有战斗行动2武器换算。原先指定的基础面板、时代、许可、盾牌和变形入口保留。武装所需骨架、挂点、动作、弹丸、枪口特效成套更新，避免沿用错误枪口。源文件没有配置的武装不凭图片补造。

新武器保留 nativeTiming/nativePayload 与来源包，独有武器不再使用 Duel 参考总伤害归一化。战争宇宙优先仅覆盖共用战斗数据，发射链仍使用同款战斗行动2配置。完整原始数值与运行时换算参见[战斗规则](../rules/combat.md)。

退役武器的历史人工差值仍保存在原表；明确替换武装的单位只对仍存在的武器应用差值，防止旧路径重新生成残缺武器。雷霆宙域军刀保留原 ID。大型光束炮原配置声明无独立枪口闪光，使用原生分段光束演出。

## 已替换

- `FA_78_1B`：`EF_FA_78_1B_BR`, `EF_BeamSaber_F_FA_78_1B`, `Common_Cannon_FA_78_1B`, `EF_FA_78_1B_MS`, `EF_FA_78_1B_LMS`, `EF_FA_78_1B_MoveShoot`
- `FA_78_1_TB`：`EF_FA_78_1_BR_TB`, `EF_BeamSaber_Lv2`, `EF_FA_78_1_TB_MSL`, `EF_FA_78_1_BodyMS`
- `FA_78_1_TB_WeaponModeB`：`EF_FA_78_1_TB_BeamCannon`, `EF_FA_78_1_TB_AMS`
- `MS_07B_VD`：`ZN_360mmBazooka`, `ZN_HeatSword_AF`, `ZN_HeatRod`, `ZN_MS_07B_HandMG`
- `MS_14G_VD`：`ZN_MS_14_BR`, `ZN_TwinBeamSword_AF`, `Common_ArmMG`, `Common_ArmGrenadeLauncher`, `ZN_TwinBeamSword_C`
- `RGC_80_WD`：`EF_100mmMG`, `EF_BeamSaber_A`, `Common_Cannon`
- `RGM_79SP2_WD`：`EF_LongRangeBeamSniperRifle_WD`, `EF_BeamSaber_Double_BBLDF`, `EF_90mmMG_Sub`, `EF_Grenade_A`
- `RGM_79_WD`：`EF_100mmMG`, `EF_BeamSaber_BF`, `EF_GroundTypeBazooka`
- `RX_77D_WD`：`EF_100mmMG_Double`, `Common_Cqb_A`, `Common_Push_A`
- `WorkLoader`：`Common_Vulcan_Single`, `UK_WorkLoader_MS`

## 保留原武装

- `AGX_04`：战争宇宙优先
- `FA_78NT_1`：未找到同款完整单位配置
- `FA_78_1_TB_NA`：未找到同款完整单位配置
- `FF_X_II_GP00`：战争宇宙优先
- `MS_06F2_EFSF`：战争宇宙优先
- `MS_06F_TB`：目录只有素材，无同款单位 INI
- `MS_06R_TB`：目录只有素材，无同款单位 INI
- `MS_06R_TB_WeaponModeB`：未找到同款完整单位配置
- `MS_09F_BR`：目录只有素材，无同款单位 INI
- `MS_09R_TB`：目录只有素材，无同款单位 INI
- `MS_14A_TB`：目录只有素材，无同款单位 INI
- `RAG_79_0096ver`：未找到同款完整单位配置
- `RGC_80_TB`：未找到同款完整单位配置
- `RGM_79C_G__TB`：目录只有素材，无同款单位 INI
- `RGM_79N_SilverHazeKai`：目录只有素材，无同款单位 INI
- `RGM_79Powered`：战争宇宙优先
- `RGM_79_G_SW`：目录只有素材，无同款单位 INI
- `RGM_79_TB`：目录只有素材，无同款单位 INI
- `RMS_179_SemiStriker`：目录只有素材，无同款单位 INI
- `RX_77_3D_SW`：目录只有素材，无同款单位 INI
- `RX_77_G`：目录只有素材，无同款单位 INI
- `RX_78GP00`：战争宇宙优先
- `RX_78GP01_Aqua`：已经使用战斗行动2
- `RX_78GP04G`：战争宇宙优先
- `RX_78HMT`：未找到同款完整单位配置
- `RX_78XX_CortesCustom`：目录只有素材，无同款单位 INI
- `RX_78XX_SW`：目录只有素材，无同款单位 INI
- `RX_79_GS__TB`：目录只有素材，无同款单位 INI
- `RX_79_G_SW`：未找到同款完整单位配置
- `Type61A5_TroopCarrier`：战争宇宙优先

## 验证

`tests/recent-gbo2-armaments.test.cjs` 校验基础面板、来源优先级、退役调整兼容与每把武器实射。`tests/recent-gbo2-armaments.spec.cjs` 检查全部替换单位的动态待机、弹丸与枪口特效，并输出左右开火截图。旧 Duel/TB 测试对应断言同步更新至新的原生次数。

本次结果：15 项导入回归通过；AP、伤害取整与真实 WebSocket 应战测试通过；浏览器 1 项完整扫测通过，截图已人工核对。HTML 构建与战斗规则过期检查通过。扩展数值检查 7 项通过、4 项失败，失败仍为既有 ACE 成长与三项旧命中断言，未为通过旧断言修改现行规则。

## 缺失图标补齐

`node tools/generate-recent-unit-icons.cjs` 仅为仍使用通用 MS 占位图标的近期单位生成参考机体图标，左下角附变体缩写。已存在专属图标保持原样；FA_78_1_TB 与第二武装形态恢复现存图标引用。28 台生成结果和参考关系见[图标清单](reports/recent-unit-icons.json)。SVG 内嵌原参考图，不依赖外部路径；武装刷新保留专属图标。40 个相关图标已在浏览器解码、绘制并人工核对，客户端已重建。

图标补充修正：MS_06F_TB、RGM_79_TB 的单位预览截图同样视为占位图，改用对应参考机体头像加 TB 缩写；已有专属头像保持不变。RX_79_G_SW 正式名称修正为奴隶幽灵 / Slave Wraith / スレイヴ・レイス，导入源同步。
