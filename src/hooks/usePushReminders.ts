import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import {
  DEFAULT_REMINDER_LEAD_DAYS,
  buildScheduledPushReminders,
  buildThreeDayReminderPayload,
  clearSentReminderIds,
  computeMsUntilNextReminderTrigger,
  dispatchBrowserPushNotification,
  evaluateDuePushReminders,
  getBrowserNotificationPermission,
  loadReminderPreference,
  loadSentReminderIds,
  markReminderIdsSent,
  requestAndEnableBrowserReminders,
  saveReminderPreference,
  type BrowserNotificationPayload,
  type NotificationPermissionState,
  type ScheduledPushReminder,
} from '../utils/browserNotifications';

export interface UsePushRemindersParams {
  userId: string;
  isInWorkspace: boolean;
  vehicles: readonly Vehicle[];
  logs: readonly MaintenanceLog[];
  onOpenReminderModal: () => void;
}

export interface PushRemindersController {
  notifPermission: NotificationPermissionState;
  remindersEnabled: boolean;
  requestingNotif: boolean;
  scheduledReminders: ScheduledPushReminder[];
  sentCount: number;
  toggleReminders: () => Promise<void>;
  sendTestReminder: () => Promise<void>;
  resetSentHistory: () => void;
}

/**
 * Manages garage-wide 3-day-before browser push reminders, periodic clock checks,
 * exact boundary timers, and localStorage deduplication without memory leaks.
 */
export function usePushReminders({
  userId,
  isInWorkspace,
  vehicles,
  logs,
  onOpenReminderModal,
}: UsePushRemindersParams): PushRemindersController {
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() =>
    getBrowserNotificationPermission(),
  );
  const [remindersEnabled, setRemindersEnabled] = useState<boolean>(
    () =>
      loadReminderPreference(undefined, userId) &&
      getBrowserNotificationPermission() === 'granted',
  );
  const [requestingNotif, setRequestingNotif] = useState(false);
  const [sentReminderIds, setSentReminderIds] = useState<Set<string>>(() =>
    loadSentReminderIds(undefined, userId),
  );
  const [reminderClockTick, setReminderClockTick] = useState<number>(() => Date.now());
  const inFlightIdsRef = useRef<Set<string>>(new Set());

  // Re-hydrate isolated per-user preferences & sent history whenever active account changes
  useEffect(() => {
    inFlightIdsRef.current.clear();
    const permission = getBrowserNotificationPermission();
    setNotifPermission(permission);
    setRemindersEnabled(loadReminderPreference(undefined, userId) && permission === 'granted');
    setSentReminderIds(loadSentReminderIds(undefined, userId));
  }, [userId]);

  const scheduledReminders = useMemo(
    () =>
      buildScheduledPushReminders(vehicles, logs, new Date(reminderClockTick), {
        leadDays: DEFAULT_REMINDER_LEAD_DAYS,
        sentIds: sentReminderIds,
      }),
    [vehicles, logs, reminderClockTick, sentReminderIds],
  );

  // Periodic & visibility-driven clock refresh
  useEffect(() => {
    if (!isInWorkspace) return;

    const refreshClock = () => {
      setNotifPermission(getBrowserNotificationPermission());
      setReminderClockTick(Date.now());
    };

    const intervalId = window.setInterval(refreshClock, 15 * 60 * 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const nextTriggerMs = computeMsUntilNextReminderTrigger(scheduledReminders);
    const exactTimerId =
      nextTriggerMs !== null
        ? window.setTimeout(refreshClock, Math.min(nextTriggerMs + 1000, 24 * 60 * 60 * 1000))
        : null;

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (exactTimerId !== null) window.clearTimeout(exactTimerId);
    };
  }, [isInWorkspace, scheduledReminders]);

  // Automatic deduplicated push dispatch
  useEffect(() => {
    if (!isInWorkspace || !remindersEnabled || scheduledReminders.length === 0) return;

    const dueItems = evaluateDuePushReminders(scheduledReminders, sentReminderIds).filter(
      (item) => !inFlightIdsRef.current.has(item.id),
    );
    if (dueItems.length === 0) return;

    const batch = dueItems.slice(0, 3);
    batch.forEach((item) => inFlightIdsRef.current.add(item.id));

    let cancelled = false;
    (async () => {
      const dispatchedIds: string[] = [];
      try {
        for (const reminder of batch) {
          if (cancelled) break;
          const payload = buildThreeDayReminderPayload(reminder);
          const deliveredNative = await dispatchBrowserPushNotification(payload);
          if (!deliveredNative) {
            toast.warning(payload.title, {
              description: payload.body,
              action: {
                label: 'Planı Gör',
                onClick: onOpenReminderModal,
              },
            });
          }
          dispatchedIds.push(reminder.id);
        }

        if (dispatchedIds.length > 0 && !cancelled) {
          setSentReminderIds(markReminderIdsSent(dispatchedIds, undefined, userId));
        }
      } finally {
        batch.forEach((item) => inFlightIdsRef.current.delete(item.id));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    userId,
    isInWorkspace,
    remindersEnabled,
    scheduledReminders,
    sentReminderIds,
    onOpenReminderModal,
  ]);

  const toggleReminders = useCallback(async () => {
    if (requestingNotif) return;

    if (remindersEnabled) {
      saveReminderPreference(false, undefined, userId);
      setRemindersEnabled(false);
      toast.info('3 gün önce tarayıcı bildirimleri kapatıldı.');
      return;
    }

    setRequestingNotif(true);
    try {
      const dueNow = evaluateDuePushReminders(scheduledReminders, sentReminderIds);
      const nextUpcoming = scheduledReminders[0] ?? null;

      let activationPayload: BrowserNotificationPayload;
      if (dueNow.length > 0) {
        activationPayload = buildThreeDayReminderPayload(dueNow[0]);
      } else if (nextUpcoming) {
        activationPayload = {
          title: 'OtoKarne · 3 Gün Önce Bildirimleri Aktif',
          body: `Sıradaki hatırlatma: ${nextUpcoming.vehicleLabel} — ${nextUpcoming.title} için ${nextUpcoming.notifyDateLabel} tarihinde bildirim gönderilecek.`,
          tag: `otokarne-3day-activated-${nextUpcoming.vehicleId}`,
        };
      } else {
        activationPayload = {
          title: 'OtoKarne · 3 Gün Önce Bildirimleri Aktif',
          body: 'Yaklaşan bakım ve TÜVTÜRK muayene tarihlerinizden 3 gün önce tarayıcı bildirimi alacaksınız.',
          tag: 'otokarne-3day-activated',
        };
      }

      const result = await requestAndEnableBrowserReminders(activationPayload, userId);
      setNotifPermission(result.permission);

      if (result.ok) {
        setRemindersEnabled(true);
        if (dueNow.length > 0) {
          setSentReminderIds(markReminderIdsSent([dueNow[0].id], undefined, userId));
        }
        toast.success(
          result.deliveredNative
            ? '3 gün önce tarayıcı bildirimleri açıldı.'
            : 'Hatırlatıcı etkinleştirildi. Tarayıcı kısıtlaması nedeniyle bildirimler uygulama içinde gösterilecek.',
          { description: activationPayload.body },
        );
      } else if (result.permission === 'denied') {
        setRemindersEnabled(false);
        toast.error(
          'Tarayıcı bildirim izni engellenmiş. Adres çubuğundaki site izinlerinden bildirimlere izin verip tekrar deneyin.',
        );
      } else if (result.permission === 'unsupported') {
        setRemindersEnabled(false);
        toast.error('Bu tarayıcı veya ortam tarayıcı bildirimlerini desteklemiyor.');
      } else {
        setRemindersEnabled(false);
        toast.info('Bildirim izni verilmedi. Dilediğiniz zaman tekrar açabilirsiniz.');
      }
    } finally {
      setRequestingNotif(false);
    }
  }, [userId, requestingNotif, remindersEnabled, scheduledReminders, sentReminderIds]);

  const sendTestReminder = useCallback(async () => {
    const sampleReminder =
      scheduledReminders.find(
        (r) => r.triggerState === 'due-now' || r.triggerState === 'overdue',
      ) ??
      scheduledReminders[0] ??
      null;

    const payload: BrowserNotificationPayload = sampleReminder
      ? buildThreeDayReminderPayload(sampleReminder)
      : {
          title: 'OtoKarne · 3 Gün Önce Hatırlatma Önizlemesi',
          body: 'Yaklaşan bakım veya TÜVTÜRK muayene tarihinizden 3 gün önce bu formatta tarayıcı bildirimi alacaksınız.',
          tag: 'otokarne-3day-test-preview',
        };

    const deliveredNative = await dispatchBrowserPushNotification(payload);
    if (deliveredNative) {
      toast.success('3 gün önce test bildirimi tarayıcınıza gönderildi.', {
        description: payload.body,
      });
    } else {
      toast.info(payload.title, { description: payload.body });
    }
  }, [scheduledReminders]);

  const resetSentHistory = useCallback(() => {
    clearSentReminderIds(undefined, userId);
    inFlightIdsRef.current.clear();
    setSentReminderIds(new Set());
    toast.info('Gönderim geçmişi sıfırlandı. Yaklaşan işlemler yeniden değerlendirilecek.');
  }, [userId]);

  return {
    notifPermission,
    remindersEnabled,
    requestingNotif,
    scheduledReminders,
    sentCount: sentReminderIds.size,
    toggleReminders,
    sendTestReminder,
    resetSentHistory,
  };
}
