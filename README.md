# AI 日知 · 独立公网站

手机、Windows 和 Mac 打开同一个网址阅读，不需要登录 GPT，也不需要家里的电脑一直开机。

- 网站：[https://liltzer.github.io/ai-rizhi/](https://liltzer.github.io/ai-rizhi/)
- 源码与运行记录：[https://github.com/liltzer/ai-rizhi](https://github.com/liltzer/ai-rizhi)

## 这版有什么

- **每日摄影**。在大图下方选「图片来源」和题材，点击「换一张」优先展示没有看过的图。可选维基共享资源、Flickr、Blender Studio 与 ESA/Hubble，也可回到日知插画。点「浏览图库」可翻页、预览、选择壁纸。预览支持左右方向键，选定后才计入壁纸历史。点击作者、许可和原图链接可查看出处，选定单一来源后还能打开图库网站。
- **翻看相片**。左右拖动封面上的相片，或用方向键翻组。点任意一张换壁纸。点「纯净」收起相片，点「相片」恢复。下方的照片带也能横向拖动，点击直接切换。
- **动态星河**。首次打开星河版会看到缓慢旋转的星盘。移动鼠标拨开星尘，左右拖动或用两侧箭头切换 10 个栏目。松手后下方内容同步更新，点栏目名进入阅读。键盘聚焦栏目后可以用左右键选栏目、回车阅读。「分类直达」可以细选开源模型、工作流等主题，另有随机阅读。手机横滑换栏、竖滑翻页。点右上角的暂停键停住星河，或在「主题」关闭动效。点「摄影壁纸」或「星河导航」切换封面，浏览器会记住这次选择。
- **日历与回看**。开放图库按日期轮换，可下载本站副本或打开原图。日知插画仍在本机绘制，可下载 4K PNG。诗句可选唐诗、宋词、古文和日知短句。两项按北京时间零点轮换，支持单独固定、喜欢、查看历史和恢复轮换。手动换图或换句会解除该项固定。“看过的”各保留最近 300 次本机展示，“往期推荐”按日期回算 30 天，无法补录旧版本浏览历史。备份能带走收藏和这两项记录。清除站点数据会丢失未备份的记录。
- **少看术语**。模型卡先说用途并给一个例子，参数、不同文件格式和使用条件在详情里按需展开。资料不足时会标明。模型与配套流程可跳转，代码、在线应用和下载文件分别标注。工具的小版本集中在“工具更新”，同一工具的多条记录合并。
- **资讯与阅读**。首页穿插 AI、国内外要闻、电影和游戏。游戏栏目只接主机和电脑渠道，并用关键词过滤手游，规则可能漏判。电影分新闻、热映与即将上映。小说提供来源链接，另有 14 篇原创微小说按日轮换。
- **阅读设置**。10 套主题，点击与滚动反馈，收藏、主题和关键词筛选、中文与原文对照。可在“主题”里调低或关闭动效。收藏和偏好保存在本浏览器，跨设备使用时可手动导入备份。

## 图库维护

展开「图源动态」查看各站最后成功时间。「同步新图」直接查询维基共享资源，再读取后台最近发布的其他来源。网页打开时检查一次，保持前台时约每 15 分钟再查。摄影题材会轮询不同分类，切换题材可以继续探索。新增数表示本机这次新发现的作品，拍摄时间可能更早。选「浏览图库 → 只看同步」可单独查看。

- GitHub Actions 每半小时尝试运行 `python3 scripts/sync_photos.py`（Python 3.12、Node.js 22）。维基共享资源每轮检查，Flickr 间隔至少 1 小时，哈勃月图至少 12 小时，开放影片每 24 小时轮换。实际更新取决于任务排队、上游发布和访问状况。
- 后台只保存公开链接、署名和最近的检查结果到 `site/live.json`，每站最多保留 100 条。站点故障或没有合格结果时保留旧记录。浏览器校验地址与许可后合并去重，先显示可用预览，再换成已加载的新图。新图不会自动覆盖当前壁纸。
- 浏览器直接请求原站图片。自动筛选依据来源类别、署名、授权和内容标签，无法逐张人工复核。Flickr 无密钥公开页面结构若改变，需调整 `scripts/feed_flickr.py`。电影源每日核对 Xiph 的署名和原始帧清单，五部开放影片各取一帧，60 张候选每 12 天一轮。
- `site/photos/{commons,open,film,sky}.json` 和站内 556 张作品用于快速首屏、老收藏和来源不可用时的回退。浏览器保留选中、喜欢及历史中的外站图片链接和署名，不会在备份里嵌入图片文件。原站删除作品后可能无法恢复。详见[第三方来源与许可](THIRD_PARTY_NOTICES.md)。
- 本地服务运行时，`node tests/album.cjs` 使用真实站点验证同步、翻片、点选、固定和接口不可用时恢复记录。`tests/gallery.cjs` 与 `tests/browser.cjs` 单独检查无外站响应时的内置图库及阅读功能。

- `python3 scripts/photos_commons.py` 和 `python3 scripts/photos_open.py check` 核对摄影清单。两个脚本顶部有补图和添加方法。
- `python3 scripts/photos_film.py` 核对开放影片静帧，`scripts/photos_hubble.py` 按选片清单从 ESA/Hubble 获取逐张署名和图像。重新获取前后检查差异，保留历史条目。
- 更新本地图片后，用 Node.js 22 及以上安装 sharp（`npm install --no-save sharp`），再运行 `node scripts/photo_thumbs.cjs`。哈勃和维基的缓存构建也使用 sharp。
- `python3 -m unittest discover -s tests` 核对来源、许可、文件与重复图片。启动下方本地服务后，`node tests/gallery.cjs` 测试来源、题材、轮换、预览、移动端和高对比度模式。

## 内容是怎么更新的

GitHub Pages 提供网页，GitHub Actions 在每小时第 7 和 37 分钟尝试采集公开来源；可在 Actions 手动运行。GitHub 排队可能延迟，页面显示最近成功时间，超过一小时会提示滞后。“刷新”按钮读取已发布的新闻，也会触发图片同步。

新闻按 URL 去重，保留最近三个月；不把收录时间当成事件发生时间，也不为缺失日期编造新闻。开源资源有独立的 `site/discovery.json`，有数量上限；资源活跃更新不等于今天发布的新产品。HF 热度与下载量、GitHub 星标只是元数据，不是质量或实测排名。精选说明来自项目公开文档，没有逐项安装测试。开放权重、自定义许可、需申请访问的模型均应再核对模型卡。

新闻源配置在 `sources.json`，包括官方博客、媒体 RSS 和部分项目的稳定版 Release。无效日期、未来日期、预发布版本会跳过。资源目录配置在 `scripts/resource_sources.json`，涵盖文本、图像、视频、语音模型，以及 ComfyUI、自动化、Agent、本地运行等工具。抓取部分失败保留旧内容和来源状态；全部失败仍发布旧内容与失败状态，然后将任务明确标为失败。

其他栏目用 `scripts/channels.py` 单独更新 `site/channels.json`。国内外要闻来自中国新闻网，游戏来自 PlayStation 官方博客和 3DM 单机新闻，电影资讯与片单来自 1905 电影网，小说链接来自中国作家网。单个来源读不到时尽量保留旧条目，在页尾列出状态。`scripts/templates.py` 检查 Comfy-Org 的工作流是否包含有效节点与连线。

## 免费中文后台

默认使用官方 [Qwen3-4B GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF) 的 Q4_K_M 量化模型和官方 [llama.cpp](https://github.com/ggml-org/llama.cpp) 推理程序。无需付费 API、密钥或新的模型账号。约 2.5GB 的权重仅供后台处理，不发送给阅读者、不打进网站和源码压缩包；GitHub Actions 缓存下载文件。

模型与运行程序的版本、来源和 SHA-256 固定在 `scripts/translation-model.json`；下载后校验，安全解压。后台只把公开标题和摘要传给本机回环地址运行的模型。原文、日期、链接保持可查，中文整理另存，带来源哈希、版本和时间。输入内容按资料处理，不执行其中的指令；输出检查编号对齐、中文、数字、产品名和部分不受支持的未来计划。自动检查不能保证翻译没有语义偏差，可随时对照原文。

定时与手动任务每次最多整理 24 条、约 10 分钟；代码推送先验证模型，只补齐最多8条、约90秒的新稿后发布，历史重译另在后台分批进行。按批次保存，失败的单条不会挡住其他条。已有旧机译会逐步替换，页面保留实际状态和原文。翻译范围是标题与来源摘要，**不等于外链全文已翻译，也不冒充全文精读或产品实测**。已有通俗解说和原创流程图保留；详情另有网页中文阅读入口，外站可用性取决于网络。

本机后台运行需要 Python 3.12，以及 Apple Silicon macOS 或 Linux x64。Windows 上阅读网页和修改源码无需模型；批量模型整理可交给 GitHub Actions。默认自动更新使用公开仓库标准 runner，不使用付费模型或大型 runner。

```sh
python scripts/collect.py
python scripts/discover.py
python scripts/translation.py --limit 24 --seconds 600
```

GitHub API 在 Actions 中使用本次任务的短期 `GH_TOKEN`；本机可使用已经授权的官方 GitHub CLI。不要把密钥、模型缓存或个人收藏提交到仓库。许可说明见 `THIRD_PARTY_NOTICES.md`。

## 修改页面与本地预览

只改页面时不用启动模型。在源码目录运行：

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory site
```

浏览器打开 http://127.0.0.1:8080 即可修改和预览。日常阅读仍使用上面的公网网址。

## 在你自己的免费托管账号部署

1. 把源码放入你拥有的公开 GitHub 仓库，默认分支 `main`。
2. 仓库 Settings → Pages → Source 选择 GitHub Actions。
3. Actions →“更新新闻并发布网站”→ Run workflow。
4. 等任务成功，打开该仓库实际提供的 Pages URL。页面用相对路径，兼容项目子路径，无需购买域名或服务器。

阅读不依赖部署账号保持登录。公开仓库的标准 Actions 和 Pages 可以使用免费方案；限额与定时任务策略以 GitHub 当时规则为准。定时任务长期未运行时需要站长查看 Actions；不能保证平台永不漏跑。

发布使用 `scripts/deploy_pages.py`，通过官方 REST artifact 列表和 Pages 部署接口读取当前任务的上传文件，避免此前原生 deploy-pages 在此仓库错误返回空 artifact 的问题。只使用当次 `GITHUB_TOKEN` 和 OIDC，不保存凭据，等待返回成功才结束发布。

## 验证与目录

```sh
python -m unittest discover -s tests -v
python scripts/check_translation_model.py
node --check site/app.js
node --check site/studio.js
node tests/frontend.test.mjs
node tests/trail.test.mjs
node tests/scroll.test.mjs
```

`tests/frontend.test.mjs` 是 Happy DOM 的交互逻辑回归，需 Node.js 和 `work/domqa/node_modules/happy-dom`（本次验证使用 21.0.4）。可用 `npm install --prefix work/domqa --no-save happy-dom@21.0.4` 安装。它检查主题、点击反馈层、拖动、排序、筛选、详情与收藏，以及开发日志分组、待中文稿提示和旧版本保留；拖尾检查覆盖无 Canvas、轻柔／标准／关闭模式、页头与弹窗层级、停止移动后的清理；滚动检查覆盖进度、入场、返回顶部和不拦截原生滚轮，**不能替代真实浏览器的视觉和触摸体验检查**。模型检查会启动实际模型，样例不会加入公开新闻库。

- `site/`：发布的 HTML、样式、脚本、新闻和资源 JSON。`content.js` 负责新闻／工具记录分组和用途说明；`scroll.js` 负责阅读进度、入场与返回顶部。
- `scripts/core.py`、`collect.py`：RSS/Atom 采集、日期、去重与滚动保留。
- `scripts/discover.py`：公开模型／软件目录采集与失败保留。
- `scripts/editor.py`、`translation.py`：免费文字模型整理与缓存。
- `scripts/editorial-zh.json`：少量按来源摘要校订的中文稿，只匹配完全相同的来源哈希。
- `.github/workflows/news.yml`：定时采集、保存数据、发布。
- `tests/`：原文保留、错误输出隔离、资源失败保留与交互检查。

源码包不包含 `.git`、账号、密钥、模型权重和临时工作目录；可以带到其他电脑继续设计，也可以迁移到支持静态网页的托管平台。


### 本地验证星河与回看

使用 Node.js 24 与本机 Edge。Chrome 可设置环境变量 `BROWSER_CHANNEL=chrome`。浏览器测试使用独立临时环境，不会读写常用浏览器的收藏。打开静态服务后，在另一终端运行检查。

```sh
npm install --prefix work/domqa --no-save happy-dom@21.0.4 playwright-core@1.66.0
node tests/rotation.test.mjs
node tests/catalog.test.mjs
python3 -m http.server 8786 --bind 127.0.0.1 --directory site
# 另一终端
node tests/browser.cjs http://127.0.0.1:8786/ --snapshots
node tests/sky.cjs http://127.0.0.1:8786/
```

HF 详情由 `scripts/hf_resources.py` 读取与核对；`scripts/enrich_resources.py` 使用同一个免费 Qwen 模型整理中文。模型卡原文缓存只存于忽略的 `work/hf-cards/`，不发布整篇原文。中文说明绑定源文哈希；已复核的说明在 `scripts/hf_reviews.json`，源文变化后不能套用旧说明。后台每次补齐最多 8 个模型、约 4 分钟；失败单条有冷却时间，不阻塞其他资料。

HF Space 是在线演示；服务状态来自最近一次公开 API 检查，不保证打开时能立即生成，可能需要登录、排队或等待唤醒。Space 代码许可与底层模型许可分开看。工作流 JSON 会核对节点图结构，但不包含模型，未逐项执行生成或本地安装实测。

新增逻辑检查：`node tests/catalog.test.mjs` 核对格式合并与源文失效处理；Python 测试核对公开 Space、JSON 文件、失败保留与原文不进入公开载荷。前端检查同时验证切换栏目、筛选复位、鼠标悬停与被动滚动反馈，仍不能代替真实浏览器的视觉检查。

复核依据补充：对少量明确记录了支撑原句的模型条目，文档修订后只有全部支撑语句仍存在，才沿用已复核说明，并绑定当前源文哈希；若参数等支撑事实变化，则停用旧说明。此规则有参数变动的反例测试。
