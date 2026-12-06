import { useCallback, useEffect, useState } from 'react';
import BottomNavigation, { type MainTab } from '../components/BottomNavigation';
import FermentationToast from '../components/FermentationToast';
import { getDatabase } from '../data/db';
import type { Draft, Idea, IdentityProfile, StyleProfile, StyleSample } from '../data/types';
import IdeaComposer from '../features/inspiration/IdeaComposer';
import IdeaDetail from '../features/inspiration/IdeaDetail';
import IdeaList from '../features/inspiration/IdeaList';
import FermentationLabelDialog from '../features/fermentation/FermentationLabelDialog';
import IdentitySettings from '../features/profile/IdentitySettings';
import StyleLibrary from '../features/style/StyleLibrary';
import { readReference, parseReferenceInput, cancelReferenceRead } from '../features/style/referenceReader';
import NoteEditor from '../features/editor/NoteEditor';
import { aiClient } from '../features/ai/aiClient';
import { generateDraft, regenerateStoredDraft, type DraftGenerationApi } from '../features/ai/generationService';
import { composeGenerationContext } from '../features/ai/generationContext';
import FermentationHome from '../features/fermentation/FermentationHome';
import FermentationRules from '../features/fermentation/FermentationRules';
import { addIdeaToFermentation, getFermentationRules, listFermentationLabels, processEligibleFermentation, saveFermentationRules } from '../features/fermentation/fermentationService';
import type { FermentationGroup, FermentationRules as FermentationRulesData } from '../data/types';
import TopicRecommendations from '../features/topics/TopicRecommendations';
import { createDraftFromTopicAngle, recommendTopics, type TopicRecommendation } from '../features/topics/topicService';
import WeeklyPlanHome from '../features/plan/WeeklyPlanHome';
import { addDraftToPlan, checkAndFillWeek, getWeeklySnapshot, markPlanEntryPublished, saveWeeklyGoal, setWeeklyAutoFill, type WeeklySnapshot } from '../features/plan/weeklyPlanService';
import BackupSettings from '../features/data/BackupSettings';
import { exportBackup, restoreBackup } from '../data/backup/exportBackup';
import { shareBackupFile } from '../features/data/backupTransfer';

const notesTabs = ['笔记', '发酵', '主题'] as const;
const settingsPages = ['发酵规则', '我的身份', '添加风格样本', '我的文案样本', '已保存的风格', '数据备份与恢复'] as const;
type SettingsPage = typeof settingsPages[number];

type DataStore = Awaited<ReturnType<typeof getDatabase>>;
type AppProps = { store?: DataStore; onCreate?: (ideaId: string) => void; generationApi?: DraftGenerationApi };

export default function App({ store: providedStore, onCreate, generationApi = aiClient }: AppProps) {
  const [store, setStore] = useState<DataStore | undefined>(providedStore);
  const [activeTab, setActiveTab] = useState<MainTab>('灵感');
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null);
  const [notesTab, setNotesTab] = useState<typeof notesTabs[number]>('笔记');
  const [notes, setNotes] = useState<Draft[]>([]);
  const [fermentationIdea, setFermentationIdea] = useState<Idea | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [selectedIdeaHasDrafts, setSelectedIdeaHasDrafts] = useState(false);
  const [selectedDraft, setSelectedDraft] = useState<Draft | null>(null);
  const [generationBusy, setGenerationBusy] = useState(false);
  const [generationError, setGenerationError] = useState('');
  const [identity, setIdentity] = useState<IdentityProfile>({ occupation: '', persona: '', topics: [] });
  const [styleSamples, setStyleSamples] = useState<StyleSample[]>([]);
  const [styleProfiles, setStyleProfiles] = useState<StyleProfile[]>([]);
  const [activeStyleProfileId, setActiveStyleProfileId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [fermentationGroups, setFermentationGroups] = useState<FermentationGroup[]>([]);
  const [fermentationRules, setFermentationRules] = useState<FermentationRulesData>({ enabled: false, threshold: 3 });
  const [fermentationToastKey, setFermentationToastKey] = useState(0);
  const dismissFermentationToast = useCallback(() => setToast((current) => current === '已加入发酵' ? '' : current), []);
  const [toastDraftId, setToastDraftId] = useState<string | null>(null);
  const [topicRecommendations, setTopicRecommendations] = useState<TopicRecommendation[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [topicsError, setTopicsError] = useState('');
  const [weeklySnapshot, setWeeklySnapshot] = useState<WeeklySnapshot | null>(null);
  const [weeklyDrafts, setWeeklyDrafts] = useState<Draft[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (providedStore) { setStore(providedStore); return; }
    let mounted = true;
    getDatabase().then((database) => { if (mounted) setStore(database); }).catch(() => { if (mounted) setError('无法打开本地数据，请重新启动应用。'); });
    return () => { mounted = false; };
  }, [providedStore]);

  const refreshIdeas = useCallback(async () => {
    if (store) setIdeas(await store.ideas.list());
  }, [store]);
  useEffect(() => { void refreshIdeas(); }, [refreshIdeas]);

  const refreshFermentation = useCallback(async () => {
    if (!store) return;
    const [groups, rules] = await Promise.all([store.fermentation.listGroups(), getFermentationRules(store)]);
    setFermentationGroups(groups); setFermentationRules(rules);
  }, [store]);
  useEffect(() => { if (store && activeTab === '笔记' && notesTab === '发酵') void refreshFermentation(); }, [store, activeTab, notesTab, refreshFermentation]);

  const refreshTopics = useCallback(async () => {
    if (!store) return;
    setTopicsLoading(true); setTopicsError('');
    try {
      setTopicRecommendations(await recommendTopics(store, generationApi));
    } catch { setTopicsError('主题暂时无法加载，请检查网络后重试。'); }
    finally { setTopicsLoading(false); }
  }, [store, generationApi]);
  useEffect(() => { if (activeTab === '笔记' && notesTab === '主题') void refreshTopics(); }, [activeTab, notesTab, refreshTopics]);

  const refreshWeeklyPlan = useCallback(async () => {
    if (!store) return;
    const [snapshot, drafts] = await Promise.all([getWeeklySnapshot(store), store.drafts.list()]);
    setWeeklySnapshot(snapshot); setWeeklyDrafts(drafts);
  }, [store]);
  useEffect(() => { if (activeTab === '计划') void refreshWeeklyPlan(); }, [activeTab, refreshWeeklyPlan]);

  const refreshNotes = useCallback(async () => {
    if (store) setNotes(await store.drafts.list());
  }, [store]);
  useEffect(() => {
    if (activeTab === '笔记' && notesTab === '笔记') void refreshNotes();
  }, [activeTab, notesTab, refreshNotes]);

  const showNotes = () => {
    setSelectedIdea(null);
    setSelectedDraft(null);
    setActiveTab('笔记');
    setNotesTab('笔记');
    setSettingsPage(null);
  };

  const notifyGeneratedDraft = useCallback((draft: Draft) => {
    setToast('笔记已生成'); setToastDraftId(draft.id);
    void refreshNotes();
  }, [refreshNotes]);
  const checkAutomaticFermentation = useCallback(async () => {
    if (!store) return;
    const rules = await getFermentationRules(store);
    if (!rules.enabled) return;
    await processEligibleFermentation({ store, api: generationApi, onGenerated: notifyGeneratedDraft });
    await Promise.all([refreshFermentation(), refreshIdeas()]);
  }, [store, generationApi, notifyGeneratedDraft, refreshFermentation, refreshIdeas]);
  const checkWeeklyAutoFill = useCallback(async () => {
    if (!store) return;
    try {
      await checkAndFillWeek({ store, api: generationApi, onGenerated: notifyGeneratedDraft });
      await refreshWeeklyPlan();
    } catch { setToast('本周补稿暂时失败，请稍后重试；计划和素材仍已保留。'); }
  }, [store, generationApi, notifyGeneratedDraft, refreshWeeklyPlan]);
  useEffect(() => {
    if (!store) return;
    void checkAutomaticFermentation().catch(() => setToast('发酵整理失败，请稍后重试。'));
    void checkWeeklyAutoFill();
    const resume = () => { if (document.visibilityState === 'visible') { void checkAutomaticFermentation().catch(() => setToast('发酵整理失败，请稍后重试。')); void checkWeeklyAutoFill(); } };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [store, checkAutomaticFermentation, checkWeeklyAutoFill]);

  const refreshStyleSettings = useCallback(async () => {
    if (!store) return;
    const [profile, samples, profiles, activeId] = await Promise.all([
      store.profile.get(), store.styles.listSamples(), store.styles.listProfiles(), store.settings.get<string>('activeStyleProfileId'),
    ]);
    setIdentity(profile); setStyleSamples(samples); setStyleProfiles(profiles); setActiveStyleProfileId(activeId);
  }, [store]);
  useEffect(() => { if (activeTab === '我的') { void refreshStyleSettings(); void refreshFermentation(); } }, [activeTab, refreshStyleSettings, refreshFermentation]);

  const saveIdea = async (content: string) => {
    if (!store) return;
    await store.ideas.create({ content, tags: [] });
    await refreshIdeas();
  };
  const openIdea = async (idea: Idea) => {
    setSelectedIdea(idea);
    const drafts = await store?.drafts.list() ?? [];
    setSelectedIdeaHasDrafts(drafts.some((draft) => draft.sourceIdeaIds.includes(idea.id)));
  };
  const saveEdit = async (content: string) => {
    if (!store || !selectedIdea) return;
    const updated = await store.ideas.update(selectedIdea.id, { content });
    setSelectedIdea(updated);
    await refreshIdeas();
    setSelectedIdea(null);
  };
  const deleteIdea = async () => {
    if (!store || !selectedIdea) return;
    await store.ideas.delete(selectedIdea.id);
    await refreshIdeas();
    setSelectedIdea(null);
  };
  const loadFermentationLabels = useCallback(() => store ? listFermentationLabels(store) : Promise.resolve([]), [store]);
  const addToFermentation = async (label: string) => {
    if (!store || !fermentationIdea) return;
    await addIdeaToFermentation(store, fermentationIdea.id, label);
    setFermentationIdea(null);
    setFermentationToastKey((key) => key + 1); setToastDraftId(null);
    setToast('已加入发酵');
    await refreshFermentation();
    await checkAutomaticFermentation().catch(() => setToast('发酵整理失败，请稍后重试。'));
  };
  const removeFermentationIdea = async (groupId: string, ideaId: string) => {
    if (!store) return;
    try {
      await store.transaction(async () => {
        const current = await store.fermentation.getGroup(groupId);
        if (current?.status !== 'collecting') return;
        const group = await store.fermentation.removeIdea(groupId, ideaId);
        if (group?.ideaIds.length === 0) await store.fermentation.deleteGroup(groupId);
      });
      await refreshFermentation();
    } catch {
      setToast('暂时无法移除这条灵感，请重试。');
    }
  };
  const generateFermentationGroup = async (groupId: string) => {
    if (!store || generationBusy) return;
    setGenerationBusy(true);
    try {
      const drafts = await processEligibleFermentation({ store, api: generationApi, forceGroupId: groupId, onGenerated: notifyGeneratedDraft });
      await refreshFermentation();
      if (drafts[0]) showNotes();
    } catch { setToast('AI 服务暂时不可用，灵感仍保留在发酵池。'); }
    finally { setGenerationBusy(false); }
  };
  const createFromTopic = async (recommendation: TopicRecommendation, angle: string) => {
    if (!store || generationBusy) return;
    setGenerationBusy(true);
    try {
      const topic = await store.topics.save({ ...recommendation, angles: [angle], saved: false });
      const draft = await createDraftFromTopicAngle(store, generationApi, topic, angle);
      notifyGeneratedDraft(draft);
      showNotes();
    } catch { setToast('AI 服务暂时不可用，主题和灵感仍保存在本机。'); }
    finally { setGenerationBusy(false); }
  };
  const saveGoal = async (goal: number) => { if (!store) return; await saveWeeklyGoal(store, goal); await refreshWeeklyPlan(); };
  const toggleAutoFill = async (enabled: boolean) => { if (!store) return; await setWeeklyAutoFill(store, enabled); await refreshWeeklyPlan(); if (enabled) await checkWeeklyAutoFill(); };
  const addPlanDraft = async (draftId: string) => { if (!store || !weeklySnapshot) return; await addDraftToPlan(store, weeklySnapshot.plan, draftId); await refreshWeeklyPlan(); };
  const togglePlanPublished = async (entryId: string, published: boolean) => { if (!store) return; await markPlanEntryPublished(store, entryId, published); await refreshWeeklyPlan(); };
  const createFromIdea = async (idea: Idea) => {
    if (generationBusy) return;
    if (onCreate) { onCreate(idea.id); return; }
    if (!store) return;
    setGenerationBusy(true); setGenerationError('');
    try {
      const draft = await generateDraft({ store, api: generationApi, text: idea.content, sourceIdeaIds: [idea.id] });
      notifyGeneratedDraft(draft);
      showNotes();
    } catch (error) {
      setGenerationError(error instanceof Error && error.message.includes('暂时') ? error.message : 'AI 服务暂时不可用，已保留本地内容。');
    } finally { setGenerationBusy(false); }
  };
  const saveDraft = async (title: string, body: string) => {
    if (!store || !selectedDraft) return;
    const updated = await store.drafts.update(selectedDraft.id, { title, body });
    setSelectedDraft(updated);
    await refreshNotes();
  };
  const regenerateDraft = async () => {
    if (!store || !selectedDraft) throw new Error('DRAFT_NOT_FOUND');
    const updated = await regenerateStoredDraft(store, generationApi, selectedDraft);
    setSelectedDraft(updated);
    await refreshNotes();
    return updated;
  };

  const addStyleText = async (content: string) => {
    await store?.styles.addSample({ sourceType: 'text', content, url: null, note: '' });
    await refreshStyleSettings();
  };
  const saveStyleReference = async (input: string, content: string) => {
    if (!store) throw new Error('DATABASE_UNAVAILABLE');
    const source = parseReferenceInput(input);
    const duplicate = (await store.styles.listSamples()).some((sample) => {
      if (!sample.url) return false;
      try { const saved = parseReferenceInput(sample.url); return source.noteId ? saved.noteId === source.noteId : saved.url === source.url; }
      catch { return sample.url === source.url; }
    });
    if (duplicate) throw new Error('这篇参考文案已经保存，请在我的文案样本中查看，避免重复添加。');
    if (!content.trim() || content.length > 100_000) throw new Error('请检查文案内容和长度后重试。');
    await store.styles.addSample({ sourceType: 'url', content: content.trim(), url: source.url, note: source.isXhs ? '小红书正文' : '参考网页' });
    await refreshStyleSettings();
  };
  const extractStyle = (samples: string[]) => aiClient.extractStyle(samples);
  const saveStyleProfile = async (name: string, description: string, activate = false) => {
    if (!name.trim() || name.length > 120 || !description.trim() || description.length > 2000) throw new Error('风格名称或描述超过允许长度，请缩短后保存。');
    const saved = await (activate ? store!.styles.saveProfileAndActivate({ name, description }) : store!.styles.saveProfile({ name, description }));
    await refreshStyleSettings();
    if (activate) setActiveStyleProfileId(saved.id);
    return saved;
  };
  const selectStyleProfile = async (styleId: string) => { await store?.settings.set('activeStyleProfileId', styleId); setActiveStyleProfileId(styleId); };
  const testStyle = async (style: StyleProfile, text: string) => {
    const context = composeGenerationContext(text, identity, style);
    return generationApi.generate({ task: 'note', ...context });
  };

  const pageTitle = selectedDraft ? '笔记编辑' : settingsPage ?? activeTab;
  return <main className="app-shell" aria-label="Connect Your Dots">
    <header className="app-header">
      <div><h1>Connect Your Dots</h1><p className="eyebrow">把零散灵感，慢慢连成作品</p></div>
    </header>
    <div className="screen-content">
      <h2>{pageTitle}</h2>
      {error && <p role="alert">{error}</p>}
      {generationError && <p role="alert">{generationError}</p>}
      {!store && !error && <p role="status">正在打开本地记录…</p>}
      {store && activeTab === '我的' && (settingsPage ? <>
        <button className="text-button" type="button" onClick={() => setSettingsPage(null)}>返回我的</button>
        {settingsPage === '发酵规则' && <FermentationRules showHeading={false} rules={fermentationRules} onSave={async (value) => { await saveFermentationRules(store, value); setFermentationRules(value); await checkAutomaticFermentation(); }} />}
        {settingsPage === '数据备份与恢复' && <BackupSettings
          onExport={async () => { const backup = await exportBackup(store); await shareBackupFile(backup); }}
          onImport={async (text) => { await restoreBackup(store, text); await Promise.all([refreshIdeas(), refreshFermentation(), refreshWeeklyPlan(), refreshStyleSettings()]); }}
        />}
        {settingsPage === '我的身份' && <IdentitySettings showHeading={false} profile={identity} onSave={async (value) => { await store.profile.save(value); setIdentity(value); }} />}
        {(settingsPage === '添加风格样本' || settingsPage === '我的文案样本' || settingsPage === '已保存的风格') && <StyleLibrary key={settingsPage} section={settingsPage}
          samples={styleSamples} profiles={styleProfiles} activeStyleProfileId={activeStyleProfileId}
          onAddText={addStyleText} onReadUrl={readReference} onSaveReference={saveStyleReference}
          onReferenceSaved={() => setSettingsPage('我的文案样本')} onCancelReading={cancelReferenceRead}
          onDeleteSample={async (sampleId) => { await store.styles.deleteSample(sampleId); await refreshStyleSettings(); }}
          onEditSample={async (sampleId, content) => { if (!content.trim() || content.length > 100_000) throw new Error('请检查样本内容和长度'); await store.styles.updateSample(sampleId, { content }); await refreshStyleSettings(); }}
          onExtractStyle={extractStyle} onSaveStyle={saveStyleProfile} onSelectStyle={selectStyleProfile}
          onDeleteStyle={async (styleId) => { await store.styles.deleteProfile(styleId); await refreshStyleSettings(); }} onTestStyle={testStyle}
        />}
      </> : <div className="settings-menu">{settingsPages.map((page) => <button key={page} type="button" onClick={() => setSettingsPage(page)}><span>{page}</span><span aria-hidden="true">›</span></button>)}</div>)}
      {store && selectedDraft && <NoteEditor draft={selectedDraft} onSave={saveDraft} onRegenerate={regenerateDraft} onBack={() => setSelectedDraft(null)} />}
      {store && !selectedDraft && activeTab === '灵感' && (selectedIdea ? <IdeaDetail
        key={selectedIdea.id} idea={selectedIdea} hasDrafts={selectedIdeaHasDrafts}
        onBack={() => setSelectedIdea(null)} onSave={saveEdit} onDelete={deleteIdea}
      /> : <>
        {generationBusy ? <p className="generating-note" role="status">正在整理这条灵感…</p> : <IdeaComposer onSave={saveIdea} />}
        <div className="section-heading"><h3>最近记录</h3><span>{ideas.length} 条灵感</span></div>
        <IdeaList ideas={ideas} onOpen={(idea) => void openIdea(idea)} onCreate={(idea) => void createFromIdea(idea)} busy={generationBusy} onFerment={setFermentationIdea} />
      </>)}
      {store && !selectedDraft && activeTab === '笔记' && <>
        <nav className="notes-navigation" aria-label="笔记分类">
          {notesTabs.map((tab) => <button key={tab} type="button" aria-current={notesTab === tab ? 'page' : undefined} onClick={() => setNotesTab(tab)}>{tab}</button>)}
        </nav>
        {generationBusy && notesTab !== '笔记' && <p className="generating-note" role="status">正在生成笔记…</p>}
        {notesTab === '笔记' && <section className="notes-list" aria-label="笔记列表">
          {notes.length === 0 && <p className="muted-copy">还没有笔记。可以从灵感开始创作。</p>}
          {notes.map((draft) => <button key={draft.id} type="button" className="note-card" onClick={() => setSelectedDraft(draft)}>
            <strong>{draft.title}</strong><span>{draft.body}</span>
          </button>)}
        </section>}
        {notesTab === '主题' && <TopicRecommendations
          recommendations={topicRecommendations} ideas={ideas} loading={topicsLoading} error={topicsError} busy={generationBusy}
          onRefresh={() => void refreshTopics()} onCreate={(topic, angle) => void createFromTopic(topic, angle)}
        />}
        {notesTab === '发酵' && <FermentationHome
          groups={fermentationGroups} ideas={ideas} threshold={fermentationRules.threshold} busy={generationBusy}
          onGenerate={(groupId) => void generateFermentationGroup(groupId)} onRemoveIdea={(groupId, ideaId) => void removeFermentationIdea(groupId, ideaId)}
          onOpenDraft={(draftId) => { void store.drafts.get(draftId).then(setSelectedDraft); }}
        />}
      </>}
      {store && !selectedDraft && activeTab === '计划' && weeklySnapshot && <WeeklyPlanHome snapshot={weeklySnapshot} drafts={weeklyDrafts}
        onSaveGoal={saveGoal} onAddDraft={addPlanDraft} onTogglePublished={togglePlanPublished}
        onOpenDraft={(draftId) => { void store.drafts.get(draftId).then(setSelectedDraft); }} onSetAutoFill={toggleAutoFill}
      />}
    </div>
    <BottomNavigation active={activeTab} onChange={(tab) => { setActiveTab(tab); setSettingsPage(null); setSelectedIdea(null); setSelectedDraft(null); setGenerationError(''); }} />
    {store && fermentationIdea && <FermentationLabelDialog
      loadLabels={loadFermentationLabels} onConfirm={addToFermentation} onCancel={() => setFermentationIdea(null)}
    />}
    {toast === '已加入发酵' ? <FermentationToast key={fermentationToastKey} onDismiss={dismissFermentationToast} /> : toast && <p className="toast" role="status">{toast}{toastDraftId && <button type="button" onClick={() => { void store?.drafts.get(toastDraftId).then((draft) => { if (draft) { showNotes(); setSelectedDraft(draft); } }); }}>查看笔记</button>}<button type="button" aria-label="关闭提示" onClick={() => { setToast(''); setToastDraftId(null); }}>×</button></p>}
  </main>;
}
