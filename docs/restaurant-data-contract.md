# 餐厅数据交接规范

供广州门店调研和数据整理使用。每次交付一份 `Catalog`，包含 `restaurants`、`dishes`、`ingredients` 三个数组。可以从 Excel 三张表、数据库或 API 导出，在导入时转换为下列结构。代码依据见 [字段类型](../src/matching/types.ts)、[数据适配](../src/matching/catalog.ts) 和 [食材词表](../src/matching/ingredientRules.ts)。

## 先统一编号

每条记录都需要 `id`、`nameZh`、`nameEn` 三个非空字符串。每家分店独立编号，同一菜在不同门店使用独立菜品编号。编号在各自的数组内唯一，关联时区分大小写。建议用固定英文编号，不随译名改变。

- `dishes[].restaurantId` 指向一家门店。没拿到菜单时保留门店，暂不创建菜品。
- 菜品中的用油、汤底、酱料等都指向食材编号。复合食材的 `components` 可继续指向其他食材。
- 三类记录都可带 `mock` 布尔值。演示数据一律设置 `true`，并给英文店名加 `[Mock]`。真实资料和模拟资料分开导入，不能套用模拟认证、配方或厨房记录。

## 门店 Restaurant

除公共必填字段外，以下字段都可选。缺资料时省略字段或写明允许的未知值，不要填空字符串、`null`、中文“无”或未经核对的否定值。

| 字段 | 类型与允许值 | 采集说明 |
|---|---|---|
| `cuisineTags` | `string[]` | 填写完整菜系列表，如 `["indian", "cantonese"]`。空格和连字符会转成下划线，英文转为小写。用户指定多个菜系时，命中其一即可 |
| `cuisineCountries` | `string[]` | 用两位地区码，如 `["IN"]`。供主动浏览家乡风味使用，不代替菜系标签 |
| `cuisine`、`district`、`address`、`priceLevel`、`image` | 各为 `string` | 菜系显示名、行政区、门店地址、价格档位、图片路径。价格可沿用 ¥、¥¥、¥¥¥ |
| `addressVerified` | `boolean` | 仅在核对过本分店的完整中文 `address` 后填 `true`。详情页只对地址已核实、地址非空的真实门店提供复制和[高德地图搜索](https://lbs.amap.com/api/uri-api/guide/search/search?type=spa)。链接只带地址、城市和地图显示参数，不含用户画像或定位信息 |
| `openingHours`、`phone` | 各为 `string` | 营业时间和本分店联系电话。保留原始时段、区号和分机信息，缺失则不显示 |
| `venueDietType` | `regular`、`vegetarian`、`vegan`、`unknown` | 普通店、整店素食、整店纯素、未知。普通餐厅单独出售素菜仍填 `regular` |
| `evidence` | `string` | 可追溯的门店依据，如已脱敏调研记录编号及核实日期 |
| `certifications` | 对象，键为 `halal`、`kosher` | 分别提供各认证记录。无猪肉或素食菜单不能单独证明认证 |
| `halalCertified` | `boolean` | 仅兼容旧样例。优先使用 `certifications.halal`，缺少该项时旧值 `true` 转成 `verified`，`false` 或未填转成 `unknown` |
| `kitchenPractices.checks` | 键为操作编号，值为 `verified`、`not_met` 或 `unknown` | 如 `meat_dairy_separation` 表示肉奶分离。其他操作编号与调用方的 `requiredChecks` 对齐 |
| `kitchenPractices.crossContact` | 交叉接触对象 | 仅在核实适用于全店时填写，单道菜的专用操作写在菜品上 |

每份认证记录都需要 `status`。有依据表明该店持证填 `verified`，明确未获该认证填 `not_certified`，未查到有效资料填 `unknown`。可选的 `source`、`restaurantId`、`validFrom`、`validUntil` 都是字符串，分别保存来源、适用门店编号、有效期首日和末日。请保留能取得的所有依据。日期使用 `YYYY-MM-DD`，首尾均包含在有效期内。提供起止任一日期时，调用方也要传入核对日期 `asOf`。过期、未生效、日期无效、缺少所需核对日期或适用门店不符都会使该认证待核实。

## 菜品 Dish

除公共字段外，必填 `restaurantId: string`。其余字段按资料提供。

| 字段 | 类型与允许值 | 采集说明 |
|---|---|---|
| `ingredients` | `IngredientRef[]` | 明确列出的基本食材。尽量包括配菜、腌料、装饰和夹心 |
| `compoundIngredients`、`cookingOil`、`broth`、`sauces` | 各为 `IngredientRef[]` | 复合配料、烹调油、汤底、酱料。每项只需在一个适当字段登记 |
| `allergens`、`mayContain` | 各为 `IngredientRef[]` | 前者记录声明含有的过敏原，后者记录可能含有的配料。两种证据分开，保留可能含有的原因 |
| `ingredientStatus` | `complete`、`incomplete`、`unknown` | 配料信息已核实完整、已知有遗漏、尚未核实。菜单只写主料或未取得汤底配方时不能填完整 |
| `ingredientEvidence` | `string` | 配方说明、资料编号或缺漏说明 |
| `crossContact` | 交叉接触对象 | 分别核实备餐环境、器具、油锅 |
| `cookingMethods` | `string[]` | 例如 `["steam"]`。可供排序模块读取，不能由做法推定用油或共用器具情况 |
| `image`、`isGuangzhouClassic` | `string`、`boolean` | 图片路径、是否广州经典菜 |
| `price` | `string` | 可选的菜品标价，带币种和适用单位，如 `¥38/份`，不从门店价格档位估算 |
| `familiarComparisons` | `{ country: string, text: string }[]` | 可选的熟悉菜品介绍，供展示或排序使用 |

`IngredientRef` 可以直接写食材编号，也可以写成 `{"ingredientId":"peanut_oil","source":"merchant_confirmed"}`。对象中必填 `ingredientId`，可选字符串 `reason` 和 `source`。来源允许 `merchant_confirmed`（商家确认）、`brand_disclosed`（品牌披露）、`ai_inferred`（旧数据中的推测）。未证实的推测不能当作已核实的配方。

## 食材 Ingredient

| 字段 | 必填 | 类型与允许值 |
|---|---|---|
| `tags` | 是 | `string[]`，稳定的食材和类别标签。用 `peanut_oil` 标花生油、`dairy` 标乳制品、`crustacean` 标甲壳类。请检查类别是否齐全 |
| `aliases` | 否 | `string[]`，自定义输入可匹配的别名，如孜然的 `["jeera"]`。同一个别名避免分配给不同食材 |
| `components` | 否 | `string[]`，仅引用食材编号。未知成分不要用空数组冒充已核实，相关菜品标成 `incomplete` |

猪肉本身使用 `pork`，全部猪来源分组使用 `pork_origin`。猪油、猪骨汤、猪源明胶分开记录为 `lard`、`pork_bone_broth`、`pork_gelatin`。复合酱料要保留原始层级，例如 `house_xo → xo_sauce → dried_shrimp`，这样可追溯虾米位于哪一种调料中。

## 可独立导入的完整 JSON 示例

以下是虚构的单店、单菜、复合酱料例子，三张表的编号均可直接关联。使用核对日期 `2026-12-17` 时，选择犹太洁食认证可通过门店检查。若另选花生过敏，会在 `sesame_dressing → peanut_oil` 查到冲突。

```json
{
  "restaurants": [
    {
      "id": "mock-garden", "mock": true, "nameZh": "小园素坊", "nameEn": "[Mock] Garden Leaf",
      "cuisine": "Cantonese", "cuisineTags": ["cantonese"], "cuisineCountries": ["CN"],
      "district": "Liwan", "address": "模拟街 1 号", "priceLevel": "¥¥", "image": "/images/willow.webp",
      "venueDietType": "vegan", "evidence": "[Mock] Venue sheet G1",
      "certifications": {
        "halal": { "status": "unknown" },
        "kosher": {
          "status": "verified", "source": "[Mock] Certificate G1-K", "restaurantId": "mock-garden",
          "validFrom": "2026-01-01", "validUntil": "2026-12-31"
        }
      },
      "kitchenPractices": {
        "checks": { "meat_dairy_separation": "verified" },
        "crossContact": { "preparation": "clear", "utensils": "clear", "fryer": "clear" }
      }
    }
  ],
  "dishes": [
    {
      "id": "mock-greens", "restaurantId": "mock-garden", "mock": true,
      "nameZh": "芝麻拌青菜", "nameEn": "Sesame Greens", "image": "/images/bok-choy.webp",
      "ingredients": [{ "ingredientId": "bok_choy", "source": "merchant_confirmed" }],
      "sauces": ["sesame_dressing"], "allergens": ["sesame"], "mayContain": [],
      "ingredientStatus": "complete", "ingredientEvidence": "[Mock] Recipe G1-1",
      "cookingMethods": ["steam"]
    }
  ],
  "ingredients": [
    { "id": "bok_choy", "mock": true, "nameZh": "小白菜", "nameEn": "Bok choy", "tags": ["bok_choy"] },
    {
      "id": "sesame_dressing", "mock": true, "nameZh": "芝麻拌汁", "nameEn": "Sesame dressing",
      "tags": ["sesame_dressing"], "components": ["sesame", "peanut_oil"]
    },
    { "id": "sesame", "mock": true, "nameZh": "芝麻", "nameEn": "Sesame", "tags": ["sesame"] },
    { "id": "peanut_oil", "mock": true, "nameZh": "花生油", "nameEn": "Peanut oil", "tags": ["peanut_oil", "peanut"] }
  ]
}
```

## 交叉接触与资料缺失

交叉接触对象含三个可选键 `preparation`（备餐区）、`utensils`（器具）和 `fryer`（油锅），每项独立填写 `clear`（已核实风险控制）、`risk`（已知存在风险）或 `unknown`（未核实）。只要用户声明过敏，三项都要查。该版本记录的是整体操作情况，尚未按每种过敏原分开建模。

| 情况 | 引擎处理 |
|---|---|
| 任一层记录 `risk` | 对过敏用户排除该菜。菜品与厨房记录冲突时保留风险 |
| 菜品没填某项 | 查整店相应项。菜品明确填 `unknown` 或两层均缺失时需核实 |
| 用户所需的认证、整店类型、厨房检查或菜系列表缺失 | 门店待核实。填有菜系列表但没命中任一指定菜系则排除 |
| 未收录菜单 | 标记缺少菜单，一般待核实。整店有冲突时仍排除 |
| 基础食材表为空、配方标注不全或存在食材缺失、循环引用 | 相关菜品需核实，保留缺失或循环的路径。用户有配料限制时，未填配方完整度或基础食材没有分类也要核实 |
| 已列成分、复合配料或可能含有项与要求冲突 | 排除该菜。可能含有的原因会带 `possible: true`，与确定含有分开记录 |
| 所有收录菜品都有冲突 | 排除整店，区别于没有菜单 |

直接声明的 `allergens`、`mayContain` 也可以使用词表已知的类别编号，例如 `tree_nut`。能追溯到具体食材时优先提供食材记录。缺证据与冲突同时出现时，冲突优先。

## 正式数据到达后怎样替换

1. 按三张表整理真实门店资料。导入程序应先检查字段类型、枚举、唯一编号及关联。引擎可以合并完全相同的重复行，空编号或同编号的不同记录会报错。未关联当前门店集合的菜品会被跳过，因此交付完整目录前要先查漏。
2. 将转换结果作为独立的 `Catalog` 导出，保留 [模拟目录](../src/data/mock/index.ts) 供回归测试使用。在 [网页数据入口](../src/data/catalog.ts) 把 `catalog` 的值从 `mockCatalog` 换成正式目录，整批切换三张表。运行时替换目录应传新对象或递增 `EligibilityProvider.dataVersion`。菜品和门店以 `restaurantId + dishId` 关联。带日期的证书还需在调用时传入核对日期。
3. 用下方调用方式复查有菜单、缺菜单、缺证、明确冲突等情况。用户画像里的 `basicInfo.country` 只影响主动浏览家乡味道时的地区范围。硬性菜系限制独立读取 `restaurantMatching.requiredCuisines`，不从国籍、`cuisineCountries` 或喜好推断。两个标签各自的临时菜系筛选不写入这个字段。
4. 运行 `npm test` 和 `npm run build`。在 Settings 修改要求后，分别打开两个首页标签，核实没有跨门店引用、模拟证据或失效证书进入匹配列表。

```ts
import { matchRestaurants, type Catalog, type MatchingProfile } from './matching'

function inspect(profile: MatchingProfile, catalog: Catalog, asOf: string) {
  const { restaurants, dishes, ingredients } = catalog
  return matchRestaurants(profile, restaurants, dishes, ingredients, { asOf })
}
```
