import type { Idea, Topic } from '../../data/types';

export default function TopicDetail({ topic, ideas, onBack, onCreate, onUnsave }: {
  topic: Topic; ideas: Idea[]; onBack: () => void; onCreate: (angle: string) => void; onUnsave: () => void;
}) {
  const sourceIdeas = topic.sourceIdeaIds.map((id) => ideas.find((idea) => idea.id === id)).filter((idea): idea is Idea => Boolean(idea));
  return <section className="topic-detail">
    <button className="text-button" type="button" onClick={onBack}>返回主题</button>
    <h3>{topic.title}</h3>
    <p className="module-intro">选择一个角度，生成带有主题来源的可编辑笔记。</p>
    <h4>创作角度</h4>
    <div className="topic-angles">{topic.angles.map((angle) => <article key={angle}><p>{angle}</p><button type="button" onClick={() => onCreate(angle)}>用这个角度创作</button></article>)}</div>
    <h4>参考灵感</h4>
    {!sourceIdeas.length ? <p className="muted-copy">原始灵感已删除，仍可用主题角度创作。</p> : <ul className="topic-sources">{sourceIdeas.map((idea) => <li key={idea.id}>{idea.content}</li>)}</ul>}
    <button className="text-button danger-button" type="button" onClick={onUnsave}>取消收藏</button>
  </section>;
}
