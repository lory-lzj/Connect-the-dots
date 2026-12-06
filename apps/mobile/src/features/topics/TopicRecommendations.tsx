import type { Idea } from '../../data/types';
import type { TopicRecommendation } from './topicService';

export default function TopicRecommendations({ recommendations, ideas, loading, error, busy, onRefresh, onCreate }: {
  recommendations: TopicRecommendation[];
  ideas: Idea[];
  loading: boolean;
  error: string;
  busy: boolean;
  onRefresh: () => void;
  onCreate: (topic: TopicRecommendation, angle: string) => void;
}) {
  const ideasById = new Map(ideas.map((idea) => [idea.id, idea]));
  return <section className="topic-home">
    <div className="module-heading">
      <h3>为你延展</h3>
      <button type="button" onClick={onRefresh} disabled={loading || busy || ideas.length === 0}>{loading ? '正在整理…' : '重新找主题'}</button>
    </div>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {!ideas.length && <p className="muted-copy">先记录几条灵感，再从中寻找创作主题。</p>}
    {loading && <p role="status">正在从近期灵感中寻找主题…</p>}
    {!loading && !error && !!ideas.length && !recommendations.length && <p className="muted-copy">暂时没有找到可延展的主题。</p>}
    <div className="topic-list">{recommendations.map((topic, index) => <article className="topic-card" aria-label={topic.title} key={`${topic.title}-${index}`}>
      <h4>{topic.title}</h4>
      <div className="topic-angles">{[...new Set(topic.angles)].map((angle) => <article key={angle}>
        <p>{angle}</p><button type="button" disabled={busy} onClick={() => onCreate(topic, angle)}>用这个角度创作</button>
      </article>)}</div>
      <details><summary>参考灵感（{topic.sourceIdeaIds.length} 条）</summary>
        <ul className="topic-sources">{topic.sourceIdeaIds.map((id) => <li key={id}>{ideasById.get(id)?.content ?? '原灵感已删除'}</li>)}</ul>
      </details>
    </article>)}</div>
  </section>;
}
