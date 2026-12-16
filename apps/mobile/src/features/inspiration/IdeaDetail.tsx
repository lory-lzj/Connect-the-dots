import { useState } from 'react';
import type { Idea } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

export default function IdeaDetail({ idea, hasDrafts, onBack, onSave, onDelete }: {
  idea: Idea; hasDrafts: boolean; onBack: () => void; onSave: (content: string) => Promise<void>; onDelete: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [content, setContent] = useState(idea.content);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return <section className="idea-detail">
    <button className="text-button" type="button" onClick={onBack}>{t('idea.detail.back')}</button>
    <h3>{t('idea.detail.title')}</h3>
    {hasDrafts && <p className="notice">{t('idea.detail.referencedNotice')}</p>}
    <label htmlFor="idea-edit">{t('idea.detail.editLabel')}</label>
    <textarea id="idea-edit" aria-label={t('idea.detail.editAria')} rows={6} value={content} onChange={(event) => setContent(event.target.value)} />
    <div className="detail-actions">
      <button type="button" onClick={() => onSave(content)}>{t('idea.detail.save')}</button>
      {!confirmDelete ? <button className="danger-button" type="button" onClick={() => setConfirmDelete(true)}>{t('idea.detail.delete')}</button> : <div role="alertdialog" aria-label={t('idea.detail.confirmAria')}>
        <p>{t('idea.detail.confirmText')}</p>
        <button className="danger-button" type="button" onClick={() => void onDelete()}>{t('idea.detail.confirmDelete')}</button>
        <button type="button" onClick={() => setConfirmDelete(false)}>{t('idea.detail.cancel')}</button>
      </div>}
    </div>
  </section>;
}
