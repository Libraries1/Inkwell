import { Icon, type IconName } from './Art';

const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/', label: 'Library', icon: 'book' },
  { path: '/settings', label: 'Settings', icon: 'gear' },
];

/** Bottom navigation. Browse, Stats and Quick add join it when they are built (phases 4b and 5). */
export function TabBar({ path, go }: { path: string; go: (p: string) => void }) {
  return (
    <div class="tabbar">
      <nav aria-label="Main">
        {TABS.map((t) => (
          <button key={t.path} class="tab" aria-current={path === t.path ? 'page' : undefined} onClick={() => go(t.path)}>
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
