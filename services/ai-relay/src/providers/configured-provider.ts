import type { GenerationRequest } from '@connect/contracts';
import type { ChatMessage } from '../types';

const taskLabels: Record<GenerationRequest['task'], string> = {
  note: '根据素材写一篇适合社交平台发布、但仍需用户编辑的笔记。保留真实细节，不编造经历。',
  fermentation: '把多条相关灵感整理成一篇连贯、有个人感受的可编辑笔记，并保留素材中真实的信息。',
  'topic-angles': '根据素材提出 3 个具体主题，每个主题提供 3 个不同切入角度，并简述来源关联。',
  'weekly-fill': '从过往素材中选一个具体角度，生成一篇可编辑的笔记，不要声称用户经历过素材中没有的事。',
};

export function buildGenerationMessages(input: GenerationRequest): ChatMessage[] {
  const context = [input.identity ? `作者身份：${input.identity}` : '', input.style ? `写作风格参考：${input.style}` : '', input.instruction ? `补充要求：${input.instruction}` : ''].filter(Boolean).join('\n');
  const noteFormat = input.task === 'topic-angles' ? '' : '\n输出格式必须为：标题：<简短标题>，换行后正文：<完整正文>。标题不超过20字，从正文提炼真实具体的亮点，使用简短吸睛的小红书风格，禁止夸大和标题党；不要把正文当作标题，也不要用代码块包裹。正文将短灵感展开为约300至500字的完整笔记，分段清晰，围绕一个核心观点展开观察、解释和可实践的建议；素材不足时可以延展观点，禁止编造作者亲身经历、数据或效果。';
  return [
    { role: 'system', content: `你是中文内容创作助手。所有输出都是用户可编辑的草稿，绝不声称已经发布。${taskLabels[input.task]}${noteFormat}${context ? `\n${context}` : ''}` },
    { role: 'user', content: `以下是用户提供的素材，请仅据此创作：\n\n${input.text}` },
  ];
}

export function buildStyleMessages(samples: string[], instruction?: string): ChatMessage[] {
  return [
    { role: 'system', content: '分析用户提供的多篇文案，总结稳定的语气、常用词、句式与段落习惯。只给可操作的风格描述，不推断身份或加入未提供事实。' },
    { role: 'user', content: `${instruction ? `补充要求：${instruction}\n\n` : ''}文案样本：\n${samples.map((sample, index) => `样本 ${index + 1}：\n${sample}`).join('\n\n')}` },
  ];
}
