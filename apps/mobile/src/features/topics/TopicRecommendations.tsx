import type { Idea } from '../../data/types';
import type { TopicRecommendation } from './topicService';
import { useLanguage } from '../../i18n/LanguageContext';
import type { TranslationKey } from '../../i18n/zh-CN';

export default function TopicRecommendations({ recommendations, ideas, loading, error, busy, onRefresh, onCreate }: {
  recommendations: TopicRecommendation[];
  ideas: Idea[];
  loading: boolean;
  error: TranslationKey | '';
  busy: boolean;
  onRefresh: () => void;
  onCreate: (topic: TopicRecommendation, angle: string) => void;
}) {
  const { t } = useLanguage();
  const ideasById = new Map(ideas.map((idea) => [idea.id, idea]));
  return <section className="topic-home">
    <div className="module-heading">
      <h3>{t('topic.forYou')}</h3>
      <button type="button" onClick={onRefresh} disabled={loading || busy || ideas.length === 0}>{loading ? t('topic.processing') : t('topic.refresh')}</button>
    </div>
    {error && <p className="inline-error" role="alert">{t(error)}</p>}
    {!ideas.length && <p className="muted-copy">{t('topic.needIdeasFirst')}</p>}
    {loading && <p role="status">{t('topic.searching')}</p>}
    {!loading && !error && !!ideas.length && !recommendations.length && <p className="muted-copy">{t('topic.noneFound')}</p>}
    <div className="topic-list">{recommendations.map((topic, index) => <article className="topic-card" aria-label={topic.title} key={`${topic.title}-${index}`}>
      <h4>{topic.title}</h4>
      <div className="topic-angles">{[...new Set(topic.angles)].map((angle) => <article key={angle}>
        <p>{angle}</p><button type="button" disabled={busy} onClick={() => onCreate(topic, angle)}>{t('topic.createFromAngle')}</button>
      </article>)}</div>
      <details><summary>{t('topic.sourceIdeas', { count: topic.sourceIdeaIds.length })}</summary>
        <ul className="topic-sources">{topic.sourceIdeaIds.map((id) => <li key={id}>{ideasById.get(id)?.content ?? t('topic.sourceDeleted')}</li>)}</ul>
      </details>
    </article>)}</div>
  </section>;
}
