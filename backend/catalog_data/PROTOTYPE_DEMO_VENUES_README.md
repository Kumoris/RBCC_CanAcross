# Beyond the Menu — 原型演示专用门店筛选文档（`Prototype Demo Venues`）

> **定位声明**：本数据包与文档**专门用于当前产品原型演示（Prototype Demo）**，从全量数据齐全的 14,201 家广州门店（[`gz_venues_complete_all.jsonl`](./gz_venues_complete_all.jsonl)）中按「分品类菜品数量门槛 + 权威名录豁免」筛选出 **1,204 家**菜单丰富、展示效果干净的门店。全量 14,201 家底库原件完好保留，未做任何删改。

- **生成时间**：2026-12-17 20:48:59
- **复现脚本**：[`../scripts/step8_export_prototype_demo_venues.py`](../scripts/step8_export_prototype_demo_venues.py)
- **数据来源**：[`gz_venues_complete_all.jsonl`](./gz_venues_complete_all.jsonl)（14,201 家数据齐全门店）

---

## 一、原型演示配套文件清单

| 文件名 | 规模 | 用途说明 |
| :--- | :--- | :--- |
| **[`gz_venues_prototype_demo.jsonl`](./gz_venues_prototype_demo.jsonl)** | **1,204 家** | **原型演示后端默认加载的门店库**（结构与全量 `gz_venues_complete_all.jsonl` 100% 兼容） |
| **[`gz_venues_prototype_demo_manifest.csv`](./gz_venues_prototype_demo_manifest.csv)** | **1,204 行**（UTF-8-SIG） | **完整入围门店明细清单**（含门店 ID、店名、所属类目、菜品数、命中规则/豁免原因、距广州塔距离、评分、人均、地址及招牌菜示例，Excel 直接可打开核对） |
| **[`dish_to_prototype_demo_venues_index.json`](./dish_to_prototype_demo_venues_index.json)** | **2,425 道菜 → 1,204 家店** | **原型演示专用「食物 → 附近门店」倒排索引**，保证「探索广州」点进任意食物后看到的附近餐厅 100% 与「附近餐厅」列表一致 |

---

## 二、原型演示筛选规则（`10 / 5 / 4 / 3 / 2` 分档 + 权威豁免）

### 1. 为什么做这一波筛选？
全量 14,201 家门店中，有 **70.5%（10,017 家）** 仅映射了 1–2 道标准菜（以纯高德单源街边小店、单品小吃摊为主）。原型演示阶段直接全量展示会导致「附近餐厅」被大量只有 1 道菜的小馆稀释。  
但同时**不能一刀切设统一门槛**（若全类目卡 ≥10 道，清真仅剩 3 家、纯素仅剩 2 家、印度菜清零），因此按类目供给密度与外籍食客饮食安全刚需，分为 4 档设置门槛：

| 梯度 | 门店类目 | 最低菜品门槛 | 全量基数 | **原型保留总数** | 靠门槛入围 | 仅靠权威豁免 | 广州塔 ≤3km |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 一档：主流大类 | 普通中餐 `chinese_general` | ≥ 10 道 | 6,270 | **338** | 290 | 48 | 42 |
| 一档：主流大类 | 西餐 / 快餐 `western_fast_food` | ≥ 10 道 | 2,258 | **272** | 266 | 6 | 32 |
| 一档：主流大类 | 粤菜 / 广府小吃 `cantonese_cuisine` | ≥ 10 道 | 2,097 | **194** | 163 | 31 | 38 |
| 一档：主流大类 | 川湘菜 / 火锅 `sichuan_hunan_hotpot` | ≥ 10 道 | 1,336 | **61** | 61 | 0 | 14 |
| 一档：主流大类 | 其他 / 综合餐饮 `other_dining` | ≥ 10 道 | 256 | **37** | 26 | 11 | 10 |
| 二档：特色专卖 | 潮汕菜 `chaoshan_cuisine` | ≥ 5 道 | 718 | **59** | 56 | 3 | 8 |
| 二档：特色专卖 | 日料 `japanese_cuisine` | ≥ 5 道 | 354 | **50** | 50 | 0 | 6 |
| 二档：特色专卖 | 广式糖水 / 甜品 `cantonese_dessert_tong_sui` | ≥ 5 道 | 324 | **68** | 68 | 0 | 6 |
| 二档：特色专卖 | 咖啡 / 茶饮 `cafe_tea_beverage` | ≥ 4 道 | 118 | **21** | 21 | 0 | 3 |
| 三档：小众异国 | 韩餐 `korean_cuisine` | ≥ 3 道 | 40 | **14** | 14 | 0 | 3 |
| 三档：小众异国 | 东南亚菜 `southeast_asian` | ≥ 3 道 | 38 | **18** | 16 | 2 | 1 |
| 三档：小众异国 | 印度菜 `indian_cuisine` | ≥ 3 道 | 8 | **5** | 5 | 0 | 1 |
| 四档：饮食安全刚需 | 清真 / 中东 / 西北 `halal_mideast_northwest` | ≥ 3 道 | 354 | **56** | 54 | 2 | 5 |
| 四档：饮食安全刚需 | 纯素餐厅 `pure_vegetarian_venue` | ≥ 2 道 | 30 | **11** | 8 | 3 | 2 |
| **合计** | **全部 14 类** | **分档 10/5/4/3/2** | **14,201** | **1,204** | **1,098** | **106** | **171** |

### 2. 权威名录豁免条款（不误杀标杆老字号与米其林）
满足以下任意一项且 `matched_dish_count >= 1` 的门店直接豁免菜品数门槛，**100% 保留进原型演示库**：
- `in_demo_60 == true`（Demo 60 标杆门店）：共保留 **58 家**（58/58 全覆盖）
- `sources` 含 `michelin_2026`（广州米其林指南 2026）：共保留 **84 家**（84/84 全覆盖）
- `sources` 含 `shizaiguangzhou_2025`（食在广州星级餐厅）：共保留 **76 家**（76/76 全覆盖）

> 共有 **106 家**门店属于「未达所属类目菜品数门槛，但因具有上述权威背书而被豁免保留」（在明细 CSV 的 `selection_reason` 列明确标记为 `authority_exemption(...)`）。

---

## 三、原型演示库空间分布与覆盖核验

### 1. 广州塔默认演示锚点（`23.10647, 113.32452`）半径覆盖
- **≤ 1 km**：**14 家**
- **≤ 3 km**（前端默认半径）：**171 家**
- **≤ 5 km**：**350 家**
- **≤ 10 km**：**871 家**
- **核心四区（天河 / 海珠 / 越秀 / 荔湾）**：**869 家**（占 72.2%）

### 2. 行政区分布
| 行政区 | 保留家数 | 占比 |
| :--- | :---: | :---: |
| 天河区 | 320 | 26.6% |
| 越秀区 | 225 | 18.7% |
| 海珠区 | 194 | 16.1% |
| 番禺区 | 134 | 11.1% |
| 荔湾区 | 130 | 10.8% |
| 白云区 | 127 | 10.5% |
| 黄埔区 | 58 | 4.8% |
| 从化区 | 6 | 0.5% |
| 花都区 | 4 | 0.3% |
| 南沙区 | 3 | 0.2% |
| 增城区 | 3 | 0.2% |

### 3. 关联与备注核验
- **已配实拍图标准菜覆盖**：26 个已配实拍图菜品 ID 中，无门店关联数 = **1**（缺失：['GZ_DISH_3402']）。
- **综合餐饮类茶饮说明**：`other_dining` 中包含 **24 家**菜单极长的连锁茶饮店（如沪上阿姨、茶理宜世等，因收录 50–99 款饮品达到 ≥10 道门槛而保留），后续如原型需要纯正餐视图可在前端或后端按品类进一步过滤。

### 4. 部分权威豁免门店示例（完整 106 家见 CSV 明细）
| 门店 ID | 门店名称 | 类目 | 菜品数 | 距广州塔 | 豁免原因 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `GZ_00019` | 东江渔村太和店 | 普通中餐 | 9 道 | 21.89 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00037` | 南海食街 | 普通中餐 | 8 道 | 54.79 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00021` | 中国元素中餐厅 | 普通中餐 | 7 道 | 3.52 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00109` | 朱仔记食府（江南大道） | 普通中餐 | 7 道 | 5.55 km | `authority_exemption(michelin_2026)` |
| `GZ_00101` | 新兴家喻酒家 | 普通中餐 | 7 道 | 6.06 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00046` | 啫八（海珠） | 普通中餐 | 7 道 | 7.14 km | `authority_exemption(michelin_2026)` |
| `GZ_00031` | 半岛豪苑酒家 | 普通中餐 | 7 道 | 33.92 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00163` | 禾味点曙光路店 | 普通中餐 | 7 道 | 34.2 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00132` | 海鲜街菜馆 | 普通中餐 | 6 道 | 7.56 km | `authority_exemption(michelin_2026)` |
| `GZ_00153` | 琇玥轩中餐厅 | 普通中餐 | 6 道 | 8.22 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00176` | 西关竹园（十八甫） | 普通中餐 | 6 道 | 8.6 km | `authority_exemption(michelin_2026)` |
| `GZ_00009` | 文记壹心鸡 | 普通中餐 | 6 道 | 9.08 km | `authority_exemption(michelin_2026)` |
| `GZ_00020` | 东江渔村龙洞店 | 普通中餐 | 6 道 | 10.76 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00160` | 碧水湾温泉荔香园酒家 | 普通中餐 | 6 道 | 77.11 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00122` | 汇兴源 | 普通中餐 | 5 道 | 6.88 km | `authority_exemption(michelin_2026)` |
| `GZ_00102` | 新文记饭庄（盘福路） | 普通中餐 | 5 道 | 7.97 km | `authority_exemption(michelin_2026)` |
| `GZ_00034` | 南国宴乐宫 | 普通中餐 | 5 道 | 8.32 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00166` | 聚味轩 | 普通中餐 | 5 道 | 8.98 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00123` | 汇华阁中餐厅2楼 | 普通中餐 | 5 道 | 17.26 km | `authority_exemption(shizaiguangzhou_2025)` |
| `GZ_00116` | 椰林海鲜码头从化店 | 普通中餐 | 5 道 | 58.18 km | `authority_exemption(shizaiguangzhou_2025)` |

---

## 四、后端切换说明（原型演示集 ↔ 全量 14,201 家）

在 `RBCC_Group10_Project/backend/catalogStore.cjs` 中：
- **默认模式（`prototype_demo`）**：自动加载本目录下的 `gz_venues_prototype_demo.jsonl`（1,204 家）与 `dish_to_prototype_demo_venues_index.json`。
- **切回全量模式（`complete_all`）**：启动服务前设置环境变量 `CATALOG_VENUE_SET=complete_all`（或 `USE_FULL_VENUE_CATALOG=1`），即可零代码修改切回全部 14,201 家门店。
