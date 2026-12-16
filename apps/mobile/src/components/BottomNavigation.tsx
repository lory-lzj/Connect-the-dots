import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/zh-CN';

export type MainTab = '灵感' | '笔记' | '计划' | '我的';

const tabKeys: Array<{ tab: MainTab; key: TranslationKey }> = [
  { tab: '灵感', key: 'nav.inspiration' },
  { tab: '笔记', key: 'nav.notes' },
  { tab: '计划', key: 'nav.plan' },
  { tab: '我的', key: 'nav.my' },
];

export default function BottomNavigation({ active, onChange }: { active: MainTab; onChange: (tab: MainTab) => void }) {
  const { t } = useLanguage();
  return <nav className="bottom-navigation" aria-label={t('nav.mainAria')}>
    {tabKeys.map(({ tab, key }) => <button
      key={tab} type="button" aria-current={active === tab ? 'page' : undefined} onClick={() => onChange(tab)}
    >{t(key)}</button>)}
  </nav>;
}
