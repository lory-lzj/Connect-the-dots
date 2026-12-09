import { useState } from 'react';

export default function IdeaComposer({ onSave, saving = false }: { onSave: (content: string) => Promise<void>; saving?: boolean }) {
  const [content, setContent] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!content.trim() || saving) return;
    await onSave(content.trim());
    setContent('');
  };
  return <form className="idea-composer" onSubmit={submit}>
    <label htmlFor="idea-input">随时记下脑子里的那句话</label>
    <textarea id="idea-input" aria-label="快速记录灵感" placeholder="一两句话就够了……" rows={3} value={content} onChange={(event) => setContent(event.target.value)} />
    <span className="composer-hint">不用整理完整，先留住灵感</span>
    <button className="composer-submit" type="submit" disabled={!content.trim() || saving}>记录灵感</button>
  </form>;
}
