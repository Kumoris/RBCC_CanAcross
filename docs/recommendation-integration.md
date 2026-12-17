# 餐厅匹配引擎的可选排序接口

首页的两个业务模块共享 DiningProfile 2.0.0。探索广州从 `src/discover/` 直接读取菜品目录，使用 `junyi/food_recommendation` 的菜品筛选与排序。家乡味道从 `src/lib/guide.ts` 调用餐厅匹配引擎。下文记录匹配引擎内部可选的排序接口。

排序同学只需要实现一个函数，接收 `RecommendationInput`，返回 `DishScore[]`。匹配模块负责筛出可以排序的菜品，并在收到分数时重新按最新候选编号核对。外部排序不需要读取完整画像、原始答案或后端文件。

## 最简调用

示例从 `src/` 下的 TypeScript 文件调用，导入路径可按所在目录调整。`rank` 由推荐同学提供。联调时可直接传 `() => []`，保留基础顺序。

```ts
import { matchRestaurants, recommendationInput, applyScores,
  type RecommendationInput, type DishScore, type MatchingProfile } from './matching'
import { mockCatalog } from './data/mock'

export function recommend(profile: MatchingProfile, asOf: string,
  rank: (input: RecommendationInput) => DishScore[]) {
  const { restaurants, dishes, ingredients } = mockCatalog
  const result = matchRestaurants(profile, restaurants, dishes, ingredients, { asOf })
  const input = recommendationInput(result)
  const scores = input.candidates.length ? rank(input) : []
  return applyScores(result, scores)
}
```

[类型定义](../src/matching/types.ts) 和 [排序接口](../src/matching/recommendation.ts) 从 [统一入口](../src/matching/index.ts) 导出。参与排序的条目都来自已通过整店和菜品核对的交集。

| 参数或返回值 | 含义 |
|---|---|
| `MatchingProfile` | DiningProfile 2.0.0，允许在 `restaurantMatching` 临时附加 `requiredCuisines?: string[]` 和 `requiredChecks?: string[]`。旧画像不用迁移 |
| `asOf` | 检查认证有效期的日期，格式为 YYYY-MM-DD。网页传入广州日期 |
| `MatchingResult` | 完整核对结果。包括 `criteria`、三组餐厅与 `summary`。仅供筛选层及结果展示使用 |
| `RecommendationInput.preferences` | `modes`、`flavors`、`familiar` 字符串数组及 `explore` 布尔值。中英文界面保存相同选项值。自填熟悉菜品保留用户原文 |
| `RecommendationInput.candidates[]` | 包含 `restaurantId`、`dishId`、`dish`、`status: 'MATCHED'` 和 `matchedRules`。菜品含双语名称，以及可选图片、Mock 标记、熟悉菜品对照、烹调方式和广州经典菜标记 |
| `matchedRules[]` | 命中编号、类型、状态、双语解释、可用的证据来源。可能体现饮食要求，原型仅在项目内使用 |
| `DishScore[]` | 每条只返回餐厅编号、菜品编号和有限数值 `score`，按分数从高到低排。未评分项排在已评分项后，相同分数维持原顺序 |

## 可独立回放的示例

[完整输入 JSON](examples/matching-input.json) 包含虚构的 `profile`、本次筛选的 `requiredCuisines` 以及只含一店两菜的 `catalog`。将 `requiredCuisines` 合并到 `profile.restaurantMatching` 后调用匹配。这个临时字段不会被 v2 画像存储接口保存。

1. [完整匹配输出](examples/matching-result.json) 中，用户来自英国，指定印度菜、犹太洁食认证和蛋奶素，并声明芒果过敏。Saffron Leaf 为模拟整店纯素，认证和厨房记录满足这些条件。`saffron-sago` 因 `ALLERGEN_MANGO` 排除。`saffron-greens` 通过。
2. [排序模块实际收到的 JSON](examples/recommendation-input.json) 只有一条候选。口味保留清淡、酥脆及尝鲜意愿，熟悉食物为印度咖喱角。下面是可供模拟排序器返回的分数，数值只用于说明格式。

```json
[
  { "restaurantId": "saffron", "dishId": "saffron-greens", "score": 0.8 }
]
```

3. 执行 `npm test -- src/matching/tests/examples.test.ts`。测试解析 v2 文档，对比完整输出和排序输入，并验证换成 14 家模拟门店后仍然只发送这一道菜。

## 排序边界

- 每次修改 Settings、切换演示用户或更改菜系时都需要重新获取候选。异步排序返回时请丢弃过时响应，调用 `applyScores` 时使用**当前**的 `MatchingResult`。
- `recommendationInput` 返回独立副本。`applyScores` 遍历当前候选，按 `restaurantId + dishId` 查分。不存在、跨店错配、待核实或已排除的编号没有插入入口。非有限数值忽略，重复编号按最后一个有效值处理。
- 画像全部跳过或仅提交口味时，未核对菜单可供普通浏览，个性化候选为空。若只有待核实项，显示需要补齐的依据。不要通过换菜系、降级整店要求或返回其他菜补足数量。
- 真实数据端提供完整 `Catalog`。数据核对与替换步骤见 [数据交接规范](restaurant-data-contract.md)。本轮没有开发跨文化相似度模型、远程排序 API 或额外账号系统。
