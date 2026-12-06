import { useEffect, useState } from 'react';
import type { IdentityProfile } from '../../data/types';

export default function IdentitySettings({ showHeading = true, profile, onSave }: { showHeading?: boolean; profile: IdentityProfile; onSave: (value: IdentityProfile) => Promise<void> }) {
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
    {showHeading && <h3>我的身份</h3>}
    <p>写下你想让笔记呈现的身份和常写内容，之后可以随时修改。</p>
    <label htmlFor="identity-occupation">职业或身份</label>
    <input id="identity-occupation" aria-label="职业或身份" value={occupation} onChange={(event) => setOccupation(event.target.value)} />
    <label htmlFor="identity-persona">人设描述</label>
    <textarea id="identity-persona" aria-label="人设描述" rows={3} value={persona} onChange={(event) => setPersona(event.target.value)} />
    <label htmlFor="identity-topics">常写话题</label>
    <input id="identity-topics" aria-label="常写话题" value={topics} onChange={(event) => setTopics(event.target.value)} placeholder="用逗号分开" />
    <div className="settings-actions"><button type="submit">保存身份设定</button></div>
    {saved && <p role="status">身份设定已保存</p>}
  </form>;
}
