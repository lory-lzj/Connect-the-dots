import type { Idea } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

const DOUGH_VARIANTS = 4;

function doughVariantIndex(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return (hash >>> 0) % DOUGH_VARIANTS;
}

export default function IdeaCard({ idea, onOpen, onCreate, onFerment, busy }: {
  busy?: boolean;
  idea: Idea; onOpen: () => void; onCreate: () => void; onFerment: () => void;
}) {
  const { t, language } = useLanguage();
  const doughNumber = doughVariantIndex(idea.id) + 1;
  return <article className="idea-card" aria-label={idea.content}>
    <div className="idea-dough-stage">
      <img
        className="idea-dough"
        src={`/assets/dough/dough-0${doughNumber}.png`}
        alt=""
        aria-hidden="true"
        draggable="false"
        loading="lazy"
      />
      <button className="idea-text-button" type="button" onClick={onOpen} aria-label={t('idea.card.openAria', { content: idea.content })}>
        <span className="idea-text">{idea.content}</span>
      </button>
    </div>
    <div className="idea-actions">
      <button type="button" onClick={onCreate} disabled={busy}>{t('idea.card.create')}</button>
      <button type="button" onClick={onFerment} disabled={busy}>{t('idea.card.ferment')}</button>
    </div>
    <div className="idea-meta">
      {idea.tags.length > 0 && <span className="idea-tags">{idea.tags.join(' · ')}</span>}
      <time dateTime={new Date(idea.createdAt).toISOString()}>{new Date(idea.createdAt).toLocaleString(language === 'en-US' ? 'en-US' : 'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
    </div>
  </article>;
}
