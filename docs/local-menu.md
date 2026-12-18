# 榕记点心 · 双窗口菜单演示

这份说明介绍本机文件模式。要使用共享的餐厅目录和已发布菜单，请查看 [Supabase 启动和核验步骤](supabase.md)，再运行 `npm run dev:supabase`。两种存储模式的操作流程一致，发布数据各自独立。

在同一台电脑上，把[商家菜单](http://127.0.0.1:5173/landing/merchant.html#/menu)放在左侧，把[游客门店](http://127.0.0.1:5173/restaurants/GZ_M_RONGJI)放在右侧。两个窗口都保持可见。商家核实菜品事实，游客定义自己的饮食偏好。两者分别变化时，游客端都会重新判断。

| 商家核对后发布 | 游客在同一道菜上看到判断 |
| --- | --- |
| ![商家已发布鲜虾肠粉，售价 32 元](local-menu/merchant-menu.png) | ![游客菜单显示 32 元及猪油冲突](local-menu/guest-menu.png) |

## 本机启动

在 `database` 工作树根目录使用 Node.js 22.12 或更高版本。首次安装及构建运行以下命令。

```sh
npm ci
npm --prefix merchant ci
npm run build:merchant
npm run dev:menu
```

后续只需运行 `npm run dev:menu`。修改商家代码后，先运行 `npm run build:merchant` 并刷新商家窗口。修改 Node 的服务代码后重启。若 5173 被占用，请先确认占用它的进程。演示期间两端都使用 `127.0.0.1:5173`。原独立版 5186、离线 HTML、localhost 和不同端口的浏览器存储各自独立。

**演示数据**　使用全新的浏览器配置或无痕窗口，以虚构资料演示。菜单和游客档案文件会随本机服务重启保留。真实 AI 的密钥按[商家配置](../merchant/README.md#ai-配置)放在本机 `merchant/.env.local`。手填、内置样例、发布和饮食判断只需要本机服务。真实 AI 分析需要联网。

## 现场操作

1. 游客选右上角 **我的画像**，英文界面可点 **中文**。在 **设置猪来源偏好** 勾选 **猪油** 并保存。首次进入无偏好时仅浏览。示例人物为只读。
2. 商家点 **添加菜品 → 试用样例**，保留“鲜虾肠粉”菜名，把 15 元改为 28 元。逐项确认食材为“鲜虾、米浆”、酱料为“酱油”、汤底为“无”，用油留空。不采用样例中的花生油回答。再次演示时如已有同名菜，请编辑原菜。
3. 先 **保存草稿**，重新打开后 **确认入库**，游客都看不到。回到本店菜单，点 **预览并发布 → 确认发布**。游客看到一道 28 元的肠粉。点开详情会看到用油待核实，沟通卡可询问店员。
4. 游客在菜品详情里点偏好按钮，选择 **不吃猪肉 · 范围待定** 并保存。商家编辑菜品，把烹调用油填为“猪油”，点该项 **确认**，再 **确认入库 → 修改待发布 → 确认发布**。
5. 游客点击 **补充偏好**。跳过保持待确认。选 **只避开猪肉本身**，在其余配料已核实且没有其他冲突时，此项通过。选 **猪油** 或 **全部猪来源成分**，菜单、详情和沟通卡均提示冲突。
6. 保持详情打开。商家改价为 32 元，入库后观察旧价仍在，更新发布后两处一起变价。最后点 **下架 → 确认下架**，游客弹窗关闭并显示提示。本店仍保留该菜。

| 发布前的预览 | 只需游客补充范围 |
| --- | --- |
| ![商家预览，烹调用油待核实](local-menu/merchant-preview.png) | ![商家已核实猪油，游客选择忌口范围](local-menu/guest-pending.png) |

**English walkthrough**　Open **My menu** and **Open guest view** side by side. In **My profile**, choose **Set pork preference → Lard**. Save Shrimp Rice Rolls at ¥28 with confirmed ingredients, sauce and stock, leaving oil unknown. Choose **Preview & publish → Publish now**. Change the guest preference to **No pork · scope undecided**. Confirm lard in the merchant editor, save and publish the changes. In the guest dialog, compare **Pork meat only** with **Lard**. Publish a new price of ¥32, then unpublish the dish. Merchant-entered text stays in its original language.

## 数据边界与恢复

- **发布**　相机、文字、菜单导入和首页助手都先入库。每道菜单独预览。已确认、AI 建议、待核实分别展示，有冲突的字段须先处理。确认发布时，当前菜品照片会自动显示在游客菜单和菜品详情中，浏览器会先压缩上传的图片。更换或移除照片后，需再次确认入库和更新发布。已发布但缺图的旧菜品可点“修改待发布”补图。未发布的素材、音频、对话和证件不进入公开菜单。门店资料草稿不会改名或新建游客门店。
- **存储**　浏览器 IndexedDB 保存商家工作内容。`backend/data/local-menu-demo/` 保存 `profile.json`、`published.json` 和已发布的图片 `images/`，均由 Git 忽略。可用 `LOCAL_MENU_DIR` 指定菜单目录。仅支持一个本机写入进程和一个共享游客档案，没有账号隔离或跨设备同步。不要输入真实身份资料。
- **访问**　`dev:menu` 在回环地址启用 `LOCAL_MENU_ENABLED=1`，并指定独立的 `PROFILE_FILE`。配置外部 `PROFILE_API_URL` 时不在主站创建本机菜单服务。只向演示门店及其菜品详情提供数据。Discover、Taste of Home 和原广州目录保持不变。
- **规则**　后端按有限的中英食材词表处理已确认、否定和不确定表述。游客偏好待定时，已确认的猪油会触发个人追问。明确过敏原、宗教限制和临时筛选冲突优先。未知配料和交叉接触仍需核实。示例判断仅用于原型展示。
- **断线和重试**　游客前台每两秒检查版本，回到页面或重连时再检查。连接中断时提示旧数据可能过期。发布失败保留本地内容。若版本过期，请关闭预览重新核对。相同内容重试不会产生重复菜品。
- **回退**　点 **游客可见 → 查看与下架** 可管理已发布菜单，即使本地已重置。停止服务后用 `npm run dev` 普通启动即可关闭本机发布。关闭开关、删除本地记录和重置样例均保留独立发布记录。

## 接口与验证

| 路径（均以 `/api/v1` 开头） | 行为 |
| --- | --- |
| `GET /local-menu`、`GET /local-menu/version` | 读取已发布快照或仅检查门店版本。 |
| `PUT /local-menu/dishes/:localDishId` | 同源 JSON 传入 `expectedRevision` 和 `dish`，以整数分存储 `priceFen`。首次创建返回 201，重试或更新返回 200，旧版写入返回 409。 |
| `DELETE /local-menu/dishes/:localDishId` | 请求头带 `If-Match: "3"` 形式的当前版本。下架后旧菜品详情返回 404。 |
| `GET /local-menu/images/:file` | 只读已发布记录仍引用的图片。上传限制为 256 KiB，格式为 JPEG 或 WebP。 |
| `GET/POST /catalog/venues/GZ_M_RONGJI`、`GET/POST /catalog/dishes/M_RONGJI_:localDishId` | 两个入口共用一次快照内的同一套配料判断。POST 可附带游客偏好。 |

运行 `npm test` 和 `npm run build` 验证主站。按[商家测试说明](../merchant/README.md)在独立商家端运行 `npm --prefix merchant run test:all`。浏览器脚本需要 Playwright 和 Chrome 或 Chromium。若本机未安装，可先在根目录执行 `npm install --no-save --package-lock=false playwright` 和 `npx playwright install chromium`，非标准 Chrome 路径用 `CHROME_PATH` 指定。

`npm run test:menu` 启动临时 Vite 服务、空白档案和两个隔离的 Chrome 页面。脚本使用真实本机读写接口和预置素材，经页面按钮完成三轮操作，不调用外部模型。截图与每次计时写入 `preview.local/local-menu/`。计时从浏览器收到商家写入成功响应，到游客窗口显示对应版本并核对菜名、价格或下架结果。计时不含 AI 分析、人工确认和启动。

## 本次实测

使用 Node.js 22.23.1、Chrome 和两个 760 × 930 的可见页面，在本机执行以下操作。另检查了 1440 × 970 的中英文布局。

| 轮次 | 首次发布（ms） | 补充用油（ms） | 改价（ms） | 下架（ms） |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1312 | 1813 | 2313 | 1812 |
| 2 | 1810 | 1810 | 1812 | 2328 |
| 3 | 1795 | 2312 | 1829 | 2311 |

共 12 次，最大 2328 ms，超过 5 秒的有 0 次。结果只代表这台电脑的本轮测试。[逐次记录](local-menu/results.json)随本次截图留存。

- 主站 367 项测试、商家端 66 项单元测试通过，两端构建通过。商家 `test:all` 中的样例、媒体、文字、图片、菜单、首页助手、门店引导和离线版回归均通过。
- 本机接口检查覆盖重复提交、并发写入、旧版本拒绝、错误输入、写入失败、重新加载磁盘快照、同源校验和关闭开关。原广州主目录仍为 1,204 家门店和 3,165 道标准菜。
- 双窗口测试还验证了保存草稿、仅入库、偏好跳过与修改、沟通卡打开期间更新、断线回连、刷新恢复、零元菜、上传图片随菜品发布、仅换图或移除图片后更新、重置样例与下架后停止读取图片。
- 另用一条虚构的“鲜虾肠粉，28 元一份”文本向已配置的 `/api/assistant` 发出真实请求，返回菜品草稿及正确的名称、价格。图片和语音的回归使用样例或模拟输入，本轮没有实测云端图片与语音识别。
