'use strict';
(() => {
  const list = [
    { id: 'tools', label: '实用工具' },
    { id: 'games', label: '游戏与开发' },
    { id: 'workflows', label: '工作流' },
    { id: 'image', label: '图像与 3D' },
    { id: 'video', label: '视频与动画' },
    { id: 'audio', label: '语音与音乐' },
    { id: 'chat', label: '对话与翻译' },
    { id: 'coding', label: '编程与智能体' },
    { id: 'deploy', label: '本地部署' },
    { id: 'data', label: '检索与训练' },
    { id: 'robotics', label: '机器人' },
  ];

  const categories = new Map(list.map(({ id, label }) => [label, id]));
  categories.set('图像与设计', 'image');
  categories.set('音频与语音', 'audio');
  categories.set('编程与 Agent', 'coding');
  categories.set('数据与训练', 'data');
  categories.set('自动化工作流', 'workflows');

  // Prefer the Hub's declared task over incidental tags such as "feature-extraction"
  // on a speech recognizer, or "image" in the name of an image-to-video model.
  function modelTopic(pipeline) {
    if (pipeline.includes('video')) return 'video';
    if (/audio|speech|voice|music/.test(pipeline)) return 'audio';
    if (pipeline === 'robotics') return 'robotics';
    if (
      /^(feature-extraction|text-ranking|sentence-similarity|token-classification|text-classification)$/.test(
        pipeline,
      )
    )
      return 'data';
    if (
      /^(text-generation|text2text-generation|image-text-to-text|translation|summarization|question-answering|conversational)$/.test(
        pipeline,
      )
    )
      return 'chat';
    if (/image|3d|depth-estimation|object-detection|mask-generation/.test(pipeline)) return 'image';
  }

  function gameTopic(name, tags, text, category) {
    if (
      /手游|手机游戏|移动端游戏|\b(?:mobile|iphone|ios|android) games?\b|\bgames? for (?:mobile|ios|android)\b/.test(
        text,
      )
    )
      return false;
    if (
      /\b(?:android|iphone|ios|mobile)\b/.test(text) &&
      !/\b(?:pc|windows|macos|linux|desktop|playstation|xbox|godot)\b/.test(text)
    )
      return false;
    return (
      category === 'games' ||
      /(?:^| )(?:game|games|gaming|game-dev|gamedev|game-development|game-engine|game-assets|godot\d?|unreal-engine|sprites)(?: |$)/.test(
        tags,
      ) ||
      /游戏(?:引擎|制作|开发|素材|精灵|美术|本地化|翻译|关卡)|电脑游戏|主机游戏|\b(?:godot|gamedev|unreal engine|pc games?|video games?|game[- ](?:assets?|development|engine|art|editor))\b/.test(
        text,
      ) ||
      /gameasset|gametranslator|lilipixel/.test(name)
    );
  }

  // Check specific tasks before broad words like "image" or "agent".
  const usage = [
    [
      'tools',
      /\b(?:cost-tracker|meeting assistant|content-creation|research-tool|token-monitor)\b|运营工作台/,
    ],
    ['data', /\b(?:dataset-preparation|data-analysis|data analysis|retrieval|rag)\b|数据集|知识库检索/],
    [
      'video',
      /\b(?:ai-video|video-generation|ltx-?2|text-to-video|image-to-video|video editing|video workbench|video workflows|minimax-?h3)\b|视频生成|视频节点|视频读写|长视频|短剧/,
    ],
    ['audio', /\b(?:tts|asr|audio-editing|text-to-speech|voice conversion)\b|语音|配音|配乐|音乐/],
    [
      'image',
      /\b(?:image|images|stable-diffusion|generative-art|face-swapping|controlnet|photoshoot)\b|图像|图片|生图|照片|立体模型/,
    ],
    [
      'coding',
      /\b(?:agent|agents|agentic|ai-coding|coder|coding|claude-code|codex|developer-tools|code-review|code-analysis|mcp)\b|编程|智能体/,
    ],
  ];

  // Only select a second topic when it describes a concrete use for the resource.
  function pair(first, second) {
    return second && second !== first ? [first, second] : [first];
  }

  function classify(item) {
    const category = categories.get(item.category);
    const model = item.kind === 'model' || item.resourceType === 'weights';
    const file = item.resourceType === 'workflow-file';
    const space = item.resourceType === 'space';
    const tags = (Array.isArray(item.tags) ? item.tags : []).join(' ').toLowerCase();
    const name = [item.originalTitle, item.title].join(' ').toLowerCase().replaceAll('_', '-');
    const purpose = item.cardHash && item.profile?.cardHash === item.cardHash ? item.profile.purpose : '';
    const description = [purpose, item.summary, item.originalSummary].join(' ').toLowerCase();
    const text = [name, tags, description].join(' ');
    const task = modelTopic(String(item.pipeline || '').toLowerCase());

    if (gameTopic(name, tags, text, category)) {
      if (file) return ['workflows', 'games'];
      if (/翻译|本地化|translator|localization/.test(text)) return ['games', 'chat'];
      if (/游戏引擎|game[- ]engine|godot engine/.test(name + ' ' + tags)) return ['games', 'coding'];
      return pair(
        'games',
        task || (/game[- ]assets?|游戏素材|pixel-art|游戏美术|sprites/.test(text) ? 'image' : null),
      );
    }

    // A mobile-only title cannot re-enter games through a generic category fallback.
    if (category === 'games') return [file ? 'workflows' : task || 'tools'];

    if (model) {
      if (
        category === 'tools' ||
        /\b(?:ocr|docling|document-parsing|document-conversion)\b|文档转换/.test(name + ' ' + tags)
      )
        return ['tools'];
      if (/\b(?:coder|coding|code-generation|code-completion)\b/.test(name)) return ['coding'];
      if (task === 'chat' && /编程|代码生成/.test(purpose)) return ['chat', 'coding'];
      if (/\b(?:safeguard|privacy-filter)\b/.test(name)) return ['tools'];
      if (task === 'audio' && /翻译|\btranslation\b|s2st/.test(text)) return ['audio', 'chat'];
      if (task === 'chat' && /speech-to-speech|voice-agent/.test(tags)) return ['chat', 'audio'];
      if (/wepocketmodel/.test(name)) return ['chat', 'data'];
      if (task || category) return [task || category];
      if (/\b(?:audio|asr|tts|speech|voice)\b|音频|语音/.test(text)) return ['audio'];
      if (/\b(?:embedding|reranker|retrieval)\b|向量检索/.test(text)) return ['data'];
      if (/\b(?:translation|conversational)\b|翻译|对话/.test(text)) return ['chat'];
      if (/\b(?:robotics|embodied-ai)\b/.test(tags)) return ['robotics'];
    }

    // The collector also labels Spaces and all topic:comfyui search hits "workflow".
    // A model manager or a demo should be found by what it does.
    if (space && (category || task)) return [category || task];
    if (category === 'tools' && !file)
      return pair('tools', /录屏|视频录制|screen recording|live streaming/.test(text) ? 'video' : null);
    if (category === 'deploy' && !file) return ['deploy', 'tools'];
    if (category === 'workflows')
      return pair('workflows', /本地部署|self-hosted-ai-starter-kit/.test(name) ? 'deploy' : null);
    if (!file && /\b(?:langflow|flowise|node-red|n8n)\b/.test(name)) return ['workflows'];
    if (
      !file &&
      !category &&
      /\b(?:llm-inference|inference engine|model-manager|gpu resource manager|package manager|comfyui-docker|local-llm|amd-gpu)\b|容器镜像|整合包下载/.test(
        text,
      )
    )
      return ['deploy', 'tools'];

    const workflow =
      !space &&
      !model &&
      (file ||
        item.resourceType === 'nodes' ||
        /comfyui|comfy-(?:mcp|cli|skills)|workflow[- ]templates?|工作流/.test(name) ||
        (item.kind === 'workflow' &&
          /comfyui (?:custom )?nodes?\b|节点扩展|\bn8n workflows?\b/.test(description)) ||
        /\b(?:custom-nodes|comfyui-nodes|n8n-workflows|flow-based-programming)\b/.test(tags));
    let topic = category;
    if (!file && /videolingo|视频字幕/.test(name)) return ['video', 'chat'];
    if (!topic) {
      const template = file && name.match(/^templates\/(audio|3d|image|video)-/);
      if (template) topic = template[1] === '3d' ? 'image' : template[1];
      else if (/\b(?:image-processing|inpainting)\b/.test(tags)) topic = 'image';
      else if (/\b(?:comfyui-mcp|comfy-mcp|comfy-skills)\b/.test(name)) topic = 'coding';
      else topic = usage.find(([, pattern]) => pattern.test(text))?.[0];
    }
    if (workflow) return pair('workflows', topic);
    if (topic)
      return pair(
        topic,
        item.kind === 'software' && !space && !['coding', 'data'].includes(topic) ? 'tools' : null,
      );
    return [item.kind === 'workflow' && !space ? 'workflows' : 'tools'];
  }

  window.RizhiTopics = { list, classify };
})();
