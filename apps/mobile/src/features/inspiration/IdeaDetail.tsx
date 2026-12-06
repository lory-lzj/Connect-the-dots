import { useState } from 'react';
import type { Idea } from '../../data/types';

export default function IdeaDetail({ idea, hasDrafts, onBack, onSave, onDelete }: {
  idea: Idea; hasDrafts: boolean; onBack: () => void; onSave: (content: string) => Promise<void>; onDelete: () => Promise<void>;
}) {
  const [content, setContent] = useState(idea.content);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return <section className="idea-detail">
    <button className="text-button" type="button" onClick={onBack}>返回灵感</button>
    <h3>灵感详情</h3>
    {hasDrafts && <p className="notice">已有草稿引用这条灵感。删除后草稿会保留原有来源记录。</p>}
    <label htmlFor="idea-edit">编辑灵感</label>
    <textarea id="idea-edit" aria-label="编辑灵感" rows={6} value={content} onChange={(event) => setContent(event.target.value)} />
    <div className="detail-actions">
      <button type="button" onClick={() => onSave(content)}>保存修改</button>
      {!confirmDelete ? <button className="danger-button" type="button" onClick={() => setConfirmDelete(true)}>删除灵感</button> : <div role="alertdialog" aria-label="确认删除灵感">
        <p>确定删除这条灵感吗？关联的草稿仍会保留。</p>
        <button className="danger-button" type="button" onClick={() => void onDelete()}>确认删除</button>
        <button type="button" onClick={() => setConfirmDelete(false)}>取消</button>
      </div>}
    </div>
  </section>;
}
