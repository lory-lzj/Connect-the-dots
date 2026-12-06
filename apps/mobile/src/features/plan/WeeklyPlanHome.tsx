import { useState } from 'react';
import type { Draft } from '../../data/types';
import type { WeeklySnapshot } from './weeklyPlanService';
import AutoFillConsent from './AutoFillConsent';

export default function WeeklyPlanHome({ snapshot, drafts, onSaveGoal, onAddDraft, onTogglePublished, onOpenDraft, onSetAutoFill }: {
  snapshot: WeeklySnapshot; drafts: Draft[]; onSaveGoal: (goal: number) => Promise<void>; onAddDraft: (draftId: string) => Promise<void>;
  onTogglePublished: (entryId: string, published: boolean) => Promise<void>; onOpenDraft: (draftId: string) => void;
  onSetAutoFill: (enabled: boolean) => Promise<void>;
}) {
  const [goal, setGoal] = useState(snapshot.goal);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const planDraftIds = new Set(snapshot.entries.map((entry) => entry.draftId).filter(Boolean));
  const availableDrafts = drafts.filter((draft) => !planDraftIds.has(draft.id));
  const saveGoal = async () => { setBusy(true); try { await onSaveGoal(goal); setStatus('每周目标已保存'); } finally { setBusy(false); } };
  return <section className="weekly-plan-home">
    <article className="weekly-goal-card">
      <p className="eyebrow">本周目标</p><label htmlFor="weekly-goal">每周计划发布篇数</label>
      <div className="goal-control"><input id="weekly-goal" type="number" min={1} max={14} value={goal} onChange={(event) => setGoal(Number(event.target.value))} /><button type="button" disabled={busy} onClick={() => void saveGoal()}>保存目标</button></div>
      <div className="weekly-progress" aria-label="本周发布进度"><strong>{snapshot.publishedCount} / {snapshot.goal}</strong><span>已发布 {snapshot.publishedCount} 篇 · 草稿 {snapshot.draftCount} 篇 · 还差 {snapshot.remaining} 篇</span><div className="progress-track"><span style={{ width: `${Math.min(100, (snapshot.publishedCount / Math.max(1, snapshot.goal)) * 100)}%` }} /></div></div>
      {status && <p role="status">{status}</p>}
    </article>
    <AutoFillConsent enabled={snapshot.plan.autoFillEnabled} busy={busy} onChange={onSetAutoFill} />
    <h3>本周安排</h3>
    {!snapshot.entries.length ? <div className="empty-state"><h3>本周还没有安排</h3><p>可以把已有草稿加入计划，或等待自动补稿生成一篇。</p></div> : <div className="plan-entries">{snapshot.entries.map((entry) => <article className="plan-entry" key={entry.id}>
      <div><strong>{entry.title}</strong><span className={entry.status === 'published' ? 'published-status' : 'draft-status'}>{entry.status === 'published' ? '已发布' : '草稿'}</span></div>
      <div className="plan-entry-actions">{entry.draftId && <button type="button" onClick={() => onOpenDraft(entry.draftId!)}>查看笔记</button>}{entry.status === 'draft' ? <button type="button" onClick={() => void onTogglePublished(entry.id, true)}>标记已发布</button> : <button type="button" onClick={() => void onTogglePublished(entry.id, false)}>改回草稿</button>}</div>
    </article>)}</div>}
    {!!availableDrafts.length && <><h3>添加已有草稿</h3><div className="available-drafts">{availableDrafts.map((draft) => <article key={draft.id}><span>{draft.title}</span><button type="button" onClick={() => void onAddDraft(draft.id)}>加入本周计划</button></article>)}</div></>}
  </section>;
}
