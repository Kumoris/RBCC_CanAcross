# Discover Guangzhou 推荐接入

[DiscoverPage](../src/discover/DiscoverPage.tsx) 已能独立展示合格菜品和待核实菜品。接入点在 [Results](../src/Results.tsx) 渲染它的位置。由 Discover 自己保存分类、口味、做法和排列状态，传入可选的 `filter` 和 `rank`。不传时沿用配料来源、广州经典菜和原有同序处理方式。家乡味道的地区、临时菜系和排序均不参与。

## 一次请求经过哪些步骤

1. 首页和餐厅详情通过 `useEligibility()` 读取同一份 `result` 与原始 `data`。页面无须再次调用 `matchRestaurants`。
2. [discoverInput(result, data)](../src/discover/adapter.ts) 调用 [recommendationInput](../src/matching/recommendation.ts)。仅保留整店和菜品均为 `MATCHED` 的记录。按 `JSON.stringify([restaurantId, dishId])` 从同一版目录补齐餐厅名、菜系、菜名和配料。错店或缺失关联的记录跳过。
3. [useDiscover](../src/discover/useDiscover.ts) 先通过 `visibleInput` 应用当前页菜系，再把候选副本交给 `filter`，只接受返回编号与当前列表的交集。`pendingDishes` 独立读取待核实证据。浏览或没有合格菜时不调用排序器。
4. [ranking.ts](../src/discover/ranking.ts) 支持同步和异步。排序器只收到可见集合的副本和口味偏好。用户、数据、日期、偏好、筛选或排序请求变化后旧响应失效。回传的编号必须同时在本次可见集合和当前核验结果中。失败时保留本次合格可见集合的基础顺序。
5. `applyScores` 会附加未评分的合格菜品。页面再检查可见范围，缺少评分或位置的可见菜品保持原有相对顺序。跨店、未知、重复编号和非有限分数不能增加候选。空集合不补齐。

## 可直接使用的签名

| 函数或字段 | 输入和返回 |
|---|---|
| `DiscoverFilter` | `(candidates: DiscoverCandidate[]) => readonly DishKey[]`。只缩小可见集合。可以原样返回筛选后的候选数组 |
| `Ranker` | `(input: DiscoverInput) => Ranking \| Promise<Ranking>` |
| `input.preferences` | `modes`、`flavors`、`familiar` 字符串数组及 `explore` 布尔值。传给旧模式选择器时可分别将后三项映射到 `likes`、`familiarDishIds`、`exploreNewFood`。熟悉食物保存的是标签或原文，不能当作数据库编号查询 |
| `input.candidates[]` | `restaurantId`、`dishId`、`dish`、`restaurant`、`confidence?`、`status` 和 `matchedRules`。不含姓名、头像、整份问卷或浏览器存储文档 |
| `dish` | `id`、`restaurantId`、中英文名称、可选图片、对照文案、经典菜标记与烹饪方式。`ingredients` 等引用统一为对象数组，字符串转成 `{ingredientId}`，缺字段提供空数组，来源仍可缺失 |
| `DishKey` | `{ restaurantId: string, dishId: string }`。两者共同确定一行 |
| `Ranking` | `{ order: readonly DishKey[] }` 或 `{ scores: readonly DishScore[] }`。`DishScore` 在复合编号上加有限数值 `score`，分数从高到低，同编号取最后一个有效值 |

内部展示的命中证据可能反映饮食需求，用户自填的熟悉食物也可能包含私人文字。原型只在本地处理。不要发送完整画像、证据或日志到外部服务。

## 如何接现有筛选与排列

以下是从 `src/` 调用的 TypeScript 示例。`filterDishes`、`orderDishes`、`filters` 和 `ordering` 由推荐模块提供。在 React 中让回调随各自的状态更新，可用 `useCallback` 稳定引用。

```ts
import type { DiscoverFilter } from './discover/adapter'
import type { Ranker } from './discover/ranking'

const filter: DiscoverFilter = rows => filterDishes(rows, filters)
const rank: Ranker = ({ candidates }) => ({
  order: orderDishes(candidates, ordering).map(({ restaurantId, dishId }) =>
    ({ restaurantId, dishId })),
})
```

把这两个函数传给 `<DiscoverPage … filter={filter} rank={rank} />` 即可。`orderDishes` 可以继续使用位置表。`shuffledOrder` 只能在本次合格池上运行。当前导入器要求菜品 ID 唯一，未来如允许跨店复用 ID，位置表也要使用复合编号。无需为了接入改写推荐权重。

若算法提供分数，可把原来的 `DishScore[]` 包一层。

```json
{ "scores": [{ "restaurantId": "saffron", "dishId": "saffron-greens", "score": 0.8 }] }
```

同一条记录也可直接回传顺序。

```json
{ "order": [{ "restaurantId": "saffron", "dishId": "saffron-greens" }] }
```

## 推荐分支 9000f89 的最小改动

交付前核对到 `main` 已更新为 `62e256d`。该版本把 `src/DiscoverFilters.tsx` 迁到 `src/discover/FilterBar.tsx`，把 `src/lib/discoverFilters.ts` 迁到 `src/discover/discoverFilters.ts`。若从新主线集成，沿用迁移后的组件和 `MatchingUser`。在 `src/discover/Discover.tsx` 把旧 `discover({ ...user, ...needs })` 全库查询替换为共用候选，保留原筛选状态和排列函数。下列类型调整同样适用，导入路径按所在目录调整。无需同时维护两份筛选器。

旧 `DishPick = ReturnType<typeof discover>[number]` 要求完整的旧展示字段，并且没有顶层复合编号。直接传入新候选会触发 `TS2345` 和 `TS2339`。仅需将筛选器依赖限定在实际读取的字段，保留传入记录的具体类型。以下签名在隔离副本中通过了旧测试和新候选接线测试。函数体保持原样。

```ts
import type { DiscoverCandidate } from '../discover/adapter'
type Dish = Pick<DiscoverCandidate['dish'], 'id' | 'nameEn' | 'familiarComparisons' | 'ingredients'>
type DishPick = { dish: Dish }
declare function filterDishes<T extends DishPick>(eligible: T[], filters: Filters): T[]
declare function orderDishes<T extends DishPick>(filtered: T[], ordering: Ordering): T[]
```

- `DiscoverFilters`、`dimensions`、`toggleFilter`、`defaultMode`、`shuffledOrder` 及已有文案和排序策略可保留。选项可用性应从本次候选计算。原组件里的 `dishes.some(matches)` 使用旧全库，可能显示空选项。
- `savedNeeds(result, templates)` 提供与 `profileNeeds` 所需字段兼容的只读显示数据，并补充认证、整店类型和厨房要求。只传已知的演示模板。个人用户的要求来自有效画像。`requireHalalMeat` 仅兼容旧显示字段，界面需明确当前硬性条件是门店认证，不能将其解释为只查肉类。
- 推荐同学需把“暂停已保存要求”改成只读说明或 Settings 入口。临时增加限制只能对候选求子集。原来的 `discover(user)`、`profileNeeds(user)` 与 `matchDish` 可以服务旧版测试，不能通过它们重新查全库或恢复被挡住的菜品。
- 当前工作区没有引入队友的筛选组件和完整推荐功能。组合验证范围见 [共享核验记录](shared-eligibility.md)。

## 原始引擎 JSON 示例

[输入](examples/matching-input.json) 以独立的业务要求传入 `requiredCuisines`，调用时将其附加到 `profile.restaurantMatching`。这和首页临时勾选的菜系是两种输入。后者只过滤对应页面。

[完整核验输出](examples/matching-result.json) 中，虚构用户来自英国，要求印度菜、洁食认证和蛋奶素，声明芒果过敏。模拟的 Saffron Leaf 满足整店条件。`saffron-sago` 因 `ALLERGEN_MANGO` 排除，`saffron-greens` 通过。[基础候选快照](examples/recommendation-input.json) 展示补齐目录字段之前的格式。运行 `npm test -- src/matching/tests/examples.test.ts src/discover/adapter.test.ts` 可回放示例与接入边界。正式目录见 [餐厅数据规范](restaurant-data-contract.md)。
