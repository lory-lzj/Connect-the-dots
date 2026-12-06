import type { IdentityProfile, StyleProfile } from '../../data/types';

export function composeGenerationContext(text: string, identity: IdentityProfile, style: Pick<StyleProfile, 'id' | 'description'> | null) {
  const identityParts = [
    identity.occupation ? `职业或身份：${identity.occupation}` : '',
    identity.persona ? `人设描述：${identity.persona}` : '',
    identity.topics.length > 0 ? `常写话题：${identity.topics.join('、')}` : '',
  ].filter(Boolean);
  return { text: text.trim(), identity: identityParts.join('\n'), style: style?.description ?? '' };
}
