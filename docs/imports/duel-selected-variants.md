# Duel 指定变体与演出补齐

只读来源：`H:/RW_Modding/Locker/A/GundamWars/duel/GundamWars_Duel_A0/Units/BattleUnits`。

## 面板及武器参照

| 新单位 | 基础面板 | 武器参照及区别 |
| --- | --- | --- |
| RX_78HMT | RX_78_2 | FA_78_1 光束步枪、军刀；保留原生盾牌投掷 |
| RX_78XX_CortesCustom | RX_78XX | 双机枪、光束匕首、手雷 |
| RX_78XX_SW | RX_78XX | 90mm 机枪、光束匕首、头部火神炮 |
| RGM_79_G_SW | RGM_79_G | 陆战火箭炮、军刀、导弹发射器 |
| RX_79_G_SW | RX_79_G | 陆战光束步枪、军刀、胸部机枪 |
| RX_77_3D_SW | RX_77_3D | 火箭炮、近身格斗、双加农炮 |
| MS_07B_VD | MS_07B | 原生火箭炮、热能剑、腕部机枪和热能鞭 |
| MS_14G_VD | MS_14B | MS_14G 光束步枪、双头光束剑、机枪及火箭炮载荷参考，保留 VD 腕部枪榴弹演出 |
| RX_77D_WD | RX_77D | 100mm 机枪、近身格斗、双加农炮 |
| RGM_79_WD | RGM_79 | 100mm 机枪、军刀、陆战火箭炮 |
| RGC_80_WD | RGC_80 | 100mm 机枪、军刀、加农炮 |
| RGM_79SP2_WD | RGM_79SP2 | 光束狙击枪、军刀、火神炮舱 |
| RMS_179_SemiStriker | RMS_179_AEUG | 吉姆 II 光束步枪及 RGM_79FP 光束长枪，保留备用军刀 |
| RX_77_G | RX_77_2 | 陆战型高达地形适应及机枪参考，另有热能匕首、加农炮、手雷 |
| RGM_79N_SilverHazeKai | RGM_79N | 火箭炮、光束标枪、腕部机枪；0087T1 |
| RAG_79_0096ver | RAG_79 | 水中型吉姆武装；0093T1 |

项目中的 `RMS_179_AEUG`、`RX_77_2` 分别作为用户指定的 RMS-179 和 RX-77 基础参照。未额外指定年代的单位继承基础参照；半强袭型随吉姆 II 归入 0087T1。

面板读取未叠加人工差值的源 JSON，之后仍执行现有全局换算和本机人工差值。原生逐发伤害、动作、炮口与继承来源保留在 `nativePayload`、`nativeTiming`、`source`；整轮伤害依据 `thunderboltReference` 对应的现有武器归一化，不将原 MOD 即时制伤害直接写成游戏最终伤害。

所有新单位保留默认装备、生产和许可数据，但不加入科技树。银色霞改仍归类 0087，0096 水中型吉姆仍归类 0093；年代分类不代表科技解锁。注册脚本会移除这些新增单位的科技解锁引用。完整记录见 [单位及武器报告](reports/duel-selected-variants.json)、[价格与科技报告](reports/duel-variants-availability.json)。

## 演出修复

- 上述 16 台以及 FA_78_1_TB、MS_06R_TB、MS_06F_TB、RGM_79_TB 均接入项目现用动态待机。关联 TB 武装切换、脱甲形态及全装甲艾历克斯同步更新。
- Duel 没有声明待机动画，旧导入落在无曲线的 ImportedIdle。现在从现用待机片段读取相对骨骼曲线，过滤原骨架不存在的关节。
- 按原生 `shoot_flame` 导入枪口闪光的贴图、帧段、速度、透明度和偏移，并使用独立命名避免覆盖既有特效。手雷及盾牌投掷原本没有枪口闪光，不人为补上枪焰。
- 所有远程发射链保留实际弹丸。导入器补齐 `forwardOffset`；渲染器对缺失值默认取 0，修复坐标成为 NaN 导致弹丸位置异常。混合齐射弹丸各自的旋转与偏移也独立读取。
- 0096 水中型吉姆源目录只有贴图，没有 INI；沿用 RAG-79 骨架及原生动作，替换机身、锚、导弹发射器与光束镐贴图。该适配明确写入 `sourceStats.appearanceAdaptation`，不伪称存在完整原生配置。
- 原 MOD 的即时制 DP、冲刺防御、紧急回避等未有等价实现的机制仍记录 `review`，没有增加占位技能按钮。

## 刷新与验证

依次运行 `python tools/import-duel-variants.py`、`python tools/register-duel-variants.py`，再执行客户端构建。前者仅重建本清单的新变体，并只刷新列出的既有 TB 单位演出；不重导其他单位。

`tests/duel-variants.test.cjs` 检查面板、年代、许可、科技、动态待机与所有武器实际造成伤害。`tests/duel-variants.spec.cjs` 在浏览器中逐台采样待机变化，并实际绘制每种远程武器的弹丸和枪口闪光；要求坐标为有限数且弹丸出现在枪口至目标之间，不能用资源加载成功代替画面验证。截图统一保存在 `tmp/verification/screenshots/duel-variants-*.png`。
