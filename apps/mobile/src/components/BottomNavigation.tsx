export type MainTab = '灵感' | '笔记' | '计划' | '我的';

export default function BottomNavigation({ active, onChange }: { active: MainTab; onChange: (tab: MainTab) => void }) {
  return <nav className="bottom-navigation" aria-label="主导航">
    {(['灵感', '笔记', '计划', '我的'] as const).map((tab) => <button
      key={tab} type="button" aria-current={active === tab ? 'page' : undefined} onClick={() => onChange(tab)}
    >{tab}</button>)}
  </nav>;
}
