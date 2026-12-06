import type { Idea, Topic } from '../../data/types';
import type { TopicRecommendation } from './topicService';

export default function TopicHome({ recommendations, savedTopics, ideas, loading, error, onRefresh, onSave, onOpen }: {
  recommendations: TopicRecommendation[]; savedTopics: Topic[]; ideas: Idea[]; loading: boolean; error: string;
  onRefresh: () => void; onSave: (topic: TopicRecommendation) => void; onOpen: (topic: Topic) => void;
}) {
  const ideasById = new Map(ideas.map((idea) => [idea.id, idea]));
  return <section className="topic-home">
    <div className="module-heading"><div><p className="module-intro">从最近的灵感里找出值得继续写的主题，并挑选一个具体角度。</p></div><button type="button" onClick={onRefresh} disabled={loading || ideas.length === 0}>{loading ? '正在整理…' : '重新找主题'}</button></div>
    {error && <div className="inline-error" role="alert">{error}{savedTopics.length > 0 && <span>；已收藏的主题仍保存在本机。</span>} <button type="button" onClick={onRefresh}>重试</button></div>}
    {!ideas.length && <div className="empty-state"><h3>先积累几条灵感</h3><p>记录后的想法会成为主题延展的素材。</p></div>}
    {loading && !recommendations.length && <p role="status">正在从近期灵感中寻找主题…</p>}
    {!!recommendations.length && <><h3>为你延展</h3><div className="topic-list">{recommendations.map((topic) => <article className="topic-card" aria-label={topic.title} key={topic.title}>
      <h4>{topic.title}</h4><ul>{topic.angles.map((angle) => <li key={angle}>{angle}</li>)}</ul>
      <p className="source-note">参考了 {topic.sourceIdeaIds.length} 条近期灵感</p><button type="button" onClick={() => onSave(topic)}>收藏主题</button>
    </article>)}</div></>}
    <h3>已收藏主题</h3>
    {!savedTopics.length ? <p className="muted-copy">收藏后会保存在这里，方便之后继续创作。</p> : <div className="topic-list">{savedTopics.map((topic) => <button className="saved-topic" type="button" key={topic.id} onClick={() => onOpen(topic)}>
      <span><strong>{topic.title}</strong><small>{topic.angles.length} 个创作角度 · {topic.sourceIdeaIds.map((id) => ideasById.get(id)?.content).filter(Boolean).slice(0, 2).join('、') || '来源灵感已删除'}</small></span><span aria-hidden="true">›</span>
    </button>)}</div>}
  </section>;
}
