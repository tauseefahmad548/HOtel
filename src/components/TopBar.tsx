import { ActiveNavView } from '../types/host';

interface TopBarProps {
  activeView: ActiveNavView;
  onSelectView: (view: ActiveNavView) => void;
  onOpenAddWalkIn: () => void;
}

const NAV_ITEMS: { id: ActiveNavView; label: string }[] = [
  { id: 'board', label: 'Floor Board' },
  { id: 'main', label: 'Main Dining' },
  { id: 'patio', label: 'Patio' },
  { id: 'sections', label: 'Sections' },
  { id: 'ledger', label: 'Table Ledger' },
];

export function TopBar({ activeView, onSelectView, onOpenAddWalkIn }: TopBarProps) {
  return (
    <header className="border-b border-slate-200 bg-white md:sticky md:top-0 md:z-30">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectView('board')}
          className="whitespace-nowrap shrink-0 rounded font-display text-lg font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          Tableline
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative whitespace-nowrap shrink-0 rounded py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${
                  isActive
                    ? 'text-slate-900 after:absolute after:inset-x-0 after:-bottom-[13px] after:h-0.5 after:bg-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenAddWalkIn}
            className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            + Add Walk-In
          </button>
        </div>
      </div>

      {/* Mobile horizontal navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-5 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 text-xs font-medium transition-colors ${
                isActive
                  ? 'text-slate-900 underline decoration-2 underline-offset-8'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
