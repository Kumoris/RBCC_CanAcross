# Discover Guangzhou 推荐接入

[Results](../src/Results.tsx) 挂载 [Discover](../src/discover/Discover.tsx)，后者保存分类、口味、做法、临时忌口和排列状态。[DiscoverPage](../src/discover/DiscoverPage.tsx) 分开展示合格菜品和待核实菜品。家乡味道的地区、临时菜系和排序均不参与。

## 一次请求经过哪些步骤

1. 首页和餐厅详情通过 `useEligibility()` 读取同一份 `result` 与原始 `data`。页面无须再次调用 `matchRestaurants`。
2. [discoverInput(result, data)](../src/discover/adapter.ts) 调用 [recommendationInput](../src/matching/recommendation.ts)。仅保留整店和菜品均为 `MATCHED` 的记录。按 `JSON.stringify([restaurantId, dishId])` 从同一版目录补齐餐厅名、菜系、菜名和配料。错店或缺失关联的记录跳过。
3. [useDiscover](../src/discover/useDiscover.ts) 通过 `visibleInput` 应用当前页菜系和可选的 `filter`，只保留返回编号与原列表的交集。`pendingDishes` 独立读取待核实证据。两组分别经过 `filterDishes` 与 `applyExtras`。临时忌口只能缩小范围，已保存要求通过 Settings 修改。浏览或没有合格菜时不调用排序器。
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

## 筛选与排列

[当前实现](../src/discover/discoverFilters.ts) 已接入分类、口味、做法、熟悉口味和随机排列。熟悉口味沿用配料来源和广州经典菜的基础顺序。未保存口味或熟悉菜品、或主动选择尝鲜时，默认在本次合格池上运行 `shuffledOrder`。当前导入器要求菜品 ID 唯一，未来如允许跨店复用 ID，位置表也要使用复合编号。

需要增加筛选或接入新的排序器时，在 `Results` 中向 `<Discover … filter={filter} rank={rank} />` 传入对应函数即可。传入 `rank` 后优先采用其返回顺序，仍允许用户主动换一换。

若算法提供分数，可把原来的 `DishScore[]` 包一层。

```json
{ "scores": [{ "restaurantId": "saffron", "dishId": "saffron-greens", "score": 0.8 }] }
```

同一条记录也可直接回传顺序。

```json
{ "order": [{ "restaurantId": "saffron", "dishId": "saffron-greens" }] }
```

## 原始引擎 JSON 示例

[输入](examples/matching-input.json) 以独立的业务要求传入 `requiredCuisines`，调用时将其附加到 `profile.restaurantMatching`。这和首页临时勾选的菜系是两种输入。后者只过滤对应页面。

[完整核验输出](examples/matching-result.json) 中，虚构用户来自英国，要求印度菜、洁食认证和蛋奶素，声明芒果过敏。模拟的 Saffron Leaf 满足整店条件。`saffron-sago` 因 `ALLERGEN_MANGO` 排除，`saffron-greens` 通过。[基础候选快照](examples/recommendation-input.json) 展示补齐目录字段之前的格式。运行 `npm test -- src/matching/tests/examples.test.ts src/discover/adapter.test.ts` 可回放示例与接入边界。正式目录见 [餐厅数据规范](restaurant-data-contract.md)。
