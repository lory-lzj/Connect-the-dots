import { describe, expect, it } from 'vitest';
import { buildGenerationMessages } from '../providers/configured-provider';

describe('note output format', () => {
  it.each(['note', 'fermentation', 'weekly-fill'] as const)('requests a separate short title and body for %s', (task) => {
    const messages = buildGenerationMessages({ task, text: '下班后记录两句话' });
    expect(messages[0].content).toContain('标题：');
    expect(messages[0].content).toContain('正文：');
    expect(messages[0].content).toContain('标题不超过20字');
    expect(messages[0].content).toContain('从正文提炼');
    expect(messages[0].content).toContain('小红书');
  });

  it('preserves the topic task response format instead of imposing note fields', () => {
    const messages = buildGenerationMessages({ task: 'topic-angles', text: '写作素材', instruction: '只返回 JSON' });
    expect(messages[0].content).toContain('只返回 JSON');
    expect(messages[0].content).not.toContain('标题不超过20字');
  });
});
