import type { FermentationGroup, Idea } from '../../data/types';

export default function FermentationHome({ groups, ideas, threshold, busy, onGenerate, onRemoveIdea, onOpenDraft }: {
  groups: FermentationGroup[];
  ideas: Idea[];
  threshold: number;
  busy?: boolean;
  onGenerate: (groupId: string) => void;
  onRemoveIdea: (groupId: string, ideaId: string) => void;
  onOpenDraft: (draftId: string) => void;
}) {
  const ideasById = new Map(ideas.map((idea) => [idea.id, idea]));
  return <section className="fermentation-home">
    <p className="module-intro">相同标签的灵感归在一起，可随时点击生成笔记。</p>
    {groups.length === 0 ? <div className="empty-state"><h3>发酵池还是空的</h3><p>在灵感卡片右侧点击“发酵”，把想法放进来。</p></div> : <div className="fermentation-groups">
      {groups.map((group) => <article className={`fermentation-card fermentation-${group.status}`} aria-label={group.title} key={group.id}>
        <div className="fermentation-card-heading"><div><h3>{group.title}</h3><span>{group.ideaIds.length} / {threshold} 条灵感</span></div>
          {group.status === 'consumed' ? <span className="fermentation-status">已生成笔记</span> : group.status === 'processing' ? <span className="fermentation-status">正在整理…</span> : <button type="button" disabled={busy} onClick={() => onGenerate(group.id)}>生成笔记</button>}
        </div>
        <ul>{group.ideaIds.map((ideaId) => {
          const idea = ideasById.get(ideaId);
          return <li key={ideaId}><span>{idea?.content ?? '原灵感已删除'}</span>{group.status === 'collecting' && idea && <button type="button" aria-label={`移除灵感：${idea.content}`} disabled={busy} onClick={() => onRemoveIdea(group.id, ideaId)}>移除</button>}</li>;
        })}</ul>
        {group.status === 'consumed' && group.draftId && <button type="button" onClick={() => onOpenDraft(group.draftId!)}>查看已生成笔记</button>}
      </article>)}
    </div>}
  </section>;
}
