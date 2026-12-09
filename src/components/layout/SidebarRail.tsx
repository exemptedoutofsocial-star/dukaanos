import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/useTranslation';
import type { ModuleId, StoreProfile } from '../../types/domain';

export interface NavItemConfig {
  id: ModuleId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

export interface SidebarRailProps {
  /** Workspace navigation items. */
  navItems: NavItemConfig[];
  /** Currently selected workspace module. */
  activeModule: ModuleId;
  /** Active store profile displayed in the footer summary. */
  activeStore: StoreProfile;
  /** Switches the active workspace module. */
  onSelectModule: (moduleId: ModuleId) => void;
}

/**
 * Desktop left navigation rail with active page indicators and merchant GSTIN/UPI card.
 */
export function SidebarRail({
  navItems,
  activeModule,
  activeStore,
  onSelectModule,
}: SidebarRailProps) {
  const { lang, t } = useTranslation();
  const { accessMode, profile } = useAuth();

  return (
    <aside className="hidden lg:flex lg:flex-col w-[232px] shrink-0 border-r border-[#DDD6CB] bg-white p-3 justify-between">
      <nav aria-label="Workspace navigation" className="space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectModule(item.id)}
              className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#44403C] hover:bg-[#F7F5F0] hover:text-[#1C1917]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" focusable="false" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-3 text-[11px] space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="font-bold text-[#1C1917] truncate">
            {accessMode === 'verified' && profile
              ? profile.displayName
              : lang === 'hi'
              ? activeStore.ownerNameHi
              : activeStore.ownerName}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9px] font-semibold shrink-0 ${
              accessMode === 'verified'
                ? 'bg-[#ECFDF5] text-[#14532D]'
                : 'bg-white text-[#57534E] border border-[#DDD6CB]'
            }`}
          >
            {accessMode === 'verified' ? t('authVerifiedBadge') : t('authDemoBadge')}
          </span>
        </div>
        <div className="font-mono text-[#14532D] truncate">{activeStore.upiId}</div>
        <div className="font-mono text-[#57534E]">GSTIN: {activeStore.gstin}</div>
      </div>
    </aside>
  );
}
