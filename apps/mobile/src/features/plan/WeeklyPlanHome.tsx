import { useState } from 'react';
import type { Draft } from '../../data/types';
import type { WeeklySnapshot } from './weeklyPlanService';
import AutoFillConsent from './AutoFillConsent';
import { useLanguage } from '../../i18n/LanguageContext';

export default function WeeklyPlanHome({ snapshot, drafts, onSaveGoal, onAddDraft, onTogglePublished, onOpenDraft, onSetAutoFill }: {
  snapshot: WeeklySnapshot; drafts: Draft[]; onSaveGoal: (goal: number) => Promise<void>; onAddDraft: (draftId: string) => Promise<void>;
  onTogglePublished: (entryId: string, published: boolean) => Promise<void>; onOpenDraft: (draftId: string) => void;
  onSetAutoFill: (enabled: boolean) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [goal, setGoal] = useState(snapshot.goal);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const planDraftIds = new Set(snapshot.entries.map((entry) => entry.draftId).filter(Boolean));
  const availableDrafts = drafts.filter((draft) => !planDraftIds.has(draft.id));
  const saveGoal = async () => { setBusy(true); try { await onSaveGoal(goal); setStatus(t('plan.goalSaved')); } finally { setBusy(false); } };
  return <section className="weekly-plan-home">
    <article className="weekly-goal-card">
      <p className="eyebrow">{t('plan.weeklyGoal')}</p><label htmlFor="weekly-goal">{t('plan.goalLabel')}</label>
      <div className="goal-control"><input id="weekly-goal" type="number" min={1} max={14} value={goal} onChange={(event) => setGoal(Number(event.target.value))} /><button type="button" disabled={busy} onClick={() => void saveGoal()}>{t('plan.saveGoal')}</button></div>
      <div className="weekly-progress" aria-label={t('plan.progressAria')}><strong>{snapshot.publishedCount} / {snapshot.goal}</strong><span>{t('plan.progressSummary', { published: snapshot.publishedCount, draft: snapshot.draftCount, remaining: snapshot.remaining })}</span><div className="progress-track"><span style={{ width: `${Math.min(100, (snapshot.publishedCount / Math.max(1, snapshot.goal)) * 100)}%` }} /></div></div>
      {status && <p role="status">{status}</p>}
    </article>
    <AutoFillConsent enabled={snapshot.plan.autoFillEnabled} busy={busy} onChange={onSetAutoFill} />
    <h3>{t('plan.weeklyTitle')}</h3>
    {!snapshot.entries.length ? <div className="empty-state"><h3>{t('plan.emptyTitle')}</h3><p>{t('plan.emptyText')}</p></div> : <div className="plan-entries">{snapshot.entries.map((entry) => <article className="plan-entry" key={entry.id}>
      <div><strong>{entry.title}</strong><span className={entry.status === 'published' ? 'published-status' : 'draft-status'}>{entry.status === 'published' ? t('plan.published') : t('plan.draft')}</span></div>
      <div className="plan-entry-actions">{entry.draftId && <button type="button" onClick={() => onOpenDraft(entry.draftId!)}>{t('plan.viewNote')}</button>}{entry.status === 'draft' ? <button type="button" onClick={() => void onTogglePublished(entry.id, true)}>{t('plan.markPublished')}</button> : <button type="button" onClick={() => void onTogglePublished(entry.id, false)}>{t('plan.markDraft')}</button>}</div>
    </article>)}</div>}
    {!!availableDrafts.length && <><h3>{t('plan.addExisting')}</h3><div className="available-drafts">{availableDrafts.map((draft) => <article key={draft.id}><span>{draft.title}</span><button type="button" onClick={() => void onAddDraft(draft.id)}>{t('plan.addToPlan')}</button></article>)}</div></>}
  </section>;
}
