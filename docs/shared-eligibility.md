# 两页共用饮食核验 · 开发与交接记录

2026-12-17 在 `matching` 上整合 `main` 的 `62e256d`，保留内置问卷、设置回填、首页和探索广州的筛选及排列控件。已保存的饮食要求在探索广州只读，可前往 Settings 修改。以下验证使用虚构餐厅、菜单与画像。

## 数据流和职责

`useProfile()` 读取 DiningProfile 2.0.0。`effectiveProfile` 为个人用户保留完整文档，为四位演示用户各自生成预设。`myPersona` 只控制头像等展示内容。应用按需读取广州日期、有效要求和目录，经 `checkEligibility → matchRestaurants` 得到三组门店及其菜品、规则和配料路径。

| 模块 | 自己负责的状态 | 核验边界 |
|---|---|---|
| 公共核验 | 有效用户、饮食条件、完成状态、目录版本、广州核对日期 | 门店认证、整店类型、厨房操作、复合配料、过敏原、可能含有项与交叉接触。国家、国籍和信仰身份不生成限制 |
| 家乡味道 | 家乡地区、多选菜系、门店排序、状态分组、详情返回位置 | 以门店为单位筛选。既有约束不变。详情按编号查全部状态，包含待核实和被排除的原因 |
| 探索广州 | 该标签的菜系、候选子集和回传顺序 | 只允许整店、菜品均通过的候选进入推荐。按门店与菜品两个编号复核。待核实独立展示，已排除的记录不送给排序器 |
| 设置、引导与饮食卡 | 原有读写、导入与双语展示 | 设置与独立卡片不触发整库核验。餐厅和菜品沟通卡复用详情中的证据 |

会话只在当前 React 应用实例里保留最近一组核验。更换用户、饮食条件、目录引用或版本、广州日期会让下次读取触发新核验。仅改口味会生成新推荐输入并保留核验分组。浏览器整页刷新会新建会话。切换用户清空临时筛选，临时选择不写入存储或 URL。

## 接口迁移

| 原调用 | 本轮接入点 | 兼容方式 |
|---|---|---|
| `recommendationsFor(user, personal, { cuisines, data, asOf })` | 应用调用 `effectiveProfile(user, personal)`，页面调用 `useEligibility()`。独立测试调用 `checkEligibility(profile, { data, asOf })` | 旧函数已移除。临时菜系只交给相应页面，显式业务条件 `requiredCuisines` 保留 |
| `lib/guide.catalog` | `data/catalog.catalog` | 同一份三表目录，连同详情食材名称的引用一起迁移 |
| `lib/guide.tasteOfHome(result, country, pending?)` | `taste-of-home/restaurantResults.tasteOfHome(result, country, pending?, cuisines?)` | 前三个参数语义保持，地区与临时菜系筛选后再按符合数降序、待核实数升序排列 |
| `lib/guide.discover(result, pending?)` | `discover/adapter.discoverInput(result, data)` 与 `pendingDishes(result)` | 应用页面只使用公共结论。保留旧 `discover(user: User)`、`users`、`dishes`、`restaurants` 供旧调用和推荐分支使用，避免同名双签名 |
| `lib/matching.matchDish(dish, user, restaurant)` | 参数和返回类型不变 | 继续复用原有复合配料遍历。可以兼容推荐分支新增的 `MatchingUser` |
| `matchRestaurants(..., { asOf })` | 额外可选 `order: 'catalog' \| 'counts'` | 独立调用保持原有菜单数量排序。共享页面请求目录顺序，再分别决定各自最终顺序 |
| `applyScores(result, scores)` | `Discover` 的可选 `filter`、`rank` 及 `applyRanking(result, visible, ranking)` | 原函数继续可用。适配层仅保留当前可见条目，拒绝过时响应和错误编号 |

[推荐接入示例](recommendation-integration.md) 包含类型收窄方法、候选字段、分数和有序编号两种回传格式。正式数据替换见 [目录规范](restaurant-data-contract.md)。

## 自动化和浏览器复测

| 版本 | Vitest | TypeScript 和 Vite |
|---|---|---|
| `5833389` 开始时 | 10 个文件，131 项通过 | 通过 |
| 途中初步拆页 | 132 项通过 | 通过 |
| 本地共用核验 | 12 个文件，152 项通过 | 通过 |
| 整合 `main` 后 | 14 个文件，176 项通过 | 通过 |

运行 `npm test` 和 `npm run build`。重点用例在 [eligibility.test.tsx](../src/eligibility/eligibility.test.tsx) 和 [adapter.test.ts](../src/discover/adapter.test.ts)。前者监测公共入口和真实引擎，后者按复合编号核对状态和证据。单元测试还覆盖过期、未知和错店认证、整店素食与纯素、复合酱料、交叉接触、缺失食材、错误编号、重复记录、非有限分数、空候选和迟到响应。

[浏览器脚本](../scripts/check-eligibility.mjs) 通过独立的 Vite 开发实例，在真实模块中分别统计两个入口的调用。脚本创建临时 `PROFILE_FILE` 和全新浏览器上下文，结束时清理本次临时画像。保留 React StrictMode。计数只在测试服务中启用。使用 Node.js 22.23.1、Playwright 1.62.1 和 Chrome 159.0.8154.59。项目的常规构建无需 Playwright。

已有 Chrome 的 macOS 环境可以按以下命令复测。若已有可用的 Playwright，可直接运行最后一条并使用相应的 `NODE_PATH`。问卷随仓库提供。

```sh
tools_dir="$(mktemp -d)"
npm install --prefix "$tools_dir" playwright@1.62.1
NODE_PATH="$tools_dir/node_modules" CHROME_CHANNEL=chrome SCREENSHOT_DIR=preview.local/merge node scripts/check-eligibility.mjs
```

### React StrictMode 下每个动作新增的调用

下表按每次操作计数，两个入口都在同一调用链内。脚本共记录 33 组动作。刷新和每次直接访问会启动新文档。

| 浏览器实测操作 | checkEligibility | matchRestaurants |
|---|---:|---:|
| 首次打开 Discover，或单独刷新一次 | 1 | 1 |
| 两个标签切换，各选不同菜系，切到待核实分组 | 0 | 0 |
| 由列表进入详情，切换菜单、语言，开关餐厅卡与菜品卡 | 0 | 0 |
| 在 Settings 加入花生过敏 | 0 | 0 |
| 带新过敏要求返回详情 | 1 | 1 |
| 仅将口味改成清淡并返回，或用测试排序器重排子集 | 0 | 0 |
| 分别切换至 Amir、Maya、Alex、Linh，再切回个人用户 | 每次 1 | 每次 1 |
| 直达 Settings、搜索、独立饮食卡或打开新手引导 | 0 | 0 |
| 初次完成问卷并打开首页 | 1 | 1 |
| 在 Settings 回填、取消和保存问卷，或在 Discover 中筛选和换一换 | 0 | 0 |
| 直达详情、未知门店或刷新详情 | 每次 1 | 每次 1 |
| 由详情使用页面返回或浏览器后退 | 0 | 0 |

### 页面核对

- 虚构用户选择马来西亚地区并要求清真认证，Palm & Spice 有 2 道符合。加花生过敏后只剩姜汁豆花。豉油鸡因花生油排除，双语沟通卡同步展示。Discover 保留姜汁豆花和 Saffron Leaf 两道印度菜，正式候选共 3 道。家乡味道筛选马来西亚菜不会影响这 3 道。
- 在页面实际筛选栏选择姜味后只剩 1 道，选择小吃后剩 2 道，换一换只改变顺序。测试另外注入逆序函数，并故意回传已排除的豉油鸡。页面未放行，改单页筛选后未评分菜没有重新出现。
- 未填写、仅选口味、明确无限制和具体限制均按原语义显示。切换演示用户前后核对了个人画像文件。直达、刷新、缺菜单、整店冲突、未知编号均有相应提示。页面返回、浏览器后退和刷新后返回均恢复家乡味道、3 项临时菜系、待核实分组、焦点与滚动位置，位置偏差小于 2 像素。
- 在 390 × 844、430 × 932、1440 × 900 三种视口分别查看中英文的两个列表和餐厅详情，另查看豉油鸡冲突与沟通卡。检查视口宽度及滚到底部后最后一张卡和详情操作区与底栏的位置。已测场景未见横向溢出、底栏遮挡或跨页样式干扰。截图和调用记录只留在忽略目录。

## 历史记录 · 整合前的合并预检

以下保留 `67aac2f` 时的冲突定位和临时试接过程。与 `main` 重叠的 8 个文件、18 处冲突已在 `matching` 处理，实际整合版本的验证结果见上表。

### 目标为 junyi/food_recommendation

核对的远端提交为 [matching · 5833389](https://github.com/Kumoris/RBCC_Group10_Project/commit/5833389e9acd9303c970f09732118b9fab0259db) 和 [junyi/food_recommendation · 9000f89](https://github.com/Kumoris/RBCC_Group10_Project/commit/9000f89700a50ce9f65b55683a0d9d45b230115c)。共同祖先为 `1d4cb5e`。按此固定基准对照重构前、途中和交付工作区。清单纳入未提交、未跟踪且未忽略的文件。双方没有额外同路径新增、删除或重命名冲突。

| 共同修改文件 | 远端基线 | 途中拆分 | 本地交付 | 集成注意事项 |
|---|---:|---:|---:|---|
| `src/main.tsx` | 4 | 3 | 3 | 需人工处理下列三段 |
| `src/lib/guide.ts` | 2 | 2 | 0 | 自动合成后保留旧导出和 `MatchingUser`。禁止用旧单菜查询生成正式推荐 |
| `src/lib/matching.ts` | 1 | 0 | 0 | 自动合成后保留复合配料遍历和 `requireHalalMeat` 参数 |
| `src/styles.css` | 1 | 0 | 0 | 公共布局留在原处，各页样式有独立根类 |
| 文件数 / 冲突块数 | 4 / 8 | 2 / 5 | 1 / 3 | 仅指文件级文本比较 |

1. **导入区**保留共用会话、路由和首页组件。推荐筛选器和排列函数移到 Discover 的组件内导入，移除旧 `tasteOfHome` 导入。
2. **首页组件区**把对方 `Home` 中的 Discover 控件、筛选状态和排列方法接到 `DiscoverPage`。使用当前页面的 `filter` 和 `rank`，避免再挂一套 `DishCard`、`RestaurantCard` 和家乡味道列表。
3. **路由区**保留 `EligibilityProvider`、`Results`、详情、Settings 和饮食卡路由。两个标签按各自页面展示，Discover 不依赖 `restaurantView`。

预检针对每个共同修改文件把三份内容写入临时目录，使用 `git merge-file -p "$ours" "$base" "$incoming"`。第一份取基线提交或本地实际内容，后两份通过 `git show` 取得。交叉检查命令退出码与冲突标记数量。另用 `git diff -M --name-status` 和 `git ls-files --others --exclude-standard` 比对路径。未在工作区运行 Git 合并。

### 额外核对 12 月 17 日更新的 main

开始时远端主线为 `1d4cb5e`。交付前主线通过 [PR #3](https://github.com/Kumoris/RBCC_Group10_Project/pull/3) 更新到 [62e256d](https://github.com/Kumoris/RBCC_Group10_Project/commit/62e256d96052a3de66f4a5835ef17c279637ae3e)。它与 `matching` 的共同祖先为 `1fd406c`，三个分支的共同祖先仍为 `1d4cb5e`。主线已接入另一版引导和独立 Discover，必须单独比较。

| 与新 main 共同修改的文件 | 5833389 | 本地交付 | 人工核对内容 |
|---|---:|---:|---|
| `src/main.tsx` | 5 | 5 | 首页、编辑引导状态、按需核验、新手引导和路由。保留主线可回填引导与本地饮食卡 |
| `src/profile/Settings.tsx` | 1 | 1 | 两侧的 `editGuide` 与 `fromCard` 入口 |
| `src/Results.tsx` | 0 | 1 | 两页入口与临时筛选，避免重复挂载 |
| `src/lib/guide.ts` | 0 | 2 | 数据导入、旧单菜导出和分离后的核验入口 |
| `src/lib/matching.test.ts` | 0 | 3 | 旧导入、合格集合和四个演示用户断言 |
| `src/matching/tests/engine.test.ts` | 0 | 3 | 导入、门店与菜品断言、未填写时的待核实范围 |
| `src/profile/profile.test.ts` | 0 | 0 | 自动合成后需保留引导回填和画像隔离测试 |
| `docs/matching-engine.md` | 0 | 1 | 两页数据流图。同步核对主线自动带入的旧说明 |
| `docs/recommendation-integration.md` | 0 | 2 | 候选来源、旧接口和接入方式 |
| 文件数 / 冲突块数 | 2 / 6 | 8 / 18 | 本轮与主线改动重叠增加，不能直接套用推荐分支的数字 |

主线已有 `src/discover/discover.css`。本地新增页面样式命名为 `discover-page.css`，没有同路径新增冲突。主线的 `src/discover/Discover.tsx` 使用 `discoverUser → discover` 查询旧目录，合入时需让 `FilterBar` 及排序函数消费公共核验后的候选。保留主线已有的引导和设置改进。

### 类型、组合构建和联调范围

两次试接分别使用可丢弃的独立目录、虚构画像和本地应用外壳。第一次加入推荐分支新增的三个文件和三份无冲突的文本预检结果。第二次只取更新后的主线 Discover 目录。通过临时 React 组件挂载实际筛选栏和排序函数，已保存要求设为只读。没有把临时接线或对方的筛选器写进本地开发代码。

| 核对 | 推荐分支 9000f89 | 主线 62e256d 的 Discover 模块 |
|---|---|---|
| 直接把新候选传入旧签名 | `TS2345`、`TS2339` | 同样不兼容 |
| 只收窄旧菜品类型并让筛选、排序保留输入泛型 | `tsc --noEmit` 通过 | `tsc --noEmit` 通过 |
| 临时接线后的测试与构建 | 14 个文件，173 项通过，构建通过 | 15 个文件，175 项通过，构建通过 |
| Chrome 操作实际控件 | 通过 | 通过 |

两次 Chrome 试接都验证了姜味剩 1 道、小吃剩 2 道、蒸制为空、清除筛选、Surprise Me、Shuffle 和切回 Familiar Flavours。改变顺序不会增加候选。只读过敏项未被取消，个人文件和家乡味道的 1 道符合菜品保持不变。Familiar Flavours 验证的是恢复基础顺序。组合测试数量含两个临时接线用例，不能与本地 152 项相加。

以上为当时的局部组件联调。正式相似度模型和真实餐厅数据不在验证范围内。

## 首次拆分的文件清单

下表路径以仓库根目录为基准。临时验证材料、截图、构建输出和真实用户数据不在清单中。

| 类别 | 新增文件 |
|---|---|
| 共享与目录 | `src/CuisineFilter.tsx`、`src/ResultList.tsx`、`src/data/catalog.ts` |
| `src/eligibility/` | `EligibilityProvider.tsx`、`check.ts`、`selector.ts`、`eligibility.test.tsx` |
| `src/taste-of-home/` | `TasteOfHomePage.tsx`、`RestaurantCard.tsx`、`RestaurantPage.tsx`、`restaurantResults.ts`、`taste-of-home.css` |
| `src/discover/` | `DiscoverPage.tsx`、`adapter.ts`、`useDiscover.ts`、`ranking.ts`、`discover-page.css`、`adapter.test.ts` |
| 验收与说明 | `scripts/check-eligibility.mjs`、`docs/shared-eligibility.md` |

| 类别 | 修改文件 |
|---|---|
| 首页和布局 | `src/main.tsx`、`src/Results.tsx`、`src/styles.css` |
| 原单菜兼容和引擎 | `src/lib/guide.ts`、`src/lib/matching.ts`、`src/matching/matchingEngine.ts` |
| 画像与餐厅 | `src/profile/persona.ts`、`src/profile/Settings.tsx`、`src/restaurant/MenuItemDetails.tsx`、`src/restaurant/navigation.ts`、`src/restaurant/restaurant.css` |
| 原有测试 | `src/lib/matching.test.ts`、`src/matching/tests/engine.test.ts`、`src/matching/tests/examples.test.ts`、`src/profile/profile.test.ts`、`src/restaurant/tests/restaurant.test.tsx`、`src/dietary-card/tests/context.test.tsx` |
| 文档 | `README.md`、`docs/matching-engine.md`、`docs/recommendation-integration.md`、`docs/restaurant-data-contract.md`、`docs/matching-test-report.md`、`docs/dietary-card.md` |

## 给推荐同学

现有分类、口味、做法和 Shuffle 已接入共用核验结果。要试新的排序方法，可以在 `Results` 里给 `Discover` 传入 `rank`，按 `{ order: [{ restaurantId, dishId }] }` 回传顺序。具体字段见[接入示例](recommendation-integration.md)。
