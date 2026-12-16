import type { FermentationGroup, Idea } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

export default function FermentationHome({ groups, ideas, threshold, busy, onGenerate, onRemoveIdea, onOpenDraft }: {
  groups: FermentationGroup[];
  ideas: Idea[];
  threshold: number;
  busy?: boolean;
  onGenerate: (groupId: string) => void;
  onRemoveIdea: (groupId: string, ideaId: string) => void;
  onOpenDraft: (draftId: string) => void;
}) {
  const { t } = useLanguage();
  const ideasById = new Map(ideas.map((idea) => [idea.id, idea]));
  return <section className="fermentation-home">
    <p className="module-intro">{t('ferment.home.intro')}</p>
    {groups.length === 0 ? <div className="empty-state"><h3>{t('ferment.home.emptyTitle')}</h3><p>{t('ferment.home.emptyText')}</p></div> : <div className="fermentation-groups">
      {groups.map((group) => <article className={`fermentation-card fermentation-${group.status}`} aria-label={group.title} key={group.id}>
        <div className="fermentation-card-heading"><div><h3>{group.title}</h3><span>{t('ferment.home.ideaCount', { count: group.ideaIds.length, threshold })}</span></div>
          {group.status === 'consumed' ? <span className="fermentation-status">{t('ferment.home.consumed')}</span> : group.status === 'processing' ? <span className="fermentation-status">{t('ferment.home.processing')}</span> : <button type="button" disabled={busy} onClick={() => onGenerate(group.id)}>{t('ferment.home.generate')}</button>}
        </div>
        <ul>{group.ideaIds.map((ideaId) => {
          const idea = ideasById.get(ideaId);
          return <li key={ideaId}><span>{idea?.content ?? t('ferment.home.ideaDeleted')}</span>{group.status === 'collecting' && idea && <button type="button" aria-label={t('ferment.home.removeAria', { content: idea.content })} disabled={busy} onClick={() => onRemoveIdea(group.id, ideaId)}>{t('ferment.home.remove')}</button>}</li>;
        })}</ul>
        {group.status === 'consumed' && group.draftId && <button type="button" onClick={() => onOpenDraft(group.draftId!)}>{t('ferment.home.viewGenerated')}</button>}
      </article>)}
    </div>}
  </section>;
}
