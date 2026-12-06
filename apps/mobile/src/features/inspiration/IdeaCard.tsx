import type { Idea } from '../../data/types';

export default function IdeaCard({ idea, onOpen, onCreate, onFerment, busy }: {
  busy?: boolean;
  idea: Idea; onOpen: () => void; onCreate: () => void; onFerment: () => void;
}) {
  return <article className="idea-card" aria-label={idea.content}>
    <button className="idea-content" type="button" onClick={onOpen} aria-label={`打开灵感：${idea.content}`}>
      <span>{idea.content}</span>
      {idea.tags.length > 0 && <span className="idea-tags">{idea.tags.join(' · ')}</span>}
      <time dateTime={new Date(idea.createdAt).toISOString()}>{new Date(idea.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
    </button>
    <div className="idea-actions">
      <button type="button" onClick={onCreate} disabled={busy}>创作</button>
      <button type="button" onClick={onFerment} disabled={busy}>发酵</button>
    </div>
  </article>;
}
