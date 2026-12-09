import type { ModuleId } from '../../types/domain';
import type { NavItemConfig } from './SidebarRail';

export interface MobileBottomNavProps {
  /** Workspace navigation items rendered as mobile tabs. */
  navItems: NavItemConfig[];
  /** Currently active workspace module. */
  activeModule: ModuleId;
  /** Switches the active workspace module. */
  onSelectModule: (moduleId: ModuleId) => void;
}

/**
 * Fixed mobile bottom navigation bar with WCAG 52px touch targets.
 */
export function MobileBottomNav({
  navItems,
  activeModule,
  onSelectModule,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#DDD6CB] bg-white grid grid-cols-6"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = activeModule === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelectModule(item.id)}
            className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              active ? 'text-[#14532D] bg-[#ECFDF5]/60' : 'text-[#57534E]'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" focusable="false" />
            <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
