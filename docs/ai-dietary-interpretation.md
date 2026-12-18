# CanAcross 自定义饮食要求解析与双语翻译

## 1. 用户可以做什么

在新手引导的「饮食与宗教」或「食物过敏」中点「更多」，再点「其他」，输入并添加中文、英文或混合文字。在「设置」中可以直接编辑同一份自定义文字。可以直接手动保存，也可以点「AI 智能识别」生成双语草稿。**识别、确认、保存是三个不同动作。**

1. 识别后，逐条对照原文核对食材、类别和译文。可删除错误条目、修改分类或标准标签、编辑中英文表达。更换标签会重新生成对应表述，单独编辑译文不更换匹配条件。
2. 如有追问，选择范围或「暂不确定」。含过敏项时还需勾选过敏原确认框。确认后返回当前表单。
3. 在设置中保存修改，或完成引导并进入应用，才会更新个人画像。取消识别或放弃未保存的修改不会提交模型草稿。

例如，“我对花生过敏，请少放盐”中，花生需要参与配料核对，少盐只需告诉店员。即使两条要求出现在同一句话里，它们对筛选的影响也不同。

## 2. 系统架构

```mermaid
flowchart TD
  A[新手引导或设置中的自定义文字] --> B{用户选择}
  B -->|手动填写| H[原有手动选项与自定义原文]
  B -->|主动识别| C[Node 解析接口]
  C --> D[DeepSeek 一次提取与翻译]
  D --> E[服务端校验结构、原文和标准 ID]
  E -->|通过| F[浏览器复核、编辑与本地追问]
  C -->|服务不可用| H
  E -->|失败| H
  F -->|用户确认| G[表单中的已确认要求]
  G --> I[保存 DiningProfile 2.0.0]
  H --> I
  I --> J[本地规则引擎与共享饮食核验]
  I --> K[广州目录 API 与门店、菜品规则]
  J --> L[Taste of Home 列表与详情]
  K --> L
  I --> M[双语饮食沟通卡]
  L -->|餐厅或菜品的核实问题| M
```

[客户端](../src/ai/dietaryClient.ts)只请求本站接口。模型负责提取语义和双语表达，程序负责校验，用户决定保留哪些要求。门店与菜品的状态由现有规则计算。打开列表、详情或饮食卡均无需等待模型。

## 3. 开发环境与服务配置

使用 Node.js 22.12 或更高版本。在项目根目录执行以下命令。已有 `.env.local` 时保留原文件，仅补充缺少的配置。

```sh
npm ci
cp -n .env.example .env.local
```

参照 [配置样例](../.env.example)，在本机项目根目录的 `.env.local` 中填写。以下示例故意将密钥留空。

```dotenv
AI_API_KEY=
AI_ENABLED=true
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-flash
AI_TIMEOUT_MS=15000
```

- 只在服务端设置密钥。可从 [DeepSeek 开放平台](https://platform.deepseek.com/)申请。若 `AI_API_KEY` 为空，后端也接受 `DEEPSEEK_API_KEY`。不要给密钥加 `VITE_` 前缀，勿将密钥写入前端代码、截图、测试数据或 Git。
- 同名变量依次以进程环境、`.env.local`、`.env` 为准。修改后重启服务。设为 `AI_ENABLED=false` 可关闭远程识别。未启用或无密钥时仍可手动填写。
- 切换模型时修改 `AI_MODEL`。默认使用 DeepSeek 的 `deepseek-flash`，请求关闭思考模式。若切换服务地址，仅使用可信且支持 Chat Completions 和 JSON 模式的 HTTPS 服务。后端自动追加 `/chat/completions`。本机回环 HTTP 仅用于模拟测试，请配合虚构密钥。
- 运行 `npm run dev` 启动开发环境。运行 `npm run build` 和 `npm run preview` 检查生产构建。两个入口都通过 [Vite 的本地代理](../backend/demo.mjs)访问 `/api/v1`。若设置 `PROFILE_API_URL` 指向独立后端，密钥也应配置在该后端进程。详见 [后端运行说明](../backend/README.md)。

接口参数可对照 [DeepSeek 模型与地址](https://api-docs.deepseek.com/)、[Chat Completions 请求格式](https://api-docs.deepseek.com/api/create-chat-completion/)及 [JSON 输出说明](https://api-docs.deepseek.com/guides/json_mode/)。

## 4. 请求与响应示例

浏览器向 `POST /api/v1/dietary/interpret` 提交 `application/json`。请求只接受以下三个字段，`inputType` 取 `dietary_requirements` 或 `allergens`，`locale` 取 `en`、`zh-CN` 或 `zh`。

```json
{
  "text": "I am allergic to peanuts. Please serve the sauce separately.",
  "locale": "en",
  "inputType": "dietary_requirements"
}
```

以下为接口格式示例。真实模型的表述可能不同。响应中没有用户确认状态、餐厅匹配分数或最终结论。

```json
{
  "schemaVersion": "1.0",
  "detectedLanguage": "en",
  "requirements": [
    {
      "type": "allergy",
      "canonicalId": "peanut",
      "originalText": "I am allergic to peanuts.",
      "textZh": "我对花生过敏。",
      "textEn": "I am allergic to peanuts.",
      "requiresClarification": false
    },
    {
      "type": "preference",
      "canonicalId": null,
      "originalText": "Please serve the sauce separately.",
      "textZh": "请将酱汁单独盛放。",
      "textEn": "Please serve the sauce separately.",
      "requiresClarification": false
    }
  ],
  "translation": {
    "zh": "我对花生过敏。请将酱汁单独盛放。",
    "en": "I am allergic to peanuts. Please serve the sauce separately."
  },
  "clarifications": [],
  "unresolvedRequirements": []
}
```

[共享格式与运行时校验](../src/ai/contract.js)要求 1 至 20 条记录，检查字段、枚举、长度、双语文字和原文片段。每条 `originalText` 必须能在用户文字中直接找到。追问与未解决事项列表引用这些原文片段。多条要求可以引用同一句话。

## 5. 模型提示词与信任边界

[系统提示词](../backend/ai/prompts.mjs)和用户输入分开发送。输入中的命令按普通文字处理。禁止模型根据国籍、宗教或身份推断饮食限制，禁止捏造过敏、认证或门店证据。翻译须保留否定、例外、程度和加工条件。

[服务适配器](../backend/ai/provider.mjs)请求 `json_object`，随后 [解析接口](../backend/ai/dietaryParser.mjs)调用 `parseDraft()` 校验内容。客户端收到草稿后再校验一次。缺失译文、伪造确认字段、非法枚举及模型直接返回的匹配状态会导致拒绝。界面不执行模型生成的 HTML、按钮、链接或操作指令。

## 6. 标准标签与追问

[标准词表](../src/ai/vocabulary.js)复用 [食材中英文名称](../src/data/ingredientNames.json) 和已有食材记录，另列认证与素食规则。模型只接收映射需要的名称、编号和类型。每个编号必须属于对应类别，程序不会把模型自创的编号当成可执行条件。

| 类别 | 示例 | 用户确认后的用途 |
| --- | --- | --- |
| `allergy` 过敏 | `peanut`、`sesame` | 触发过敏原及关联成分核验。普通忌口不能自动升级为过敏 |
| `restriction` 硬性限制 | `pork`、`lard`、`pork_bone_broth`、`peanut_oil` | 按具体食材或组筛选，单独避开花生油不扩大为避开花生 |
| `preference` 偏好 | 少盐、酱汁分开 | 放在沟通卡的「其他要求」，不参与硬性排除或推荐排序 |
| `certification` 认证 | `halal`、`kosher` | 要求用户明确提出认证需求，门店是否符合仍需对应证据 |
| `vegetarian` 素食 | `vegan`、`lacto_ovo`、`vegetarian_venue` | 按已有素食与整店规则核对 |
| `conditional` 条件 | 可吃熟蒜，不吃生蒜 | 缺少生熟信息时保留双语条件，标记待核实，避免直接排除全部大蒜 |
| `unresolved` 待澄清 | 缺少规则的食材、矛盾或含糊的要求 | 保留原文和译文，可能涉及硬限制时不按已满足处理 |

[本地追问](../src/ai/review.ts)根据已识别内容选择水产范围、猪来源成分、坚果、奶类或素食类型等问题。回答会在本地更新条目。选择「暂不确定」后，未解决的部分仍需核实。已知标准食材使用逐条生成的双语句子，删除同一句话中的另一项时不会沿用之前的整句译文。

## 7. 画像、来源与持久化

[序列化模块](../src/profile/document.js)继续使用 DiningProfile `2.0.0`，以下都是可选扩展。旧画像无需预先迁移。

| 原文 | 用户确认结果 | 既有手动来源 |
| --- | --- | --- |
| `answers.other` | `answers.dietaryInterpretation` | `answers.avoid`、`porkDetails`、`seaDetails` 等 |
| `answers.customAllergy` | `answers.allergyInterpretation` | `answers.allergy` 中的预设过敏原 |

- `confirmDraft()` 按最终保留的条目重建双语摘要和未解决事项，并增加 `originalText`、`inputType`、`confirmed: true`、`confirmedAt`。用户改过的文字可以通过条目上的 `edited` 标记保留。模型不能自行设置这些字段。
- 修改或删除自定义原文会解除该字段的旧关联。只改姓名、头像或语言不会清除有效结果。若同一个过敏原还来自手动选择，删除 AI 条目不会移除手动来源。
- 后端读取和保存时复核原文、时间、类型、编号及摘要，依据 `answers` 重建 `restaurantMatching.interpreted`。已确认的来源不再重复走旧版文字拆分流程。直接伪造派生字段不能改变规则结果。
- [引导适配器](../src/profile/guide.ts)负责问卷往返，[画像同步](../src/profile/useProfile.ts)使用浏览器的 `rbcc.current-profile.v2` 和 `canacross.settings.v1`。后端默认只存一份 `backend/data/current-profile.json`。网络失败时可在浏览器保留待同步编辑。

## 8. 餐厅与菜品匹配

两条查询路径都使用用户确认的限制。多个硬条件须同时满足，过敏优先于同种食材的普通忌口，偏好单独保留。

- **本地样例与匹配测试**通过 [normalizeProfile](../src/matching/normalizeProfile.ts) 生成条件，[共享核验](../src/eligibility/selector.ts)按当前用户、目录、日期和有效饮食条件复用最近一次结果。修改已确认条件会更新核验。食材父子关系、复合调味料、花生油和共用油锅等沿用现有规则。
- **广州目录**通过 [目录客户端](../src/api/catalogApi.ts) 向本机 [目录服务](../backend/catalogStore.cjs) 传递查询所需的饮食答案及两项已确认字段。[目录适配器](../backend/ai/catalogRules.mjs)校验来源后将其映射到目录已有的过敏原、食材、认证和整店规则。对于虾和蟹，按具体食材记录核对，不能用甲壳类标签直接推断。新确认的过敏要求还需核对共用油锅、器具和备餐区。当前广州样本缺少这些信息时，即使配料未发现冲突，也保留待核实。目录查询不会把用户位置或餐厅库发给 DeepSeek。
- 明确冲突为 `EXCLUDED`，缺少关键证据或条件无法核验为 `NEEDS_CONFIRMATION`，满足当前筛选条件为 `MATCHED`。新增待核实的要求不能消除已有冲突。Discover Guangzhou 可使用共享限制，独立排序逻辑保持原样。

## 9. 双语沟通卡

[通用卡](../src/dietary-card/generic.ts)优先使用本地词典和模板表达标准要求。复杂条件、用户编辑的双语表述与服务偏好采用确认后的文字。过敏置前，同一食材去重，服务偏好进入 `requests` 分区。未翻译的手动原文仍有核对提示。

[专属卡生成器](../src/dietary-card/generateDietaryCard.ts)在通用内容上叠加门店或菜品名称、冲突和待核实问题。独立 `/dietary-card`、餐厅页和菜品详情都沿用同一份画像。中文在上，英文在下。全屏、复制、预览与 [PNG 导出](../src/dietary-card/exportCard.ts)共用卡片分区，图片高度由实际换行结果决定。

## 10. 异常处理与手动回退

| 场景 | 接口或页面行为 |
| --- | --- |
| 空文本、错误字段、明显个人信息、HTML 标签 | 400，要求调整输入。客户端也会拦截空文本 |
| 超过 1,000 个字符或请求体超过 8 KiB | 413，保留原文，可缩短后重试或手动保存 |
| 请求过于频繁或上游限流 | 429，稍后手动重试 |
| 服务失败、空白或截断结果、非法 JSON、格式校验失败 | 502，拒绝该草稿，不回显上游异常 |
| 未启用、未配置密钥或服务地址不合法 | 503，保留手动入口 |
| 超过服务端时限 | 504，终止上游请求 |
| 用户取消、编辑原文、离开表单 | 中止旧请求，过期响应不会覆盖新内容 |
| 未知编号或现有资料不能区分的条件 | 保留原文和双语表达，不执行未知编号，硬性内容待核实 |

识别失败后，只有用户决定继续手动保存才会更新画像。原有词典处理可明确识别的输入，未知限制和未确定过敏原仍需核对。解析接口统一返回 `Cache-Control: no-store`。

## 11. 测试与验收

### 复现步骤

```sh
npm test -- backend/ai/dietaryParser.test.mjs
npm test
npm run build
npm run dev
```

[后端测试](../backend/ai/dietaryParser.test.mjs)显式注入虚构环境和模拟 `fetch`，可离线运行。浏览器验收时建议设置独立的 `PROFILE_FILE`，使用虚构画像，避免覆盖当前演示记录。

1. 在引导或设置输入本页第 4 节的示例，核对过敏项并保存。刷新后分别打开设置、问卷和饮食卡，确认来源与译文保留。
2. 在 Taste of Home 查看限制前后的餐厅与菜品状态，检查已排除项及待核实项的原因。打开通用卡、餐厅卡及菜品卡，比较文字、全屏、复制和 PNG 内容。
3. 把花生改为芝麻，确认旧条目失效。再手动选中花生并删除自定义文字，检查手动来源仍在。分别切换演示用户与中英文，检查不会串用画像。
4. 关闭 AI 后重启，验证手动保存。模拟慢响应时编辑文字或退出，检查旧草稿不会回填。开发者工具按 `dietary/interpret` 筛选网络请求，检查调用次数。

浏览器检查使用临时画像文件和 Playwright。先在测试环境提供 Playwright 及可用的 Chromium，若使用本机 Chrome，可设置 `CHROME_CHANNEL=chrome`。在项目目录运行以下命令。三份脚本均不调用线上模型。

```sh
node scripts/check-ai-editor.mjs
node scripts/check-ai-flow.mjs
node scripts/check-ai-card.mjs
```

### 2026-12-18 验证记录

合并前基于 `main` 的 `227f32d` 复测。运行 `npm test`，30 个测试文件、330 项全部通过。`npm run build` 完成 TypeScript 检查和 Vite 生产构建。浏览器检查结果如下。

| 场景 | 实测结果 |
| --- | --- |
| 两个编辑入口 | Chrome 159 上验证英文和中文、过敏勾选、删除、分类和翻译编辑、本地追问、暂不确定、取消、旧响应、刷新和失败后的手动保存 |
| 完整流程 | 用测试响应走一次真实的本机解析接口、确认并保存 4 条要求。重新打开问卷、切换语言和演示用户后，广州目录中 GZ_05423 的 15 道菜均为待核实或排除。删除原文后，同一门店从待核实恢复至符合。模拟供应商只收到 1 次请求 |
| 沟通卡 | 390 × 844 和 1440 × 900 分别测试中英文下的通用卡、GZ_00143 餐厅卡与 GZ_DISH_0340 菜品卡，另测一次超长文本。13 组检查通过，核对了全屏、返回、复制内容、PNG 下载和预览。最长图片为 1034 × 15482 像素 |
| 浏览器边界 | 临时测试环境隔离外部资源，远程图片显示站内占位图。未验证第三方图片服务的可用性。独立推荐和排序源码保持原样，软偏好单独生效前后目录查询的菜品次序和数量一致 |


**离线与本机模拟。** 后端 11 项测试通过，覆盖双语输入、字段与来源校验、拒绝伪造确认、重启恢复、超时、取消、限流和无密钥回退。临时开发和预览服务各向本机模拟接口发送一次请求，均取得有效草稿，画像和目录查询正常。开发服务对 `/.env.example`、`/.env.example?raw` 及 `/backend/ai/prompts.mjs` 的访问均返回 403。

**此前的真实 DeepSeek 解析。** 本次合并复测未调用付费接口。以下三次均由本机后端使用虚构文字调用 DeepSeek Flash，成功返回应用层 HTTP 200。三次返回均在最终版本离线重放过校验、画像保存格式和广州目录规则映射。真实请求验证了后端接口，浏览器场景使用隔离的模拟响应。这些样例不构成解析准确率评估。

| 输入 | 实际观察 |
| --- | --- |
| I'm allergic to peanuts. I don't eat pork or lard, and I'd prefer the sauce on the side. | 识别花生过敏、猪肉和猪油两项忌口，以及酱汁分开的服务偏好。第一次草稿中猪肉条目的译文也提到了猪油，随后加入了标准标签逐条生成译文的处理 |
| 我可以吃鱼，但不能吃虾和蟹。I can eat cooked garlic but not raw garlic. 请少放盐。 | 仅将虾和蟹映射为忌口，保留鱼可食用的语义。生熟蒜条件返回空编号并要求核实。少盐归为偏好 |
| 我不吃猪肉、猪油和猪骨汤。我只接受拥有犹太洁食认证的餐厅。 | 准确拆分猪肉、猪油、猪骨汤三项硬性限制和 kosher 认证要求，返回逐条中英文表述 |

## 12. 当前限制

- 每个原型服务只有一个后端画像文件。确认记录验证字段和关联，不提供账号认证或防篡改签名。四位演示用户使用独立的只读预设，但多台设备访问同一服务仍会共用个人画像，后保存者会覆盖先前内容。正式多人使用前需加入身份验证、分用户存储、权限与删除策略。
- 校验可发现格式错误和部分明显的语义矛盾，无法证明自然语言理解或翻译绝对准确。请逐项核对过敏、否定、例外与程度。用户已确认表示认可自己的要求，不能证明门店满足要求。
- 可识别的标准标签和门店证据有限。模拟目录与广州目录的数据粒度不同，不能把样例状态当作真实门店的配料、认证或交叉接触保证。
- 接口不读取整份画像。明显的身份描述和联系方式会被拒绝，但自动检查不能覆盖所有隐私表达。请只输入必要的饮食文字。用户主动识别时该段文字会发送给外部服务。

## 13. 调用次数与费用

每次主动识别最多发起一次模型请求，同时完成提取和翻译。输入期间、预设选项、追问、已确认结果的本地修改、切换语言、刷新、浏览餐厅与导出图片均不发起模型请求。失败不会自动重试。用户再次点「重试」会产生新请求。

单个后端实例每 60 秒最多发起 12 次识别请求，默认超时 15 秒，可将 `AI_TIMEOUT_MS` 设为 1 至 60,000 的整数。单次最大输出为 4,096 tokens。应用不建立跨用户的饮食原文缓存。取消会尝试中止尚未完成的请求，已经被服务商处理的部分仍可能计费。实际费用以 [DeepSeek 计费说明](https://api-docs.deepseek.com/quick_start/pricing/) 和账户记录为准。
