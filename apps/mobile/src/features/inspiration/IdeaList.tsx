import type { Idea } from '../../data/types';
import IdeaCard from './IdeaCard';
import { useLanguage } from '../../i18n/LanguageContext';

export default function IdeaList({ ideas, onOpen, onCreate, onFerment, busy }: {
  busy?: boolean;
  ideas: Idea[];
  onOpen: (idea: Idea) => void;
  onCreate: (idea: Idea) => void;
  onFerment: (idea: Idea) => void;
}) {
  const { t } = useLanguage();
  if (ideas.length === 0) {
    return <section className="empty-state"><h3>{t('idea.list.emptyTitle')}</h3><p>{t('idea.list.emptyText')}</p></section>;
  }
  return <section className="idea-list" aria-label={t('idea.list.aria')}>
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
