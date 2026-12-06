import { useEffect, useRef, useState } from 'react';
import type { StyleProfile, StyleSample } from '../../data/types';
import StyleExtraction from './StyleExtraction';
import StyleTest from './StyleTest';

type Props = {
  section?: '添加风格样本' | '我的文案样本' | '已保存的风格';
  samples: StyleSample[];
  profiles: StyleProfile[];
  activeStyleProfileId: string | null;
  onAddText: (content: string) => Promise<void>;
  onReadUrl: (url: string) => Promise<{ url: string; content: string; partial?: boolean }>;
  onSaveReference: (url: string, content: string) => Promise<void>;
  onReferenceSaved?: () => void;
  onCancelReading?: () => void;
  onDeleteSample: (sampleId: string) => Promise<void>;
  onEditSample?: (sampleId: string, content: string) => Promise<void>;
  onExtractStyle: (samples: string[]) => Promise<string>;
  onSaveStyle: (name: string, description: string, activate?: boolean) => Promise<StyleProfile>;
  onSelectStyle: (styleId: string) => Promise<void>;
  onDeleteStyle: (styleId: string) => Promise<void>;
  onTestStyle?: (style: StyleProfile, text: string) => Promise<string>;
};

export default function StyleLibrary(props: Props) {
  const { samples, profiles, activeStyleProfileId, onAddText, onReadUrl, onSaveReference, onDeleteSample, onExtractStyle, onSaveStyle, onSelectStyle, onDeleteStyle, onTestStyle } = props;
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [fallbackText, setFallbackText] = useState('');
  const [preview, setPreview] = useState<{ url: string; content: string; partial?: boolean } | null>(null);
  const [editingSample, setEditingSample] = useState<string | null>(null);
  const [sampleText, setSampleText] = useState('');
  const [selection, setSelection] = useState<string[] | null>(null);
  const [createdProfiles, setCreatedProfiles] = useState<StyleProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const generation = useRef(0);
  const saving = useRef(false);
  const selectedIds = (selection ?? samples.filter((sample) => sample.content.trim()).slice(0, 5).map((sample) => sample.id)).filter((id) => samples.some((sample) => sample.id === id && sample.content.trim()));
  useEffect(() => () => { generation.current++; props.onCancelReading?.(); }, []);

  const addText = async () => {
    if (!text.trim()) return;
    if (saving.current) return;
    saving.current = true; setError('');
    try { await onAddText(text.trim()); setText(''); setStatus('文案样本已保存'); }
    catch (value) { setError(value instanceof Error ? value.message : '保存失败，请重试。'); }
    finally { saving.current = false; }
  };
  const readUrl = async () => {
    if (!url.trim()) return;
    const request = ++generation.current;
    setBusy(true); setError(''); setStatus(''); setPreview(null); setFallbackOpen(false);
    try {
      const result = await onReadUrl(url.trim());
      if (generation.current !== request) return;
      if (!result.content.trim()) throw new Error('没有读取到正文，可以粘贴文案原文。');
      setPreview(result); setStatus('正文已读取，请校对后保存。');
    } catch (value) { if (generation.current === request) { setFallbackOpen(true); setError(value instanceof Error ? value.message : '链接暂时无法读取，可以粘贴文案原文。'); } }
    finally { if (generation.current === request) setBusy(false); }
  };
  const saveReference = async (source: string, content: string) => {
    if (!content.trim() || saving.current) return;
    const currentPage = generation.current;
    saving.current = true; setBusy(true); setError('');
    try {
      await onSaveReference(source, content.trim());
      if (generation.current !== currentPage) return;
      setPreview(null); setUrl(''); setFallbackText(''); setFallbackOpen(false); setStatus('文案样本已保存'); props.onReferenceSaved?.();
    } catch (value) { setError(value instanceof Error ? value.message : '保存失败，已保留校对内容。'); }
    finally { saving.current = false; if (generation.current === currentPage) setBusy(false); }
  };
  return <div className="style-library">
    {(!props.section || props.section === '添加风格样本') && <section className="settings-section">
      {!props.section && <h3>添加风格样本</h3>}
      <label htmlFor="style-sample">粘贴自己的文案</label>
      <textarea id="style-sample" aria-label="粘贴自己的文案" rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      <button type="button" disabled={!text.trim()} onClick={() => void addText()}>保存文案样本</button>
      <label htmlFor="style-url">参考链接</label>
      <div className="inline-form"><input id="style-url" aria-label="参考链接" disabled={busy} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="粘贴小红书链接或完整分享文案" /><button type="button" disabled={!url.trim() || busy} onClick={() => void readUrl()}>{busy ? '处理中…' : '读取链接'}</button></div>
      <p className="field-hint">读取服务会临时处理链接，暂不识别图片内文字；校对后保存到本机。</p>
      {busy && !saving.current && <button type="button" onClick={() => { generation.current++; props.onCancelReading?.(); setBusy(false); setStatus('读取已取消'); }}>取消读取</button>}
      {preview && <div className="reference-preview"><label htmlFor="reference-content">读取结果</label><textarea id="reference-content" aria-label="读取结果" rows={9} value={preview.content} onChange={(event) => setPreview({ ...preview, content: event.target.value })} />{preview.partial && <p>正文过长，本次只读取了前一部分，请核对。</p>}<button type="button" disabled={busy || !preview.content.trim()} onClick={() => void saveReference(preview.url, preview.content)}>保存到我的文案样本</button></div>}
      {fallbackOpen && <div className="reference-fallback"><label htmlFor="style-fallback">粘贴链接中的文案</label><textarea id="style-fallback" aria-label="粘贴链接中的文案" rows={4} value={fallbackText} onChange={(event) => setFallbackText(event.target.value)} /><button type="button" disabled={busy || !fallbackText.trim()} onClick={() => void saveReference(url, fallbackText)}>保存粘贴内容</button></div>}
    </section>}

    {(!props.section || props.section === '我的文案样本') && <section className="settings-section">
      {!props.section && <h3>我的文案样本</h3>}
      {samples.length === 0 ? <p>保存一两篇自己的文案，AI 才能总结你的表达习惯。</p> : samples.map((sample) => <article className="sample-card" key={sample.id}>
        <label className="sample-selection"><input type="checkbox" aria-label={`用于提炼：${sample.id}`} checked={selectedIds.includes(sample.id)} disabled={!sample.content.trim()} onChange={(event) => {
          if (event.target.checked && selectedIds.length >= 5) { setError('每次最多选 5 篇样本'); return; }
          setSelection(event.target.checked ? [...selectedIds, sample.id] : selectedIds.filter((id) => id !== sample.id));
        }} />用于提炼</label>
        <p>{sample.content || '等待粘贴网页文案'}</p><small>{sample.sourceType === 'url' ? (() => { try { const source = new URL(sample.url ?? ''); return source.hostname + source.pathname; } catch { return '参考链接'; } })() : '粘贴文案'}{sample.note && ` · ${sample.note}`}</small>
        {sample.content.length > 8000 && <p>这篇样本超过 8000 字符，提炼前请编辑缩短，或取消勾选。</p>}
        {props.onEditSample && <button type="button" onClick={() => { setEditingSample(sample.id); setSampleText(sample.content); }}>编辑样本</button>}
        {editingSample === sample.id && <div><label htmlFor="edit-sample-text">编辑样本文案</label><textarea id="edit-sample-text" aria-label="编辑样本文案" rows={8} value={sampleText} onChange={(event) => setSampleText(event.target.value)} /><button type="button" disabled={!sampleText.trim() || busy} onClick={() => {
          setBusy(true); setError(''); void props.onEditSample?.(sample.id, sampleText.trim()).then(() => { setEditingSample(null); setStatus('样本已修改'); }).catch(() => setError('样本修改失败，已保留编辑内容。')).finally(() => setBusy(false));
        }}>保存样本修改</button></div>}
        <button type="button" onClick={() => void onDeleteSample(sample.id)}>删除样本</button>
      </article>)}
      <p>默认选中最近 5 篇有效样本，可勾选调整，每次最多 5 篇。</p>
      <p className="field-hint">点击提炼后，所选文案会通过后台发送给 AI，用于总结表达风格。</p>
      <StyleExtraction samples={samples.filter((sample) => selectedIds.includes(sample.id) && sample.content.trim()).slice(0, 5).map((sample) => sample.content)} onExtract={onExtractStyle} onSave={onSaveStyle} onSaved={(profile) => setCreatedProfiles((current) => [...current.filter((item) => item.id !== profile.id), profile])} />
    </section>}

    {(!props.section || props.section === '已保存的风格') && <section className="settings-section">
      {!props.section && <h3>已保存的风格</h3>}
      {[...profiles, ...createdProfiles.filter((item) => !profiles.some((profile) => profile.id === item.id))].map((profile) => <article className="profile-card" key={profile.id}>
        <div><strong>{profile.name}</strong>{activeStyleProfileId === profile.id && <span className="active-style">当前使用</span>}<p>{profile.description}</p></div>
        <div className="profile-actions"><button type="button" onClick={() => void onSelectStyle(profile.id)}>使用风格：{profile.name}</button><button type="button" onClick={() => void onDeleteStyle(profile.id)}>删除</button></div>
        {onTestStyle && <StyleTest profile={profile} onPreview={onTestStyle} />}
      </article>)}
      {profiles.length === 0 && createdProfiles.length === 0 && <p>还没有保存的风格描述。</p>}
    </section>}
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
