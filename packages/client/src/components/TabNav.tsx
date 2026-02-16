export type TabId = 'search' | 'admin' | 'evaluate';

interface TabNavProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

export function TabNav({ activeTab, onTabChange }: TabNavProps) {
  return (
    <nav className="tab-nav" role="tablist" aria-label="Application sections">
      <button
        className={`tab-nav-item${activeTab === 'search' ? ' active' : ''}`}
        role="tab"
        id="search-tab"
        aria-selected={activeTab === 'search'}
        aria-controls="search-panel"
        onClick={() => onTabChange('search')}
        type="button"
      >
        Search
      </button>
      <button
        className={`tab-nav-item${activeTab === 'admin' ? ' active' : ''}`}
        role="tab"
        id="admin-tab"
        aria-selected={activeTab === 'admin'}
        aria-controls="admin-panel"
        onClick={() => onTabChange('admin')}
        type="button"
      >
        Admin
      </button>
      <button
        className={`tab-nav-item${activeTab === 'evaluate' ? ' active' : ''}`}
        role="tab"
        id="evaluate-tab"
        aria-selected={activeTab === 'evaluate'}
        aria-controls="evaluate-panel"
        onClick={() => onTabChange('evaluate')}
        type="button"
      >
        Evaluate
      </button>
    </nav>
  );
}
