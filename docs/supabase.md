# CanAcross 双端同步

## Railway

**上线顺序**　在 Supabase 的 Authentication → Users 确认已有榕记点心用户。如果是新项目，启用邮箱密码登录，选择 Add user → Create new user，使用门店专用邮箱和随机密码。仅对由管理员直接配置的演示账号勾选 Auto confirm user。把用户 UID、项目 URL 和 Publishable key 配到 Railway。不要把商家密码、管理员密钥或 service_role key 放入应用配置。无需重新导入数据库或修改现有数据库角色。

已有线上版本使用共享口令时，在合并前补齐以下三个 Auth 变量，保留旧版运行配置。通过审核合入后，确认 `canacross-web` 已部署合并提交并用新账号验收，再移除旧变量 `MERCHANT_DEMO_CODE`。新版不读取该变量。启用公网菜单时缺少 Auth 配置会导致启动失败。

在服务的 Variables 保留原有变量，按下表补充配置。仅在服务器运行时使用这些值，不加 `VITE_` 前缀。演示使用一个实例。

| 变量 | 取值 |
|---|---|
| `CANACROSS_STORAGE` | `supabase` |
| `CANACROSS_PUBLIC_MENU_ENABLED` | `true` |
| `MERCHANT_ORIGIN` | `https://canacross-web-production.up.railway.app`，不加末尾斜杠 |
| `SUPABASE_URL` | 同一项目的 HTTPS 地址，格式为 `https://<project-ref>.supabase.co`，末尾不加斜杠 |
| `SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → Publishable key，以 `sb_publishable_` 开头 |
| `MERCHANT_AUTH_USER_ID` | Authentication → Users 中榕记点心账号的 UID。其他账号即使成功通过 Supabase 验证也没有本店权限 |
| `SUPABASE_DB_URL` | 已导入目录的 Supabase Session pooler URI，端口 5432。优先用只可读目录、读写本店菜单和照片的运行账号 |
| `SUPABASE_DB_CA_PEM` | 该项目根证书全文，含起止行。支持真实换行或字面量 `\n`，请勿填写本机文件路径 |
| `MERCHANT_DEEPSEEK_API_KEY` | 沿用现有商家 AI 密钥。手动录入、样例和发布不需要它 |

Dockerfile 先构建商家 HTML，再构建主站及服务端。启动命令为 `node backend/host.mjs`。在 Railway 的 Healthcheck Path 填写 `/api/ready`。若域名变化，请同时更新 `MERCHANT_ORIGIN`。游客无需登录。商家页面不提供注册，项目级注册策略仍由 Supabase 管理员控制。

**先做只读检查**

- [就绪检查](https://canacross-web-production.up.railway.app/api/ready) 应返回 200、`storage=postgres` 和 `publicMenu=true`。如有 `commit`，对照 Railway 部署的 Git 提交。`/api/health` 仅反映进程可访问。
- [目录信息](https://canacross-web-production.up.railway.app/api/v1/catalog/meta) 应包含 `catalogSource=postgres` 和活动数据版本 `catalogRelease`。目录版本与应用代码提交不同。
- [游客菜单](https://canacross-web-production.up.railway.app/restaurants/GZ_M_RONGJI) 应显示已发布菜品和照片。游客偏好只保存在各自浏览器中，匹配请求会发送本次判断所需的饮食条件。

**现场演示**　以下步骤会改动真实菜单，确认获得门店授权后再操作。

1. 电脑打开[商家菜单](https://canacross-web-production.up.railway.app/landing/merchant.html#/menu)，输入门店邮箱和密码，点击「商家登录」。刷新后应显示「商家已登录」。点「手机扫码」，用手机打开游客菜单。二维码只含门店链接。
2. 新增一道演示菜，上传照片或试用样例，填入价格 28 元，确认入库。此时游客端不应出现新菜。
3. 点击「预览并发布」，核对后「确认发布」。手机保持页面可见，每两秒检查版本。点菜品看照片和配料。仅标记不吃猪肉时，已确认的猪油应触发补充偏好提示。
4. 在原电脑将价格改为 32 元，保存后点「修改待发布」并再次确认。手机应自动变价。最后仅下架刚才新增的演示菜，确认手机移除它，退出商家登录。

**账号与会话**　当前仅支持榕记点心一家门店。服务端调用 Supabase Auth 验证邮箱和密码，只接受配置的已确认用户 UID。浏览器只保留 HttpOnly 会话 Cookie。单实例在内存中保存令牌，并在需要时续期和重新核对 UID。退出时撤销本机会话并请求 Supabase 结束本次登录，其他设备不受影响。8 小时或服务重启后需重新登录。如需紧急撤销权限，在 Auth 停用账号并重启服务，清除尚未到期的本机会话。

**数据范围**　其他设备可以登录查看和下架，编辑仍需原浏览器的本地菜品。真实商家 AI 在启用公网菜单时要求登录。草稿、录音和对话不随菜单发布。没有收信能力的演示账号由项目管理员管理密码。

**回滚**　如需回滚到上一版共享口令登录，确认旧版的 `MERCHANT_DEMO_CODE` 仍可用，再恢复上一版镜像，保留 Supabase 数据库配置和菜单数据。如只需关停菜单，设 `CANACROSS_PUBLIC_MENU_ENABLED=false` 后重新部署，目录仍可读。该开关关闭后商家 AI 恢复原有来源校验，若需一并停用请移除商家 AI 密钥。

**本地验收**　按本文末尾配置本机独立测试库。完成两端构建后运行 `npm run test:postgres -- --browser --public`。HTTPS 测试通过 OpenSSL 生成临时证书，用 Chrome 的独立上下文模拟电脑和手机，默认模拟 Auth。若要测试真实登录，在本机安全注入以上三个 Auth 变量及 `MERCHANT_TEST_EMAIL`、`MERCHANT_TEST_PASSWORD`，运行 `npm run test:postgres -- --public --live-auth`。只有登录和退出请求会发往指定的 Supabase Auth，菜单读写仍限定在本机测试库。不要将账号密码放入命令行参数或仓库。

## 本机双窗口演示

已完成配置和导入的电脑，在项目根目录运行 `npm run dev:supabase`。等终端显示 `PostgreSQL ready` 和 Vite 地址。请让同一端口只运行一个服务。

- [商家菜单](http://127.0.0.1:5173/landing/merchant.html#/menu) 显示「榕记点心 · 云端同步」。点「游客可见」可查当前公开清单。选一道已入库的菜，点「预览并发布」并核对内容，最后点「确认发布」。
- [游客门店](http://127.0.0.1:5173/restaurants/GZ_M_RONGJI) 在窗口可见时每两秒查询菜单版本。改价、换图、更新食材或下架后，列表、详情和饮食判断一起刷新。查看[双窗口演示步骤](local-menu.md#现场操作)。
- [目录元数据](http://127.0.0.1:5173/api/v1/catalog/meta) 的 `catalogSource` 为 `postgres`，`catalogRelease` 显示实际加载的 Git 提交。可以打开[含双皮奶的门店](http://127.0.0.1:5173/restaurants/GZ_04092)检查目录图片。

商家工作区和游客端通过同一个 Node API 通信。可在多台开发机上使用同一 Supabase 项目，每台都需运行自己的回环地址服务。菜品草稿、AI 对话、录音、证件和门店资料草稿不会随发布写入 Supabase。游客画像保留在本机文件中。已发布的菜品名称、价格、事实及确认状态、照片和发布时间存入云端。上传照片按内容保存，内置样例使用资源路径。

目前授权模型是单店演示，发布绑定 `GZ_M_RONGJI`。已有广州目录供游客搜索、筛选、查看门店和菜品。榕记点心通过独立门店链接访问，商家录入不会改写其他门店的记录或全城推荐排序。没有商家登录或多租户权限隔离，请保持本机访问。

## 新电脑连接现有项目

1. 安装 Node.js 22.12 或更新版本，在仓库根目录运行 `npm ci`。主站使用已构建的商家入口。改动商家源码时另需 `npm --prefix merchant ci` 和 `npm run build:merchant`。
2. 在根目录的 `.env.local` 填写下面两个服务器变量。已存在的文件保留其余配置。无需将生产凭据放入 `merchant/`、客户端代码或 `VITE_` 变量。
3. 在 Supabase 项目顶部点 **Connect**，复制 **Session pooler** 的 PostgreSQL URI，替换密码占位符。密码中的特殊字符需做百分号编码。可参考 [Supabase 连接说明](https://supabase.com/docs/guides/database/connecting-to-postgres)。
4. 在项目的 Database Settings → SSL Configuration 下载根证书，放到 `backend/data/prod-ca-2021.crt`。也可使用 [Supabase 官方 CA 下载](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt)。代码会校验服务器证书和主机名。参见 [Supabase SSL 说明](https://supabase.com/docs/guides/platform/ssl-enforcement)。
5. 运行 `npm run db:check`，确认目标项目、`active: true` 的版本和 `published` 数量。已有目标版本时可直接启动应用。

```dotenv
SUPABASE_DB_URL=
SUPABASE_DB_CA_FILE=backend/data/prod-ca-2021.crt
```

浏览器无法通过 Vite 静态路径读取本机配置、数据目录或测试目录。服务端使用私有 `canacross` 架构，`anon` 和 `authenticated` 无此架构的使用权限。不要把该架构加入公开 Data API。

## 首次导入或切换目录版本

`db:source`、`db:import` 和 `db:verify` 默认使用 [tan8leddd/catalog-search-location 的 8bb8b3f](https://github.com/Kumoris/RBCC_CanAcross/tree/8bb8b3ff8f50a81745825872da778f47c0673df8)。三个命令共用 `scripts/catalog-source.cjs` 中的 `defaultCommit`。数据库分支继续更新时，核对新版本的统计数和图片覆盖情况后，再同步更新该提交、校验值及下表。

只克隆了 `main` 或本地缺少指定提交时，先获取该提交。脚本找不到提交会停止，不会改用工作区文件。更新应用代码不会切换已部署的数据库。

```sh
git fetch origin 8bb8b3ff8f50a81745825872da778f47c0673df8
npm run db:source
npm run db:check
```

核对目标环境和活动版本。若已启用目标目录，直接运行 `npm run db:verify`。仅在首次导入或需要切换时执行以下命令。

```sh
npm run db:import
npm run db:verify
npm run dev:supabase
```

`db:source` 只在本机核对来源。`db:import` 在一个事务内创建架构或新版本、复用相同图片、逐条核对内容，再切换活动版本。失败时事务回滚。重复导入同一版本不会新增重复行。`db:verify` 使用数据库读回的数据核对原始记录、正反索引顺序、文档、图片路径与每个文件的 SHA-256。云端切换目录后重启应用让内存索引读取新版本，正常商家发布无需重启。

以上三个来源相关命令均接受 `-- <40 位 Git 提交>`。选择其他已导入版本执行 `npm run db:import -- <提交>` 可恢复该版本。版本切换保留已发布菜单。`npm run dev:menu` 则继续使用本机文件和原有内置目录，不会读写 Supabase。

**迁移原有公开菜品**　目标菜单从未使用时，可单独运行 `npm run db:import-published`。它只读取 `backend/data/local-menu-demo/published.json` 和其中引用的公开照片。内容相同则跳过，目标有其他发布历史时拒绝覆盖。不会持续镜像旧文件。

## 在 Supabase 查看数据

打开 Table Editor，将 schema 切换到 `canacross`。底层表保留历史版本，查看最新目录请使用下表中的 `current_*` 视图。

| 名称 | 用途 | 8bb8b3f 导入预期 |
| --- | --- | ---: |
| `current_venues` | 广州餐厅 | 1,506 |
| `current_dishes` | 标准菜品，保留未关联菜品 | 3,086 |
| `current_venue_dishes` | 菜单关联与排序 | 15,922 |
| `current_dishes.image_path` | 有图片映射的菜品 | 2,389 |
| `menus`、`published_dishes`、`published_photos` | 当前商家菜单版本、已发布菜品、上传照片 | 随发布变化 |

2,388 道标准菜关联了至少一家餐厅，全部有图片映射。其余 698 条保留在标准菜谱库中，其中白灼菜心（`GZ_DISH_3402`）也有图片。因此 Discover 在全广州、无饮食筛选时可展示 2,388 道菜。统计以实际记录和菜单关联为准，旧 CSV 和文件头中的数量可能不同。

`documents` 保存原始头信息、清单、双语补充、规则及仓库内的示例数据。`image_paths` 保留 2,393 个资源路径，包含示例餐厅与人物资源。`catalog_images` 按哈希去重后，该版本引用 2,327 张图片。商家上传的菜品照片独立存储，最后一条公开引用消失后删除。

```sql
select id, counts from canacross.releases where active;
select count(*) from canacross.current_venues;
select count(*) from canacross.current_dishes;
select count(*) from canacross.current_venue_dishes;
select data->>'nameZh' as dish, (data->>'priceFen')::numeric / 100 as price_rmb
from canacross.published_dishes order by revision desc;
```

## 本机回归测试

运行 `npm test`、`npm --prefix merchant test`、`npm run build:merchant` 和 `npm run build`。`npm run test:menu` 使用临时文件目录和全新的浏览器上下文。

数据库测试只接受 `CANACROSS_TEST_DB_URL` 指向 `127.0.0.1` 的独立 PostgreSQL，使用可以创建数据库的本机测试角色。`npm run test:postgres` 新建随机名称的测试库，验证失败回滚、重复导入、两个后端实例的并发修改、饮食判断、照片和下架，结束后清理该测试库。添加 `-- --browser` 可运行 Chrome 双窗口测试。浏览器测试需要本机 Playwright 和 Chrome。
