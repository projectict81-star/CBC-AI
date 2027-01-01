import { AlertTriangle, Megaphone, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/authContext';

export function PlatformBanner() {
  const { customization, isAdmin } = useAuth();

  const showMaintenance = customization.maintenanceEnabled;
  const showHomepageBanner =
    customization.homepageBannerEnabled && customization.homepageBannerText.trim().length > 0;
  const showFeatureBanner =
    customization.featureAnnouncementEnabled &&
    customization.featureAnnouncementText.trim().length > 0;

  if (!showMaintenance && !showHomepageBanner && !showFeatureBanner) {
    return null;
  }

  return (
    <div className="w-full space-y-0">
      {showMaintenance && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 text-center">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            {customization.maintenanceMessage.trim() ||
              'Scheduled maintenance is currently in progress. Some AI features are temporarily paused.'}
            {isAdmin ? ' (Admin access remains active)' : ''}
          </span>
        </div>
      )}

      {showHomepageBanner && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 text-center ${
            customization.homepageBannerTone === 'warning'
              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200 border-b border-amber-200 dark:border-amber-900'
              : customization.homepageBannerTone === 'success'
                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-200 border-b border-emerald-200 dark:border-emerald-900'
                : 'bg-[#0b1d36] text-white border-b border-slate-700'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5 shrink-0" />
          <span>{customization.homepageBannerText}</span>
        </div>
      )}

      {showFeatureBanner && (
        <div className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-b border-emerald-200 dark:border-emerald-900 px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2 text-center">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#0d6a45] dark:text-emerald-400" />
          <span>{customization.featureAnnouncementText}</span>
        </div>
      )}
    </div>
  );
}
