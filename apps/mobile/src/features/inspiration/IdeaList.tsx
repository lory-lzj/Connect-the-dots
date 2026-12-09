import type { Idea } from '../../data/types';
import IdeaCard from './IdeaCard';

export default function IdeaList({ ideas, onOpen, onCreate, onFerment, busy }: {
  busy?: boolean;
  ideas: Idea[];
  onOpen: (idea: Idea) => void;
  onCreate: (idea: Idea) => void;
  onFerment: (idea: Idea) => void;
}) {
  if (ideas.length === 0) {
    return <section className="empty-state"><h3>还没有灵感记录</h3><p>想到什么就写一句，之后可以慢慢展开。</p></section>;
  }
  return <section className="idea-list" aria-label="最近记录">
    {ideas.map((idea) => <IdeaCard
      key={idea.id}
      idea={idea}
      onOpen={() => onOpen(idea)}
      onCreate={() => onCreate(idea)}
      onFerment={() => onFerment(idea)}
      busy={busy}
    />)}
  </section>;
}
