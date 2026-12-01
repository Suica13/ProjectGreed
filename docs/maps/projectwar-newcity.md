# ProjectWar 新都市移植

当前雇佣兵战争地图为 `battlefield_newcity`，替换旧地图入口。来源是 `F:/ProjectWar/public/assets/maps/NEWCITY_01`，仅作读取，不修改 ProjectWar。保留原图道路、87栋建筑、绿地、每方三座主基地和编号1、2、7、10、11的五个据点。

ProjectWar原始世界9600×6000，以320世界单位对应一格，转换为30×19战棋地图（最初移植版长宽各为1/4，高度向上取整）；地图逻辑图块40×40。原生图块与建筑在4800×3000纹理上按原坐标拼接，不重绘素材、不使用先前生成的工业河湾图集。建筑占地转换为不可供地面单位通行的山岩格；树林使用森林规则。HQ和据点使用单格坐标，按画面明确配置在道路上，不再把作用范围当占地搜索位置；出生位避开设施和障碍，五个玩家席位按紧凑二维簇共享部署区。

保留战力条：单位战损、主基地摧毁、据点数量劣势扣战力。每摧毁一座HQ扣除该队初始最大战力的25%，仅受损不扣战力。战力归零或己方三座基地全部被摧毁即失败；100回合按剩余战力结算。据点与HQ贴图与合约模式共用单格尺寸上限，作用范围不变。UI同时显示战力及主基地存活数，后者由服务端提供，避免迷雾导致计数错误。被击毁的玩家编组无法重新部署，正式结算按合约模式处理库存；逃生形态仍存活时不计整机损失。现行规则见[战斗规则](../rules/combat.md)。

## 重建与验证

运行 `python tools/import-projectwar-newcity.py`，可附带另一份ProjectWar地图目录路径。脚本调用 `tools/compose-projectwar-newcity.cjs`，使用项目已有Playwright浏览器依赖拼接地图，保存[原生纹理](../../assets/maps/projectwar-newcity/newcity.png)、[原始布局](../../assets/maps/projectwar-newcity/source-map.json)和[游戏地图](../../assets/maps/battlefield/newcity.json)。纹理嵌入地图JSON，独立HTML及地图编辑器无需访问外部素材目录。

随后运行 `npm run build`。针对性验证：`tests/newcity-battlefield.test.cjs`、`tests/battlefield-network.test.cjs`、`tests/battlefield-mode.spec.cjs`。

HQ部署在双方后方第一列十字路口：左侧(3,3)、(3,7)、(3,13)，右侧(27,3)、(27,7)、(27,13)（零起始格坐标）。
