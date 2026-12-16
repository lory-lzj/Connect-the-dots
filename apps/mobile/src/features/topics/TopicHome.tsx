import type { Idea, Topic } from '../../data/types';
import type { TopicRecommendation } from './topicService';
import { useLanguage } from '../../i18n/LanguageContext';
import type { TranslationKey } from '../../i18n/zh-CN';

export default function TopicHome({ recommendations, savedTopics, ideas, loading, error, onRefresh, onSave, onOpen }: {
  recommendations: TopicRecommendation[]; savedTopics: Topic[]; ideas: Idea[]; loading: boolean; error: TranslationKey | '';
  onRefresh: () => void; onSave: (topic: TopicRecommendation) => void; onOpen: (topic: Topic) => void;
}) {
  const { t } = useLanguage();
  const ideasById = new Map(ideas.map((idea) => [idea.id, idea]));
  return <section className="topic-home">
    <div className="module-heading"><div><p className="module-intro">{t('topic.home.intro')}</p></div><button type="button" onClick={onRefresh} disabled={loading || ideas.length === 0}>{loading ? t('topic.processing') : t('topic.refresh')}</button></div>
    {error && <div className="inline-error" role="alert">{t(error)}{savedTopics.length > 0 && <span>{t('topic.savedStillKept')}</span>} <button type="button" onClick={onRefresh}>{t('topic.retry')}</button></div>}
    {!ideas.length && <div className="empty-state"><h3>{t('topic.emptyTitle')}</h3><p>{t('topic.emptyText')}</p></div>}
    {loading && !recommendations.length && <p role="status">{t('topic.searching')}</p>}
    {!!recommendations.length && <><h3>{t('topic.forYou')}</h3><div className="topic-list">{recommendations.map((topic) => <article className="topic-card" aria-label={topic.title} key={topic.title}>
      <h4>{topic.title}</h4><ul>{topic.angles.map((angle) => <li key={angle}>{angle}</li>)}</ul>
      <p className="source-note">{t('topic.sourcesCount', { count: topic.sourceIdeaIds.length })}</p><button type="button" onClick={() => onSave(topic)}>{t('topic.save')}</button>
    </article>)}</div></>}
    <h3>{t('topic.savedTitle')}</h3>
    {!savedTopics.length ? <p className="muted-copy">{t('topic.savedEmpty')}</p> : <div className="topic-list">{savedTopics.map((topic) => <button className="saved-topic" type="button" key={topic.id} onClick={() => onOpen(topic)}>
      <span><strong>{topic.title}</strong><small>{t('topic.anglesCount', { count: topic.angles.length })} · {topic.sourceIdeaIds.map((id) => ideasById.get(id)?.content).filter(Boolean).slice(0, 2).join('、') || t('topic.sourceDeleted')}</small></span><span aria-hidden="true">›</span>
    </button>)}</div>}
  </section>;
}
