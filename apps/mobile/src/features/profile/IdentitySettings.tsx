import { useEffect, useState } from 'react';
import type { IdentityProfile } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

export default function IdentitySettings({ showHeading = true, profile, onSave }: { showHeading?: boolean; profile: IdentityProfile; onSave: (value: IdentityProfile) => Promise<void> }) {
  const { t } = useLanguage();
  const [occupation, setOccupation] = useState(profile.occupation);
  const [persona, setPersona] = useState(profile.persona);
  const [topics, setTopics] = useState(profile.topics.join('，'));
  const [saved, setSaved] = useState(false);
  useEffect(() => { setOccupation(profile.occupation); setPersona(profile.persona); setTopics(profile.topics.join('，')); }, [profile]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await onSave({ occupation: occupation.trim(), persona: persona.trim(), topics: topics.split(/[，,]/).map((topic) => topic.trim()).filter(Boolean) });
    setSaved(true);
  };
  return <form className="settings-section" onSubmit={submit}>
    {showHeading && <h3>{t('identity.title')}</h3>}
    <p>{t('identity.intro')}</p>
    <label htmlFor="identity-occupation">{t('identity.occupation')}</label>
    <input id="identity-occupation" aria-label={t('identity.occupation')} value={occupation} onChange={(event) => setOccupation(event.target.value)} />
    <label htmlFor="identity-persona">{t('identity.persona')}</label>
    <textarea id="identity-persona" aria-label={t('identity.persona')} rows={3} value={persona} onChange={(event) => setPersona(event.target.value)} />
    <label htmlFor="identity-topics">{t('identity.topics')}</label>
    <input id="identity-topics" aria-label={t('identity.topics')} value={topics} onChange={(event) => setTopics(event.target.value)} placeholder={t('identity.topicsPlaceholder')} />
    <div className="settings-actions"><button type="submit">{t('identity.save')}</button></div>
    {saved && <p role="status">{t('identity.saved')}</p>}
  </form>;
}
