# CanAcross Lens

## 现场演示

安装依赖后运行 `npm run dev`，打开 `/scan`。三个示例会读取预设的识别数据，并请求当前 Node 服务进行画像匹配。无需配置外部密钥，页面标有 Sample Mode。选择 Alex，点茶楼菜单，再点原图中的「艇仔粥」。Show to Staff 会显示中英文询问，包括花生油和共用厨具。关闭后切换 Linh，对比同一道菜的结果。

菜单示例是为演示生成的图片，六个菜名和价格与预设数据对应。点心和干炒牛河使用项目已有的 `har-gow.webp` 和 `chow-fun.webp`。要测试真实识别，请用 Upload Image 选择文件，例如 `public/images/scan-menu.webp`，然后点 Start Scan。浏览器相机通常需要 HTTPS 或 localhost，并需要相机权限。

## Railway 和本机配置

使用项目根目录的 `.env.local` 或 [Railway 服务的 Variables](https://docs.railway.com/variables)。沿用用户端后端的 `AI_ENABLED=true` 和 `AI_API_KEY`，也可使用备用变量 `DEEPSEEK_API_KEY`。如果用户端文本解析已经使用这组变量，Scan 无需单独的密钥。商户端的 `MERCHANT_DEEPSEEK_API_KEY` 仅供商户服务使用。不要设置浏览器可见的 `VITE_` 密钥。生产构建用 `npm ci`、`npm run build`，生产入口为 `node backend/host.mjs`。

图像请求固定使用 [deepseek-flash 的图像理解能力](https://api-docs.deepseek.com/zh-cn/guides/vision/)。`AI_BASE_URL` 默认指向 DeepSeek，沿用 Provider 的 HTTPS 和本机回环限制。文本模型仍由 `AI_MODEL` 选择。图像调用单次最多 16,384 输出 tokens，默认超时 45 秒。更大的有效 `AI_TIMEOUT_MS` 可将超时延长到最多 60 秒。每个服务实例每分钟允许 12 次扫描尝试。取消会尝试中断请求，服务商已处理的部分仍可能计费。

## 数据流

- 浏览器验证 JPEG、PNG、WebP，原文件最大 20 MiB。浏览器将长边缩至最多 1600 像素。图片和识别结果仅保留在 Scan 页面内存里。离开页面后会丢弃。
- `POST /api/v1/scan/analyze` 接收二进制图片，最大 4 MiB。sharp 核对实际格式、解码并移除元数据。只将处理后的图片和固定任务提示送入模型。返回值按 [Zod 生成的 JSON Schema](../backend/ai/scanContract.mjs) 校验。一次最多 60 道菜，密集菜单建议按栏裁剪。价格、框选和形似菜品可能识别错误。坐标降级检查仅能识别范围、尺寸、重叠和不确定标记等问题。
- `POST /api/v1/scan/match` 只在 CanAcross 后端执行。接收菜名、配料线索、待核实标记和目录客户端筛选过的饮食答案。使用广州菜谱和 `parseCriteria`、`evaluateDish`、`formatDishDetail`。菜名未命中时保留 Unrecognized。菜单线索只增加待确认项。标准菜谱不代表餐厅配方。未知资质、过敏交叉接触和缺失的关键数据需要向店员确认。
- 切换画像时保留识别数据，丢弃上一次的匹配和沟通卡。手动修正菜名后清除原菜名对应的推测并重新匹配。原项目的个人画像仍是单用户演示存储，请使用虚构数据。
- 服务未配置时返回 503。无效图片、超限、频率限制、上游异常和超时分别使用 400/415、413、429、502 和 504。非食物图返回 `unsupported`。应用不记录图片、Base64 或模型原始响应。

## 实现参考

阅读了 [Menu-Translator-App](https://github.com/zcy240405539/Menu-Translator-App) 的四个服务。借鉴了 [menu_layout_service.py](https://github.com/zcy240405539/Menu-Translator-App/blob/main/backend/app/services/menu_layout_service.py) 的分栏读序与标题归属、[gemini_menu_service.py](https://github.com/zcy240405539/Menu-Translator-App/blob/main/backend/app/services/gemini_menu_service.py) 的同行价格与规格关联、[openrouter_service.py](https://github.com/zcy240405539/Menu-Translator-App/blob/main/backend/app/services/openrouter_service.py) 的噪声排除与结构校验，以及 [ocr_service.py](https://github.com/zcy240405539/Menu-Translator-App/blob/main/backend/app/services/ocr_service.py) 的图片缩放和位置质量筛选。提示词、校验和匹配在本项目中独立实现，未复制 Python 源码。

## 菜单图片提示词

用内置 imagegen 生成并转为 `public/images/scan-menu.webp`。

```text
A documentary overhead photograph for an OCR demo. Square composition. A single vintage Cantonese tea house paper menu on a dark warm walnut table, with a partial porcelain teacup at the upper right edge and wooden chopsticks at the margin, soft natural sunlight. The entire ivory menu fills most of the frame, upright, perfectly front-facing, crisp legible black Chinese song type on cream, thin ornate vermilion double line border, small elegant linework of a kapok flower in the header. Title centered in dark red: 广府茶楼. Exactly six evenly spaced rows in one column, names at left, dotted leaders and prices at right. Print this exact text, no other text:
虾饺 ........ ¥28
叉烧包 ........ ¥18
艇仔粥 ........ ¥22
豉油鸡 ........ ¥38
干炒牛河 ........ ¥32
双皮奶 ........ ¥16
```
