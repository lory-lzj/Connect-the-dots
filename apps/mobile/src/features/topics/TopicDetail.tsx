import type { Idea, Topic } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

export default function TopicDetail({ topic, ideas, onBack, onCreate, onUnsave }: {
  topic: Topic; ideas: Idea[]; onBack: () => void; onCreate: (angle: string) => void; onUnsave: () => void;
}) {
  const { t } = useLanguage();
  const sourceIdeas = topic.sourceIdeaIds.map((id) => ideas.find((idea) => idea.id === id)).filter((idea): idea is Idea => Boolean(idea));
  return <section className="topic-detail">
    <button className="text-button" type="button" onClick={onBack}>{t('topic.detail.back')}</button>
    <h3>{topic.title}</h3>
    <p className="module-intro">{t('topic.detail.intro')}</p>
    <h4>{t('topic.detail.angles')}</h4>
    <div className="topic-angles">{topic.angles.map((angle) => <article key={angle}><p>{angle}</p><button type="button" onClick={() => onCreate(angle)}>{t('topic.createFromAngle')}</button></article>)}</div>
    <h4>{t('topic.detail.sourceIdeas')}</h4>
    {!sourceIdeas.length ? <p className="muted-copy">{t('topic.detail.deletedSources')}</p> : <ul className="topic-sources">{sourceIdeas.map((idea) => <li key={idea.id}>{idea.content}</li>)}</ul>}
    <button className="text-button danger-button" type="button" onClick={onUnsave}>{t('topic.detail.unsave')}</button>
  </section>;
}
