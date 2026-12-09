import {
  Compass,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Store,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/useTranslation';
import type { StoreProfile } from '../../types/domain';
import { speakReadout } from '../../utils/safeStorage';
import { PWAInstallButton } from '../PWAInstallButton';

export interface TopNavHeaderProps {
  /** All available store profiles in the workspace. */
  stores: StoreProfile[];
  /** Currently active store profile. */
  activeStore: StoreProfile;
  /** Switches the active store profile. */
  onSelectStore: (storeId: string) => void;
  /** Whether spoken readout is active. */
  voiceReadoutEnabled: boolean;
  /** Toggles spoken readout mode. */
  onToggleVoiceReadout: () => void;
  /** Whether WCAG high-contrast A+ mode is active. */
  largeTextEnabled: boolean;
  /** Toggles high-contrast large text mode. */
  onToggleLargeText: () => void;
  /** Whether the 90-second evaluator walkthrough bar is visible. */
  walkthroughOpen: boolean;
  /** Reopens the evaluator walkthrough bar. */
  onReopenWalkthrough: () => void;
  /** Current online/offline status. */
  isOnline: boolean;
  /** Whether offline mode is being simulated manually. */
  simulatedOffline: boolean;
  /** Toggles simulated offline mode. */
  onToggleSimulatedOffline: () => void;
  /** Number of items queued in IndexedDB for sync. */
  offlineQueueLength: number;
  /** Whether IndexedDB sync is currently running. */
  isSyncing: boolean;
  /** Triggers manual offline queue synchronization. */
  onSyncNow: () => void;
  /** Whether the diagnostics drawer is currently open. */
  diagnosticsOpen: boolean;
  /** Opens the system diagnostics drawer. */
  onOpenDiagnostics: () => void;
  /** Resets workspace demo data to initial state. */
  onResetDemo: () => void;
}

/**
 * Sticky application header with store switcher, EN/HI toggle, accessibility controls,
 * offline-sync status, diagnostics trigger, and merchant session menu.
 */
export function TopNavHeader({
  stores,
  activeStore,
  onSelectStore,
  voiceReadoutEnabled,
  onToggleVoiceReadout,
  largeTextEnabled,
  onToggleLargeText,
  walkthroughOpen,
  onReopenWalkthrough,
  isOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  offlineQueueLength,
  isSyncing,
  onSyncNow,
  diagnosticsOpen,
  onOpenDiagnostics,
  onResetDemo,
}: TopNavHeaderProps) {
  const { lang, setLang, t } = useTranslation();
  const { accessMode, profile, openAuthScreen, signOut } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-[#DDD6CB] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-md bg-[#14532D] flex items-center justify-center text-white font-bold text-sm font-mono">
              D
            </div>
            <span className="font-bold text-sm tracking-tight text-[#1C1917]">{t('appName')}</span>
          </div>

          <div className="h-5 w-px bg-[#DDD6CB] hidden sm:block" aria-hidden="true" />

          <div className="flex items-center gap-1.5 min-w-0">
            <Store className="w-4 h-4 text-[#57534E] shrink-0 hidden sm:block" aria-hidden="true" focusable="false" />
            <select
              aria-label={t('switchStoreAria')}
              value={activeStore.id}
              onChange={(e) => onSelectStore(e.target.value)}
              className="max-w-[180px] sm:max-w-[220px] truncate rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917]"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {lang === 'hi' ? s.shortNameHi : s.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label={t('languageToggleAria')}
            className="inline-flex rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-0.5 text-xs"
          >
            {(['en', 'hi'] as const).map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
                className={`rounded px-2 py-1 font-semibold transition-colors ${
                  lang === code ? 'bg-[#14532D] text-white' : 'text-[#44403C] hover:text-[#1C1917]'
                }`}
              >
                {code === 'en' ? t('langEnglish') : t('langHindi')}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={voiceReadoutEnabled}
            aria-label={voiceReadoutEnabled ? t('voiceReadoutOnAria') : t('voiceReadoutOffAria')}
            title={voiceReadoutEnabled ? t('voiceReadoutOnAria') : t('voiceReadoutOffAria')}
            onClick={() => {
              const next = !voiceReadoutEnabled;
              onToggleVoiceReadout();
              if (next) {
                speakReadout(
                  lang === 'hi' ? 'बोलकर सुनाना चालू है।' : 'Voice readout enabled.',
                  lang
                );
              }
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
              voiceReadoutEnabled
                ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                : 'border-[#DDD6CB] bg-white text-[#57534E] hover:bg-[#F7F5F0]'
            }`}
          >
            {voiceReadoutEnabled ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            )}
            <span className="hidden xl:inline">{t('voiceReadoutLabel')}</span>
          </button>

          <button
            type="button"
            aria-pressed={largeTextEnabled}
            aria-label={t('largeTextToggleAria')}
            title={t('largeTextToggleAria')}
            onClick={onToggleLargeText}
            className={`rounded-md border px-2 py-1.5 text-xs font-bold font-mono transition-colors ${
              largeTextEnabled
                ? 'border-[#14532D] bg-[#14532D] text-white'
                : 'border-[#DDD6CB] bg-white text-[#44403C] hover:bg-[#F7F5F0]'
            }`}
          >
            {t('largeTextLabel')}
          </button>

          {!walkthroughOpen && (
            <button
              type="button"
              onClick={onReopenWalkthrough}
              aria-label={t('walkthroughToggleBtn')}
              title={t('walkthroughToggleBtn')}
              className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-2 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
              <span className="hidden xl:inline">{t('walkthroughToggleBtn')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSimulatedOffline}
            aria-label={simulatedOffline ? t('goOnlineLabel') : t('simulateOfflineLabel')}
            title={simulatedOffline ? t('goOnlineLabel') : t('simulateOfflineLabel')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
              isOnline
                ? 'border-[#DDD6CB] bg-white text-[#14532D] hover:bg-[#F7F5F0]'
                : 'border-[#92400E] bg-[#FFFBEB] text-[#92400E]'
            }`}
          >
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            )}
            <span className="hidden lg:inline">
              {isOnline ? t('onlineStatus') : t('offlineStatus')}
            </span>
            {offlineQueueLength > 0 && (
              <span className="font-mono text-[11px] font-bold">({offlineQueueLength})</span>
            )}
          </button>

          {offlineQueueLength > 0 && isOnline && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onSyncNow}
              className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
                focusable="false"
              />
              <span>{isSyncing ? t('syncingLabel') : t('syncNowBtn')}</span>
            </button>
          )}

          <PWAInstallButton />

          <button
            type="button"
            aria-expanded={diagnosticsOpen}
            aria-controls="system-diagnostics-drawer"
            onClick={onOpenDiagnostics}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
            <span className="hidden md:inline">{t('diagnosticsBtn')}</span>
            <span className="md:hidden">{t('diagnosticsShort')}</span>
          </button>

          {accessMode === 'verified' && profile ? (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] pl-2.5 pr-1 py-1 text-xs">
              <UserCheck className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" focusable="false" />
              <span className="hidden xl:inline font-semibold text-[#14532D] max-w-[110px] truncate">
                {profile.displayName}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label={t('authSignOutBtn')}
                title={t('authSignOutBtn')}
                className="inline-flex items-center gap-1 rounded bg-white border border-[#BBF7D0] px-2 py-0.5 text-[11px] font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
              >
                <LogOut className="w-3 h-3" aria-hidden="true" focusable="false" />
                <span className="hidden sm:inline">{t('authSignOutBtn')}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthScreen}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
              title={t('authDemoBadge')}
            >
              <LogIn className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" focusable="false" />
              <span className="hidden sm:inline">{t('authSwitchAccountBtn')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetDemo}
            aria-label={t('resetDemoBtn')}
            title={t('resetDemoBtn')}
            className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-2 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F7F5F0]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
          </button>
        </div>
      </div>

      {(!isOnline || offlineQueueLength > 0) && (
        <div
          role="status"
          className="border-t border-[#FDE68A] bg-[#FFFBEB] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]"
        >
          <div className="flex items-center gap-2 font-medium">
            <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" focusable="false" />
            <span>
              {!isOnline
                ? `${t('offlineModeBanner')} — ${offlineQueueLength} ${t('queuedCountLabel')}`
                : `${offlineQueueLength} ${t('queuedCountLabel')}`}
            </span>
          </div>
          {!isOnline && (
            <button
              type="button"
              onClick={onToggleSimulatedOffline}
              className="font-semibold underline hover:text-[#78350F]"
            >
              {t('goOnlineLabel')}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
