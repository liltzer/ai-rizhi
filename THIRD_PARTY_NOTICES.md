# 第三方来源与许可

- Qwen3-4B GGUF：由 Qwen 官方模型仓库提供，Apache-2.0。本项目固定版本和权重哈希，首次运行从官方 Hugging Face 下载，不在源码或前端中分发模型权重。https://huggingface.co/Qwen/Qwen3-4B-GGUF
- llama.cpp：ggml-org 官方项目，MIT；后台从官方 GitHub Release 下载固定版本，校验 SHA-256，原发布包所附许可文件保留在缓存目录。https://github.com/ggml-org/llama.cpp
- 运行期不加载 Hugging Face 仓库提供的 Python 自定义代码；本项目只加载 GGUF 权重。
- 新闻标题、来源摘要、项目元数据和原文链接来自各公开来源，其内容和商标权归各权利人所有。AI 整理可能有误，不替代原文。
- 开源发现中的软件与模型有各自许可。公开代码、公开权重、可商用、无条件使用是不同概念；请以项目许可证或模型卡为准，目录不替项目授予许可。
- Happy DOM 仅用于本机开发逻辑验证，不进入前端或部署包。https://github.com/capricorn86/happy-dom

## 每日壁纸与缩略图

动态照片直接从图片站加载。`site/live.json` 和网页查询结果会保留每张作品的来源页、作者、许可链接与原图地址。点击壁纸下方的署名或打开图片预览可查阅。维基共享资源使用 [MediaWiki API](https://commons.wikimedia.org/w/api.php)，Flickr 依照[逐项许可](https://www.flickr.com/creativecommons/)，星空图来自 [ESA/Hubble](https://esahubble.org/images/potm/)，电影帧来自 [Xiph](https://media.xiph.org/) 的开放电影。动态图片使用原站提供的尺寸，页面按可用空间裁切显示。

### 站内备用图片

各张照片及静帧分别遵循其原许可。网站保留完整画幅的网页尺寸副本，进行了等比缩放、JPEG 或 WebP 转码与压缩，封面按窗口大小裁切显示。相同方式共享的图片及其缩略图沿用原许可。作品名称、作者、来源页、原图和逐图许可链接分别在下列清单中列出，缩略图以作品 id 命名。原作名可在预览中查看，Commons 原作名见 File 页面。作品版权归原作者所有。涉及真人的公开作品，使用时还需留意肖像和隐私等权益。

- [维基共享资源](site/photos/commons.json) 来自 [Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)。
- [Flickr 照片](site/photos/open.json) 来自 [Flickr Creative Commons](https://www.flickr.com/creativecommons/)。可用宽度约为 1000 至 1024 像素。
- [电影静帧](site/photos/film.json) 来自 [Blender Studio 开放电影](https://studio.blender.org/films/)，逐帧文件及各片授权见对应的 Xiph 分发目录与 README。真人演员的肖像权及隐私权仍予保留。
- [哈勃太空摄影](site/photos/sky.json) 采用 [ESA/Hubble 官方署名规则](https://esahubble.org/copyright/)及 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。完整署名与每张图同列。

## 站内原作与阅读来源

[故事选篇](site/story-texts.js)和[经典连读](site/classics.json)采用[中文维基文库](https://zh.wikisource.org/)贡献者校录文本，按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。本文库整理选篇、转换简体、调整分段并去除导航及部分注释。各篇标注原作者、来源链接和版本信息，原页面的历史记录列出贡献者。相关许可仅适用于相应文本。

七猫、17K 和漫漫等平台的作品由用户点击后从官方页面直接加载。本站的目录和链接不包含这些平台的小说正文或漫画图页。书刊目录中的标题、作者、链接与简短摘录归相应来源及作者所有。

## 沉浸书架的图文作品

下面的许可分别适用于对应的内容。每一篇的原文链接、作者或版本信息随目录写在 [图文数据](site/editions) 和 [经典选篇](site/classics.json) 中。阅读时点「目录与书签」里的「查看作者、原作和授权」即可查看。

- [中文维基文库](https://zh.wikisource.org/) 的古典小说和文学译作采用公开校录的简体显示，按章整理段落并略去站点导航及部分校注。新编章回保留原文链接和校录版本号。校录、改编文本按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans) 分享。
- [SCP 基金会中文分部《三句话外围》](https://scp-wiki-cn.wikidot.com/short-stories) 各篇作者、编号及原始链接见 [微小说署名](site/editions/micro.json)。为方便查找另加标题、整理段落。文本及改编使用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.zh-hans)。
- David Revoy 的 [Pepper&Carrot 中文版](https://www.peppercarrot.com/cn/webcomics/peppercarrot.html) 依照 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 保留原图。每话的翻译、绘制与其他参与者见 [分话署名与原站链接](site/editions/pepper.json)。
- Randall Munroe 的 [xkcd](https://xkcd.com/) 及 [中文汉化小站](https://xkcd.com.cn/about) 的中文图页按 [CC BY-NC 2.5](https://creativecommons.org/licenses/by-nc/2.5/) 使用，保留原图和[每篇的双语出处](site/editions/xkcd.json)。仅限署名、非商业使用。用于商业项目时需另行取得许可或移除相应图文及书架条目。
