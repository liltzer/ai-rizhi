"""Reader-facing notes for the source charts. Never infer a score, size or benchmark."""
from __future__ import annotations

import json
import re
from pathlib import Path

from core import clean
from discover import github_item, hf_item

ROOT = Path(__file__).resolve().parent
REVIEWS = json.loads((ROOT / 'chart_notes.json').read_text())
MODEL_NOTES = json.loads((ROOT / 'chart_models.json').read_text())
SOURCES = json.loads((ROOT / 'resource_sources.json').read_text())
EXCLUDED = set(SOURCES['excludedModels'])
CONFIG = {line['repo']: line for line in SOURCES['github']}
NAME = re.compile(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+')
EXCLUDE = re.compile(
    r'uncensor|nsfw|nudes?|nudity|sexgod|sexual|porn|eroti|face.swap|heretic|girlslike|10eros|sexually.explicit|r-?18\b|deepfake|waifu|'
    r'undress|18\+|abliterat|adult.only|ai-girlfriend|futa-|jailbreak|\bcrack(ed)?\b|'
    r'0-day|zero.day|stealer|ransomware|malware|phishing|\bexploit\b|vulnerabilit|'
    r'activation.scripts|keygen|bypass|unlock(er)?\b|破解|越狱|免激活|脱衣|裸体|外挂', re.I
)
CATEGORIES = {
    '声音创作': '音频与语音', '图形创作': '图像与设计', '影像制作': '视频与动画',
    '工作流': '自动化工作流', '编程助手': '编程与 Agent',
}
# Each entry describes the task *as listed* and an example of evaluating it,
# never an assertion that a given model has been tested by us.
TASKS = {
    'image-text-to-text': ('看图问答', '给一张图，围绕图中的内容提问，得到文字回答。', '选一张桌面照片，问杯子旁边有什么，再把答案和照片逐项核对。'),
    'image-to-text': ('图片转文字', '从一张图片生成可继续整理的文字。', '先给一张清晰的室内照片，对比它写出的细节与原图。'),
    'text-generation': ('写作对话', '接收一段文字，接着写出新的内容。', '给出三句故事开头，试写两个不同的结尾，检查人物关系有没有变化。'),
    'text-to-image': ('文字生图', '把文字描述变成一张图片，适合先看构图再精修。', '试着描述雨天路口的一家小店，每次只改灯光或拍摄角度。'),
    'image-to-image': ('图片编辑', '输入已有图片，再生成修改后的版本。', '用同一张静物照试做两版画面，留意边缘、文字和小物件是否保留。'),
    'text-to-video': ('文字生视频', '根据一段文字描述生成连续画面。', '试写“纸船从左向右漂过桥洞”，看看运动方向和船的形状能否保持。'),
    'image-to-video': ('图片生视频', '从一张图出发生成一段有运动的镜头。', '给一张海边照片，看水面动起来后岸边的建筑会不会跟着变形。'),
    'image-text-to-video': ('图文生视频', '参考一张图和一段动作描述，生成动态镜头。', '用静物照配上“镜头缓慢推近”，观察物品有没有中途变形。'),
    'video-to-video': ('视频编辑', '输入现有片段，再输出调整后的画面序列。', '选一段有物体经过的短片，逐帧看前景边缘和背景是否稳定。'),
    'text-to-speech': ('文字配音', '把写好的台词读成语音，可用于旁白试音。', '按模型支持的语言准备一段带日期和问号的句子，试听停顿与读音。'),
    'text-to-audio': ('声音创作', '根据文字生成一段可试听的声音。', '先查支持音乐还是环境音，再用同一主题试两种节奏。'),
    'audio-to-audio': ('音频处理', '以一段声音作为输入，输出处理后的音频。', '先用一小段自己的录音对照处理前后的音色、杂音和停顿。'),
    'automatic-speech-recognition': ('录音转写', '把录音里的讲话整理成文字，适合做字幕初稿。', '录一句带人名和数字的短句，先检查识别结果里最容易写错的词。'),
    'audio-classification': ('声音分类', '把音频片段归到模型支持的声音类别。', '先看可识别的标签，拿两种容易混淆的声音试一试。'),
    'voice-activity-detection': ('语音检测', '在录音中标出有人说话的时间段。', '放入一段有长停顿的录音，对照说话开始和结束的时间。'),
    'sentence-similarity': ('相似句检索', '比较两段话说的是不是同一件事，即使措辞不同也能参与匹配。', '在常见问答里同时搜索“怎么退货”和“买错了能退吗”，看能否指向同一个答案。'),
    'feature-extraction': ('资料检索', '为资料提取可以相互比较的特征，可接入相近内容检索。', '先确认支持的输入，再拿两份相似资料和一份无关资料做匹配对照。'),
    'text-ranking': ('搜索排序', '给出问题和几段备选文字，判断哪些更贴题。', '把搜索到的三段说明交给它比较，看直接回答问题的那段是否排在前面。'),
    'text-classification': ('文字分类', '按既定标签判断一段文字属于哪个类别。', '先看标签含义，找几条已知分类的短句检查容易混淆的情况。'),
    'fill-mask': ('文字填空', '为句子里遮住的词提供可能的答案。', '挑一条模型支持的语言写成的句子，遮住一个名词，比较前几个候选词。'),
    'translation': ('文字翻译', '在指定的两种语言之间转换文本。', '选一句带日期和名字的短句，核对两种语言的顺序和数字是否一致。'),
    'image-feature-extraction': ('以图找图', '把图片变成可供程序比较的特征，适合搭配以图搜图工具。', '选几张同一地点的照片，看看不同角度的画面是否能排到一起。'),
    'image-classification': ('图片分类', '按支持的类别给图片贴标签。', '查看可用标签后，给同一物体拍三张不同角度的照片，比较分类是否一致。'),
    'zero-shot-image-classification': ('图片分类', '给一组候选描述，比较它们与图片的匹配程度。', '给一张湖畔照片，在“城市”“湖泊”和“森林”之间做一次匹配。'),
    'mask-generation': ('画面分区', '在画面里划出目标区域，方便后续只编辑选中的部分。', '先试背景简单的照片，再检查头发或树叶等细小边缘。'),
    'image-to-3d': ('图片转三维', '从图片中生成可换角度查看的立体内容。', '选一张单个物品的照片，转到背面，检查原图看不到的地方是否合理。'),
    'time-series-forecasting': ('走势预测', '参考按时间排列的一串数字，估算接下来的走势。', '用几周的客流记录做预测，留出最后一周核对偏差。'),
}
SPECIAL = {
    'speaker-diarization': ('区分说话人', '在多人对话里标出不同发言者的时间段。', '选一小段双人采访，核对哪些地方换了人说话。'),
    'music-generation': ('音乐创作', '把曲风或情绪等文字提示变成音乐片段。', '尝试描述一段轻快的木吉他配乐，比较不同速度和节拍带来的感受。'),
    'video-upscaler': ('视频放大', '用于视频尺寸或细节提升的配套组件。', '先确认需要配套的模型，再对比同一镜头里的小字和轮廓。'),
}
TABLE = {
    '游戏开发': '先看项目演示和运行方式，再从最小的可玩场景或示例工程入手。',
    '桌面工具': '先确认能否在你的系统运行，再找 Releases 中对应版本或项目提供的演示。',
    '图形创作': '先看项目中的效果图或示例，挑一个接近目标的场景尝试修改。',
    '影像制作': '先用一小段自有素材跑示例，检查输出尺寸和细节后再处理长片。',
    '声音创作': '先听项目中的样例，再用一小段自有素材对比结果。',
    '学习资料': '从目录里挑一个有明确目标的小节，先复现一个结果。',
    '编程助手': '在单独的演示目录里试一次小任务，核对改动文件后再用于实际项目。',
    '工作流': '从项目给出的最小流程入手，先逐步检查输入和输出。',
    '开发工具': '先阅读仓库首页的使用说明，挑一个最小示例放进独立测试项目。'
}


def permitted(row, name):
    if not NAME.fullmatch(name) or any(part in ('.','..') for part in name.split('/')):
        return False
    if any(row.get(field) for field in ('private', 'disabled', 'fork', 'archived')):
        return False
    words = [name, row.get('description') or '', *(row.get('topics') or []), *(row.get('tags') or [])]
    return name not in EXCLUDED and not EXCLUDE.search(' '.join(words))


def metadata(item, topic, title, checked, license_code):
    item.update(topic=topic, title=title, checkedAt=checked, permissive=(license_code or '').lower() in {
        'mit', 'apache-2.0', 'bsd-2-clause', 'bsd-3-clause', 'cc0-1.0'
    })
    return item


def project(row, checked, extra):
    name = row['full_name']
    if not permitted(row, name) or row.get('html_url') != 'https://github.com/' + name:
        return
    note = REVIEWS.get(name)
    if not note:
        note = extra.get(name)
    cfg = CONFIG.get(name, {})
    if not note and not cfg:
        return
    topic, summary = note or ('开发工具', cfg['summary'])
    item = github_item(row, cfg)
    item.update(summary=summary, category=cfg.get('category', CATEGORIES.get(topic, 'GitHub 软件')),
                forks=row.get('forks_count', 0), curated=name in REVIEWS or bool(cfg),
                fit=cfg.get('fit', summary.split('。')[0] + '。'),
                start=cfg.get('start', TABLE[topic]),
                requirements=cfg.get('requirements',
                    '主要使用' + row['language'] + ' 编写，具体安装步骤与依赖见项目说明。'
                    if row.get('language') else '项目未标明主要语言，先核对首页说明和许可。'),
                assetType=topic, verification='根据公开仓库简介和项目数据整理，尚未逐项安装。')
    return metadata(item, topic, name, checked, (row.get('license') or {}).get('spdx_id'))


def task_note(name, purpose, tags, gated):
    """Only describe distinguishing labels actually present on this edition."""
    owner, file = name.split('/')
    labels = {v.lower() for v in tags}
    facts = []
    languages = [v for k, v in (
        ('zh','中文'),('en','英语'),('ja','日语'),('ko','韩语'),('fr','法语'),('de','德语'),
        ('ar','阿拉伯语'),('fa','波斯语'),('hi','印地语'),('vi','越南语'),('tr','土耳其语'),
        ('th','泰语'),('es','西班牙语'),('ru','俄语')
    ) if k in labels]
    if languages:
        facts.append('标有' + '、'.join(languages[:3]) + ('等语言' if len(languages) > 3 else '标签'))
    if 'comfyui' in labels or owner == 'Comfy-Org':
        facts.append('可先找配套的节点流程')
    if 'gguf' in labels:
        facts.append('有供本地软件加载的 GGUF 文件')
    if 'streaming' in labels:
        facts.append('标注了边输入边处理的用法')
    if 'speech-recognition' in labels and 'speaker-diarization' in labels:
        facts.append('还标注了区分说话人的任务')
    if 'video-to-video' in labels:
        facts.append('还可留意已有视频的编辑用法')
    if 'video-to-audio' in labels:
        facts.append('也列出了给视频配声的用途')
    if 'quantized' in labels or re.search(r'\b(4bit|int4|fp8|nf4|nvfp4)\b', file, re.I):
        facts.append('提供压缩版本，先查设备支持情况')
    if 'preview' in file.lower():
        facts.append('仍在预览阶段')
    if gated:
        facts.insert(0, '需申请访问')
    if not facts:
        facts.append('先试作者给出的示例，再决定是否下载')
    return purpose + owner + ' 发布的这版，' + '，'.join(facts[:2]) + '。'


def model(row, checked):
    name = row['id']
    if not permitted(row, name) or row.get('gated') not in (True, False, 'manual', 'auto'):
        return
    pipeline = row.get('pipeline_tag')
    tags = row.get('tags') or []
    if 'speaker-diarization' in name.lower():
        entry = SPECIAL['speaker-diarization']
    elif pipeline == 'text-to-audio' and 'music-generation' in tags:
        entry = SPECIAL['music-generation']
    elif pipeline in ('image-to-video', 'text-to-video') and 'upscaler' in name.lower():
        entry = SPECIAL['video-upscaler']
    else:
        entry = TASKS.get(pipeline)
    if not entry:
        return
    topic, purpose, sample = entry
    if any(tag in tags for tag in ('lora', 'peft', 'adapter')) or 'lora' in name.lower():
        purpose = '这是一份用于“' + topic + '”的扩展，先确认配套的基础模型。'
    langs = [v for t, v in [('zh', '中文'), ('en','英语'), ('ja','日语'), ('ko','韩语'), ('fr','法语'), ('de','德语')] if t in tags]
    hints = []
    if 'gguf' in tags:
        hints.append('使用 GGUF 文件，先核对本地软件支持的版本和文件大小。')
    if 'comfyui' in tags:
        hints.append('带 ComfyUI 标签，可先找配套的节点流程。')
    if row.get('library_name') and not hints:
        hints.append('仓库标注的配套工具为 ' + clean(row['library_name'], 60) + '。')
    if langs:
        hints.append('语言标签含' + '、'.join(langs[:3]) + '。')
    if row['gated']:
        hints.insert(0, '下载前需要在原站申请访问。')
    item = hf_item(row, {})
    if not item:
        return
    facts = next((t[8:] for t in tags if t.startswith('license:')), '')
    if 'trendingScore' in row:
        item['trendingScore'] = row['trendingScore']
    if name in MODEL_NOTES:
        topic, purpose, sample = MODEL_NOTES[name]
    else:
        purpose = task_note(name, purpose, tags, row['gated'])
    item.update(fit=purpose, summary=purpose, start=sample,
                requirements=''.join(hints) or '先确认模型文件大小、配套软件和许可，再选择适合的版本。',
                verification='用途与示例按发布者标注的任务整理，示例仅供试用参考，未逐项运行。')
    return metadata(item, topic, name, checked, facts)
