import { useState } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

export default function IdeaComposer({ onSave, saving = false }: { onSave: (content: string) => Promise<void>; saving?: boolean }) {
  const { t } = useLanguage();
  const [content, setContent] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!content.trim() || saving) return;
    await onSave(content.trim());
    setContent('');
  };
  return <form className="idea-composer" onSubmit={submit}>
    <label htmlFor="idea-input">{t('idea.composerLabel')}</label>
    <textarea id="idea-input" aria-label={t('idea.composerAria')} placeholder={t('idea.composerPlaceholder')} rows={3} value={content} onChange={(event) => setContent(event.target.value)} />
    <span className="composer-hint">{t('idea.composerHint')}</span>
    <button className="composer-submit" type="submit" disabled={!content.trim() || saving}>{t('idea.composerSubmit')}</button>
  </form>;
}
