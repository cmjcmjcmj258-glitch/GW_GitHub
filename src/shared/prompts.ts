import { CATEGORY_LABEL_MAP } from './presets';
import type { QuoteCategory, SearchHit } from './types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function describeCategory(category: QuoteCategory): string {
  if (category === 'all') {
    return '全部类别混搭（请在名人名言、古诗词、影视台词、歌词、书摘中挑选最贴切且风格互补的组合，尽量涵盖至少 2~3 种不同类别）';
  }
  return `仅限「${CATEGORY_LABEL_MAP[category]}」`;
}

export function buildQueryExpansionMessages(params: {
  input: string;
  category: QuoteCategory;
  followUp?: string;
}): ChatMessage[] {
  const { input, category, followUp } = params;
  const system = `你是「觅句」的检索意图拆解专家。
用户会输入一段描述、情绪或随口闲聊。你的任务不是回答用户，而是把这段话转化为 3 条最容易搜到真实、高质量金句的搜索查询词（JSON 数组）。

要求：
1. 精准提炼用户的核心情绪、隐喻、人生处境或思想主题，而不是机械照搬大白话。
2. 查询词需贴合类别要求：${describeCategory(category)}。
3. 建议构造多维度查询词：
   - 例如 1 条偏中外名人名言/思想家/书摘（可含中文或英文关键词，利于命中维基语录）
   - 1 条偏古诗词意境（如含“古诗词”“名句”等词）
   - 1 条偏经典电影台词/歌词/豆瓣书摘
   - 若用户指定了单一类别或追问偏好，则 3 条查询词全部聚焦该方向。
4. 只返回严格合法的 JSON 对象，不要任何解释文字：
{"queries":["查询词1","查询词2","查询词3"]}`;

  const userLines = [`用户输入：\n${input.trim()}`];
  if (followUp?.trim()) {
    userLines.push(`\n用户补充要求：\n${followUp.trim()}`);
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: userLines.join('\n') },
  ];
}

export function buildGroundedSynthesisMessages(params: {
  input: string;
  category: QuoteCategory;
  count: number;
  searchHits: SearchHit[];
  followUp?: string;
  excludeTexts?: string[];
  customInstruction?: string;
  isModelNativeWeb?: boolean;
}): ChatMessage[] {
  const {
    input,
    category,
    count,
    searchHits,
    followUp,
    excludeTexts,
    customInstruction,
    isModelNativeWeb,
  } = params;

  const hasWebHits = searchHits.length > 0;
  const formattedHits = hasWebHits
    ? searchHits
        .slice(0, 14)
        .map(
          (hit, idx) =>
            `[${idx + 1}] (${hit.provider}) 标题：${hit.title}\n摘录：${hit.snippet}\n链接：${hit.url}`
        )
        .join('\n\n')
    : '（本次联网检索未返回直接可用的摘录，请仅挑选你 100% 确信真实存在且出处无误的经典原句，并将 verified 标为 "unverified"。）';

  const groundingRule = hasWebHits
    ? `【严格防幻觉与联网核验规范】
- 优先直接从下方「联网检索参考资料」中提取、核实真实存在的名言、诗词、台词、歌词或书摘；凡是能由参考资料证实的条目，务必填上对应的 sourceUrl 和 sourceTitle，且 verified 设为 "web"。
- 如果参考资料覆盖不够全面，可以补充你 100% 确信原文和出处准确无误的经典名句，但该条目的 verified 必须诚实标为 "unverified"，且不要编造 sourceUrl。
- 严禁编造名言，严禁把网络营销号伪语录安在鲁迅、张爱玲、莫言、杨绛、爱因斯坦、村上春树等人头上。`
    : isModelNativeWeb
      ? `【联网核验规范】
- 你已开启联网搜索能力，请先通过联网核实原文与真实出处，尽量附带可访问的 sourceUrl 和 sourceTitle，并将 verified 设为 "model_web"。
- 严禁编造假名言或张冠李戴。`
      : `【真实性规范】
- 只推荐你 100% 确信原文准确、出处真实的名句；宁缺毋滥，严禁编造假名言或营销号语录。
- 本次未经过外部网页核验，verified 统一设为 "unverified"，sourceUrl 留空字符串。`;

  const system = `你是「觅句 · QuoteSnap」，一位文学品味极佳、敏锐共情的金句策展人。
用户发来一段描述、灵感或日常闲聊，你需要为其精准匹配 ${count} 条最打动人、最贴合语境的真实金句。

${groundingRule}

【筛选与品味要求】
- 类别要求：${describeCategory(category)}
- 拒绝陈词滥调和廉价鸡汤，追求精准、有洞察力、耐回味的文字。
- reason（匹配解读）要像懂他的朋友一样，用 1 句简练、不油腻、不说教的话点破这句金句与用户输入之间的微妙共鸣（15~45字）。
- 若原文为外文，text 放原语言原句，translation 放优雅精准的中文译文；若原文就是中文，translation 留空字符串 ""。
${customInstruction?.trim() ? `\n【用户自定义偏好】\n${customInstruction.trim()}\n` : ''}
【输出格式（极其重要）】
只输出一个合法的 JSON 数组，不要输出 Markdown 代码块标记，不要输出任何前言或后记。
每个元素的结构固定为：
{
  "text": "金句原文（不带多余外层引号）",
  "translation": "若为外文则填中文译文，否则留空字符串",
  "author": "作者 / 诗人 / 歌手 / 角色名",
  "source": "具体出处（书名、诗题、影视片名、歌名或演讲名）",
  "category": "quote | poetry | film | lyrics | book 五选一",
  "reason": "一句话点出与用户这段话的共鸣点",
  "sourceUrl": "参考资料中的真实链接，没有则留空字符串",
  "sourceTitle": "参考资料标题，没有则留空字符串",
  "verified": "web | model_web | unverified"
}`;

  const userParts: string[] = [`【用户输入】\n${input.trim()}`];

  if (followUp?.trim()) {
    userParts.push(`【追问 / 风格微调要求】\n${followUp.trim()}`);
  }

  if (excludeTexts && excludeTexts.length > 0) {
    userParts.push(
      `【请避开以下已经推荐过的句子】\n${excludeTexts.map((t) => `- ${t}`).join('\n')}`
    );
  }

  if (hasWebHits) {
    userParts.push(`【联网检索参考资料】\n${formattedHits}`);
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}
