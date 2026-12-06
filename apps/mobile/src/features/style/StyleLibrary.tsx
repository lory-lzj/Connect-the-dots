import { useState } from 'react';
import type { StyleProfile, StyleSample } from '../../data/types';
import StyleExtraction from './StyleExtraction';
import StyleTest from './StyleTest';

type Props = {
  section?: '添加风格样本' | '我的文案样本' | '已保存的风格';
  samples: StyleSample[];
  profiles: StyleProfile[];
  activeStyleProfileId: string | null;
  onAddText: (content: string) => Promise<void>;
  onReadUrl: (url: string) => Promise<{ id: string; content: string | null }>;
  onSavePastedText: (sampleId: string, content: string) => Promise<void>;
  onDeleteSample: (sampleId: string) => Promise<void>;
  onExtractStyle: (samples: string[]) => Promise<string>;
  onSaveStyle: (name: string, description: string) => Promise<StyleProfile>;
  onSelectStyle: (styleId: string) => Promise<void>;
  onDeleteStyle: (styleId: string) => Promise<void>;
  onTestStyle?: (style: StyleProfile, text: string) => Promise<string>;
};

export default function StyleLibrary(props: Props) {
  const { samples, profiles, activeStyleProfileId, onAddText, onReadUrl, onSavePastedText, onDeleteSample, onExtractStyle, onSaveStyle, onSelectStyle, onDeleteStyle, onTestStyle } = props;
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [fallbackId, setFallbackId] = useState<string | null>(null);
  const [fallbackText, setFallbackText] = useState('');
  const [createdProfiles, setCreatedProfiles] = useState<StyleProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const addText = async () => {
    if (!text.trim()) return;
    await onAddText(text.trim()); setText(''); setStatus('文案样本已保存');
  };
  const readUrl = async () => {
    if (!url.trim()) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const result = await onReadUrl(url.trim());
      setUrl('');
      if (result.content) { setFallbackId(null); setStatus('已读取网页文案'); }
      else { setFallbackId(result.id); setError('链接暂时无法读取，可以粘贴文案原文。'); }
    } catch { setError('链接暂时无法读取，可以粘贴文案原文。'); }
    finally { setBusy(false); }
  };
  const savePasted = async () => {
    if (!fallbackId || !fallbackText.trim()) return;
    await onSavePastedText(fallbackId, fallbackText.trim()); setFallbackText(''); setFallbackId(null); setError(''); setStatus('文案样本已保存');
  };
  return <div className="style-library">
    {(!props.section || props.section === '添加风格样本') && <section className="settings-section">
      {!props.section && <h3>添加风格样本</h3>}
      <label htmlFor="style-sample">粘贴自己的文案</label>
      <textarea id="style-sample" aria-label="粘贴自己的文案" rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      <button type="button" disabled={!text.trim()} onClick={() => void addText()}>保存文案样本</button>
      <label htmlFor="style-url">参考链接</label>
      <div className="inline-form"><input id="style-url" aria-label="参考链接" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="粘贴公开网页链接" /><button type="button" disabled={!url.trim() || busy} onClick={() => void readUrl()}>读取链接</button></div>
      {fallbackId && <div className="reference-fallback"><label htmlFor="style-fallback">粘贴链接中的文案</label><textarea id="style-fallback" aria-label="粘贴链接中的文案" rows={4} value={fallbackText} onChange={(event) => setFallbackText(event.target.value)} /><button type="button" disabled={!fallbackText.trim()} onClick={() => void savePasted()}>保存粘贴内容</button></div>}
    </section>}

    {(!props.section || props.section === '我的文案样本') && <section className="settings-section">
      {!props.section && <h3>我的文案样本</h3>}
      {samples.length === 0 ? <p>保存一两篇自己的文案，AI 才能总结你的表达习惯。</p> : samples.map((sample) => <article className="sample-card" key={sample.id}>
        <p>{sample.content || '等待粘贴网页文案'}</p><small>{sample.sourceType === 'url' ? sample.url : '粘贴文案'}{sample.note && ` · ${sample.note}`}</small>
        <button type="button" onClick={() => void onDeleteSample(sample.id)}>删除样本</button>
      </article>)}
      <p>提炼时会使用最近保存的 5 篇文案样本。</p>
      <StyleExtraction samples={samples.slice(0, 5).map((sample) => sample.content)} onExtract={onExtractStyle} onSave={onSaveStyle} onSaved={(profile) => setCreatedProfiles((current) => [...current.filter((item) => item.id !== profile.id), profile])} />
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
