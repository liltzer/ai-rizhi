'use strict';
(() => {
  // Editorial examples. The links illustrate comparable services, not current job postings.
  const examples = {
    subtitles: ['Fiverr', 'https://www.fiverr.com/categories/video-animation/subtitles-captions'],
    storyboard: ['Fiverr', 'https://www.fiverr.com/gigs/storyboard-design'],
    audio: ['Fiverr', 'https://www.fiverr.com/categories/music-audio/audio-editing'],
    photo: ['Upwork', 'https://www.upwork.com/services/photoshop-editing'],
    forms: ['Upwork', 'https://www.upwork.com/services/browse/pdf-conversion'],
    faq: ['Upwork', 'https://www.upwork.com/services/ai-machine-learning/get/customer-service-chatbot'],
    planner: ['Notion', 'https://www.notion.com/zh-cn/help/selling-on-marketplace'],
    workflows: ['n8n', 'https://n8n.io/creators'],
  };
  const routes = [
    {
      id: 'clips',
      category: '影视剪辑',
      topic: 'video',
      example: 'subtitles',
      title: '把一场访谈剪成三条短视频',
      company: '播客和访谈团队',
      unit: '按成片条数',
      summary: '用 AI 转写访谈，挑出三个能单独讲清楚的观点。交付竖屏短片、校对过的字幕和封面。',
      sample:
        '用自己录的三分钟对谈，做一条 30 秒样片。前两秒亮出问题，保留回答的前因后果。给客户看原片时间点和成片对照。',
      first:
        '找最近还在更新长访谈、很少发竖屏片段的栏目。先给两处值得剪的时间点，谈好授权和试剪费用再动原片。',
      scope: '约定原片时长上限、成片条数、比例、字幕语言和包含的修改次数。另做横版或重选片段要单独确认。',
      check: '逐字核对人名、数字和否定词。不要为了抓眼球拼接出相反的意思。确认出镜、音乐和素材授权。',
      ask: '您好，我看了《［节目名］》，［时间点］谈到的［问题］很适合单独做一条短片。我可以先交一条带字幕的 30 秒竖版试片，按条报价。您主要发在哪个平台？',
    },
    {
      id: 'boards',
      category: '影视剪辑',
      topic: 'image',
      example: 'storyboard',
      title: '拍摄前，先给客户看一版分镜',
      company: '广告导演与小型剧组',
      unit: '按镜头组',
      summary: '把脚本拆成镜头，用 AI 画出机位和人物动作。交付带编号的分镜表，让客户提前确认怎么拍。',
      sample: '用自写的咖啡广告做六格分镜。保持杯子和人物一致，每格写清景别、动作、秒数，再剪成 15 秒预演。',
      first: '联系正在准备提案的工作室。展示同一段脚本的两种开场，问清他们缺的是提案图还是现场拍摄表。',
      scope: '先确认画风样张，再按镜头数、彩色或黑白、是否需要动态预演报价。大改脚本单算。',
      check: '确认角色和品牌素材的使用范围。检查方向、道具和机位是否连贯，写明是前期示意图。',
      ask: '您好，我能把［脚本段落］做成一组带机位和秒数的分镜。想先确认一下，您这次需要客户提案用的示意图，还是拍摄当天用的镜头表？',
    },
    {
      id: 'product',
      category: '图像设计',
      topic: 'image',
      example: 'photo',
      title: '给商品实拍图换三种使用场景',
      company: '电商店铺',
      unit: '按商品和场景数',
      summary: '保留商品实物，给同一张照片换桌面、户外和节日背景。交付可直接上架的尺寸。',
      sample: '拍一个无商标的水杯。只生成背景，再手动对齐透视、阴影和反光。把原图与三版成图并排放。',
      first: '联系有白底图、缺场景图的小店，先问清主推商品、页面尺寸和品牌色。用自己的对比图展示效果。',
      scope: '先定一个商品和一个场景，确认风格后批量做。抠图、复杂反光和多尺寸排版分开列。',
      check: '放大检查包装文字、颜色、配件和比例。画面里别出现容易被误认为随商品附送的道具。',
      ask: '您好，我可以保留［商品名］的实拍主体，为它补三种场景图。您希望用于详情页还是首页横幅？确认尺寸后我给您列一份交付清单。',
    },
    {
      id: 'posters',
      category: '图像设计',
      topic: 'image',
      example: 'photo',
      title: '把一张活动海报改成多平台套图',
      company: '小店与活动主办方',
      unit: '按一套物料',
      summary: '让 AI 补齐画面边缘，人工重排标题和时间。交付朋友圈长图、封面和现场横屏版。',
      sample: '用虚构的周末市集做一套图。统一字体和颜色，标出三个平台上可能被裁掉的区域。',
      first: '找每周都办活动的场地，给负责人看同一份文案在三种屏幕上的排版效果，争取先做一期。',
      scope: '按主视觉、适配尺寸数、源文件和改稿次数列清单。临时改时间或新增一场活动另约。',
      check: '二维码用原文件并实测扫码。地址、日期、票价由主办方确认，字体和照片先查授权。',
      ask: '您好，我可以把［活动名］的主图做成三种尺寸，统一调整文字和二维码位置。您需要覆盖哪些平台？是否还要现场大屏版本？',
    },
    {
      id: 'podcast',
      category: '语音字幕',
      topic: 'audio',
      example: 'audio',
      title: '把双人录音整理成一期播客',
      company: '独立播客主',
      unit: '按原始音频时长',
      summary: '用 AI 转录定位重复段和口误，人工处理音量、底噪和剪点。交付整期音频及带时间的章节表。',
      sample: '自己录两段音量不同的对话。选 40 秒做前后对比，保留自然停顿，附上三个可跳转的章节时间。',
      first: '给固定更新的访谈栏目展示试听对比。先问是否有分轨录音、平均时长和上线时间，再约一次试剪。',
      scope: '按原始时长、轨道数量、精剪程度和是否要文字稿报价。先听最嘈杂的一段再承诺修复范围。',
      check: '降噪过度会让人声发闷。用耳机和手机各听一遍，涉及私人对话先取得处理许可。',
      ask: '您好，我做访谈音频精剪，可以交付成片和章节时间表。方便说明一下录音时长、轨道数量和最想改善的听感问题吗？',
    },
    {
      id: 'subs',
      category: '语音字幕',
      topic: 'chat',
      example: 'subtitles',
      title: '给课程视频做双语字幕',
      company: '课程团队与讲师',
      unit: '按成片分钟',
      summary: '先转写再翻译，按讲师提供的术语表校对。交付可开关的字幕文件和带字幕样片。',
      sample: '录一分钟自己熟悉的教程，做两种语言的 SRT 文件。演示如何导入剪辑软件，检查字幕和操作同步。',
      first: '找已有外语受众的课程团队。先约一节短课，确认审核译文的人、目标语言和字幕格式。',
      scope: '把听写、翻译、第二人复核和压制成片分开报。多人重叠讲话或专业术语密集时先试做。',
      check: '只接能自行校对或有合格复核人的语言。重点回听数字、单位、专有名词和操作顺序。',
      ask: '您好，我可以为［课程］试做一节双语字幕，交付可编辑字幕和预览。有没有固定术语表？主要给哪种语言的学员看？',
    },
    {
      id: 'tables',
      category: '办公提效',
      topic: 'data',
      example: 'forms',
      title: '把一摞报价单整理成可对比的表格',
      company: '采购与运营团队',
      unit: '按版式和页数',
      summary: '让 AI 读出 PDF 里的型号、数量和单价，人工对照原页。交付能筛选的表格，标出看不清的格子。',
      sample:
        '自己做三份不同版式的虚拟报价单，统一单位，保留原页码。故意放一个模糊数字，演示如何交给人核对。',
      first: '问经常收供应商报价的工作室，每周要整理哪些字段。只拿脱敏样本，先做一页让对方验收。',
      scope: '先数版式，再看页数。写清字段、复核方式和异常页处理费。重复订单可谈每批固定交付。',
      check: '未获许可不要上传客户文件。金额、税率、单位都回查原页，缺失数字留空。',
      ask: '您好，我可以把不同供应商的报价整理成一份对照表，每行附原页码，疑点单独标出。可以先用一页脱敏样本确认字段吗？',
    },
    {
      id: 'digest',
      category: '办公提效',
      topic: 'workflows',
      example: 'workflows',
      title: '让团队每周少做一份重复周报',
      company: '运营与项目负责人',
      unit: '搭建与维护分开',
      summary: '把表单回复自动汇总，AI 整理问题和待办，人确认后再发。交付可导入的流程和操作说明。',
      sample: '用十条虚构反馈串起表单、去重和周报草稿。录屏演示正常运行、重复提交和数据为空三种情况。',
      first: '请一个固定做周报的团队演示现有步骤。只挑最费时的一步做小样，用实际省下的操作说明价值。',
      scope: '按接入的系统和步骤报价。写明账号归属、每月用量、服务费由谁承担、故障响应和后续修改范围。',
      check: '用客户授权的最小权限账号，导出前去掉密钥。数字用表格计算，外发前保留人工确认。',
      ask: '您好，您现在做周报最费时间的是复制数据、分类还是写摘要？我可以用模拟数据演示其中一步，您确认效果后再讨论接入。',
    },
    {
      id: 'faq',
      category: '应用开发',
      topic: 'coding',
      example: 'faq',
      title: '给客服做一个能查出处的问答助手',
      company: '售后与培训团队',
      unit: '按试点和后续更新',
      summary: '从批准使用的手册里找答案，附上原文位置。找不到就转人工，先在客服内部试用。',
      sample:
        '用自己写的退换货说明做样例。准备十个常见问题和五个手册没写的问题，记录答对、答错和转人工的结果。',
      first: '联系经常更新说明书的小团队，请对方选一份公开手册和五个最常被问的问题。拿着测试结果提试点。',
      scope: '先约定文档数量、接入渠道和验收问题。资料更新、使用费和系统维护另列。',
      check: '客户资料按权限隔离。退款、价格承诺与例外处理都交给人确认，旧规则下线后要重新测试。',
      ask: '您好，我想用贵团队一份公开手册做客服检索样例。每条回答会带原文位置，不确定的交回人工。您最想先测哪五个问题？',
    },
    {
      id: 'planner',
      category: '数字产品',
      topic: 'workflows',
      example: 'planner',
      title: '做一套可复用的短片策划模板',
      company: '独立创作者',
      unit: '按套销售或定制',
      summary: '把选题、脚本、分镜和素材授权检查做进同一份模板。配好 AI 提问示例，让买家从一句想法开始试填。',
      sample:
        '用一支虚构的 30 秒短片填出完整示例。再做一份空白版，附两分钟上手录屏，注明哪些步骤需要额外工具。',
      first:
        '先找三位剪辑师试用，观察他们在哪一步卡住。用一页免费样例展示完整流程，发布前核对平台的销售资格、审核和收款条件。',
      scope: '基础包包含模板、示例和使用说明。单独列出团队定制、迁移旧资料和长期维护的价格与范围。',
      check: '用一个新账号试复制和打开所有链接，清除项目隐私与密钥。标清可否商用、分享给几人、能否二次分发。',
      ask: '你好，我把短片策划做成了一份模板，能从选题一路填到分镜和素材清单。这里有一个填好的 30 秒案例。你最想省掉的是哪一步？',
    },
  ].map((r) => {
    const [platform, url] = examples[r.example];
    return {
      ...r,
      id: 'income-' + r.id,
      guide: 'income',
      eventDate: '2026-12-16',
      platform,
      sources: [{ name: platform, url }],
    };
  });

  const byId = (id) => document.getElementById(id);
  const day = 86400000;
  const localTime = (date) =>
    Number.isFinite(Date.parse(date))
      ? new Date(Date.parse(date) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
      : '';
  let items = routes,
    generated = '',
    error = '',
    category = '',
    phase = 'current',
    active = '';
  function state(a) {
    if (a.status === 'ended' || Date.parse(a.deadline) <= Date.now()) return 'ended';
    if (a.status === 'calendar') return 'calendar';
    if (
      !localTime(a.deadline) ||
      !localTime(a.checkedAt) ||
      Date.now() - Date.parse(a.checkedAt) > day * 2 ||
      error ||
      a.privateOnly ||
      !['ongoing', 'upcoming'].includes(a.status)
    )
      return 'verify';
    return 'current';
  }
  const labels = { current: '赛程内', verify: '待核对', ended: '已截止', calendar: '官方赛历' };
  function status(a) {
    const group = state(a);
    if (group !== 'current') return labels[group];
    if (a.status === 'upcoming') return '即将开始';
    const left = Date.parse(a.deadline) - Date.now();
    return left < day ? '不足 24 小时' : left < day * 8 ? '还剩 ' + Math.floor(left / day) + ' 天' : '赛程内';
  }
  async function load() {
    try {
      const res = await fetch('./contests.json?t=' + Date.now(), {
        cache: 'no-store',
        signal: window.AbortSignal?.timeout?.(9000),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (data.version !== 1 || !Array.isArray(data.items) || !localTime(data.generatedAt)) throw Error();
      const entries = data.items
        .filter(
          (a) =>
            a &&
            ['id', 'title', 'summary', 'category', 'deliverable', 'organizer', 'url'].every(
              (k) => typeof a[k] === 'string' && a[k],
            ) &&
            /^https:\/\//.test(a.url) &&
            localTime(a.checkedAt),
        )
        .map((a) => ({
          ...a,
          id: 'contest-' + a.id,
          guide: 'contests',
          eventDate: localTime(a.checkedAt).slice(0, 10),
          company: a.organizer,
          sources: [{ name: a.organizer, url: a.url }],
        }));
      if (data.items.length && !entries.length) throw Error();
      items = routes.concat(entries);
      generated = data.generatedAt;
      error = '';
    } catch {
      error = generated ? '更新失败，保留上次的赛程。' : '暂时没有读取到赛程，请稍后刷新。';
    }
  }
  const phaseGroups = () => items.filter((r) => r.guide === 'contests').map(state);
  function filters(view, { el, render }) {
    const root = byId('guide-tools');
    if (view !== active) {
      category = '';
      phase = 'current';
      active = view;
    }
    root.hidden = !['income', 'contests'].includes(view);
    if (root.hidden) return [];
    const contest = view === 'contests';
    let pool = items.filter((r) => r.guide === view);
    root.replaceChildren();
    const bar = el('div', undefined, 'guide-filter');
    function choice(text, on, cb, host) {
      const button = el('button', text);
      button.setAttribute('aria-pressed', String(on));
      button.onclick = () => {
        cb();
        render();
        Array.from(root.querySelectorAll('button'))
          .find((b) => b.textContent === text)
          ?.focus({ preventScroll: true });
      };
      host.append(button);
    }
    if (contest) {
      const phases = el('div', undefined, 'guide-phases');
      const groups = phaseGroups();
      if (!groups.includes(phase)) phase = groups[0] || 'current';
      for (const [id, label] of Object.entries(labels)) {
        const count = groups.filter((x) => x === id).length;
        if (count)
          choice(
            label + ' ' + count,
            phase === id,
            () => {
              phase = id;
              category = '';
            },
            phases,
          );
      }
      root.append(phases);
      pool = pool
        .filter((a) => state(a) === phase)
        .sort(
          (a, b) =>
            ((Date.parse(a.deadline) || Infinity) - (Date.parse(b.deadline) || Infinity)) *
            (phase === 'ended' ? -1 : 1),
        );
    }
    const categories = [...new Set(pool.map((a) => a.category))];
    if (!categories.includes(category)) category = '';
    if (categories.length) {
      for (const name of ['', ...categories])
        choice(name || '全部方向', name === category, () => (category = name), bar);
      root.append(bar);
    }
    return pool.filter((a) => !category || category === a.category);
  }
  function context(view) {
    if (view === 'income')
      return '选一项看样例怎么做、去哪里找第一单、怎么报价。每条都附一份可以改写的联系模板。';
    return (
      error ||
      (phase === 'verify'
        ? '时间或报名状态尚待确认，先到官网核对。'
        : phase === 'ended'
          ? '已过所列截止时间，留作选题参考。'
          : '时间按北京时间显示。报名与交稿日期可能不同，资格和费用请看官网。') +
        (generated ? '  ·  更新于 ' + localTime(generated) : '')
    );
  }
  function deadline(a) {
    return localTime(a.deadline)
      ? (a.deadlineLabel || '截止') + ' ' + localTime(a.deadline)
      : '截止时间请查官网';
  }
  function card(a, { card, meta, mode, read, el }) {
    const income = a.guide === 'income';
    card.dataset.guide = a.guide;
    meta.replaceChildren(el('span', income ? a.company : status(a), 'company'));
    if (!income) {
      card.dataset.phase = state(a);
      const when = el('p', deadline(a), 'guide-deadline');
      card.append(when);
    }
    mode.textContent = income ? a.unit : a.company;
    read.textContent = income ? '怎么接第一单 →' : '参赛要求 →';
  }
  function open(a, { el, safeURL, browse }) {
    const income = a.guide === 'income';
    const dialog = byId('detail'),
      body = byId('detail-body');
    byId('detail-label').textContent = income ? '第一单怎么做' : '参赛须知';
    const info = el('div', undefined, 'guide-info');
    body.replaceChildren(
      el('div', a.category + ' · ' + a.company, 'meta'),
      el('h2', a.title),
      el('p', a.summary, 'lead'),
      info,
    );
    const block = (heading, text) => {
      const section = el('section');
      section.append(el('h3', heading), el('p', text));
      info.append(section);
    };
    const actions = el('div', undefined, 'guide-actions');
    if (income) {
      block('先做一份样例', a.sample);
      block('第一单去哪里找', a.first);
      block('报价 · ' + a.unit, a.scope);
      block('交付前确认', a.check);
      const sample = el('div', undefined, 'guide-pitch'),
        copy = el('button', '复制模板', 'text-button');
      sample.append(el('h3', '第一条消息怎么写'), el('p', a.ask), copy);
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(a.ask);
          copy.textContent = '已复制，请按实际情况修改';
        } catch {
          const range = document.createRange();
          range.selectNodeContents(sample.querySelector('p'));
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
          copy.textContent = '文字已选中，请手动复制';
        }
      };
      info.append(sample);
      const tools = el('button', '查看相关开源工具 →', 'resource-launch');
      tools.onclick = () => {
        dialog.close();
        browse(a.topic);
      };
      actions.append(tools);
    } else {
      block(
        status(a) + ' · ' + deadline(a) + (localTime(a.deadline) ? '（北京时间）' : ''),
        '上次核对 ' + localTime(a.checkedAt) + '。报名前确认地区、年龄或学生身份、费用和作品授权要求。',
      );
      block('需要交什么', a.deliverable);
    }
    const link = el(
      'a',
      income
        ? a.platform === 'Notion'
          ? '查看模板销售说明 ↗'
          : a.platform === 'n8n'
            ? '看 n8n 创作者案例 ↗'
            : '看 ' + a.platform + ' 同类服务 ↗'
        : '查看官方赛页 ↗',
      'resource-launch',
    );
    link.href = safeURL(a.sources[0].url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    actions.append(link);
    body.append(actions);
    if (income) body.append(el('p', '以上是试做建议。实际接单和收入取决于需求与交付。', 'guide-note'));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  window.RizhiGuide = {
    load,
    filters,
    context,
    card,
    open,
    state,
    get items() {
      return items;
    },
    get revision() {
      return [generated, error, phaseGroups()];
    },
  };
})();
