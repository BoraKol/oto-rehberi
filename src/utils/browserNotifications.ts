import {
  diffDays,
  formatDateTr,
  getVehicleDisplayLabel,
  groupLogsByVehicleId,
  parseIsoDate,
  subtractDaysIso,
} from '../domain/formatters';
import {
  buildMaintenanceRadar,
  type CriticalAlert,
} from '../engine/maintenanceEngine';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import { buildUpcomingCalendarTimeline } from './upcomingTimeline';

export { subtractDaysIso };

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  tag: string;
}

export interface ReminderToggleResult {
  ok: boolean;
  permission: NotificationPermissionState;
  deliveredNative: boolean;
}

export type PushReminderEventType = 'bakim' | 'muayene' | 'lastik';
export type PushReminderTriggerState = 'overdue' | 'due-now' | 'scheduled';

export interface ScheduledPushReminder {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  eventKey: 'periodic-oil' | 'tuvturk' | 'seasonal-tire';
  eventType: PushReminderEventType;
  eventTypeLabel: string;
  title: string;
  subtitle: string;
  dueDateIso: string;
  dueDateLabel: string;
  notifyDateIso: string;
  notifyDateLabel: string;
  remainingDays: number;
  daysUntilNotify: number;
  leadDays: number;
  triggerState: PushReminderTriggerState;
  alreadySent: boolean;
}

export const DEFAULT_REMINDER_LEAD_DAYS = 3;

const REMINDER_STORAGE_KEY = 'otokarne_browser_reminders_v1';
const SENT_REMINDERS_STORAGE_KEY = 'otokarne_sent_push_reminders_v1';
const MAX_STORED_SENT_IDS = 200;

export function buildScopedStorageKey(baseKey: string, userId?: string): string {
  const safeUid = (userId ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return safeUid ? `${baseKey}:${safeUid}` : baseKey;
}

export function getBrowserNotificationPermission(
  win: { Notification?: { permission?: string } } | undefined = typeof window !== 'undefined'
    ? window
    : undefined,
): NotificationPermissionState {
  if (!win || typeof win.Notification === 'undefined') {
    return 'unsupported';
  }
  const perm = win.Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'unsupported';
}

export function loadReminderPreference(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  userId?: string,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(buildScopedStorageKey(REMINDER_STORAGE_KEY, userId)) === 'true';
  } catch {
    return false;
  }
}

export function saveReminderPreference(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  userId?: string,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      buildScopedStorageKey(REMINDER_STORAGE_KEY, userId),
      enabled ? 'true' : 'false',
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadSentReminderIds(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  userId?: string,
): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(buildScopedStorageKey(SENT_REMINDERS_STORAGE_KEY, userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function markReminderIdsSent(
  ids: readonly string[],
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  userId?: string,
): Set<string> {
  const current = loadSentReminderIds(storage, userId);
  for (const id of ids) {
    if (id) current.add(id);
  }
  const trimmed = Array.from(current).slice(-MAX_STORED_SENT_IDS);
  if (storage) {
    try {
      storage.setItem(
        buildScopedStorageKey(SENT_REMINDERS_STORAGE_KEY, userId),
        JSON.stringify(trimmed),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return new Set(trimmed);
}

export function clearSentReminderIds(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  userId?: string,
): void {
  if (!storage) return;
  try {
    storage.removeItem(buildScopedStorageKey(SENT_REMINDERS_STORAGE_KEY, userId));
  } catch {
    // Ignore storage errors
  }
}

function classifyTriggerState(
  remainingDays: number,
  leadDays: number,
): PushReminderTriggerState {
  if (remainingDays < 0) return 'overdue';
  if (remainingDays <= leadDays) return 'due-now';
  return 'scheduled';
}

/**
 * Builds the garage-wide chronological schedule of browser push reminders in O(V + L),
 * reusing each vehicle's computed radar so radar rules are never evaluated twice.
 */
export function buildScheduledPushReminders(
  vehicles: readonly Vehicle[],
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
  options?: {
    leadDays?: number;
    sentIds?: Set<string>;
  },
): ScheduledPushReminder[] {
  const leadDays = Math.max(1, Math.round(options?.leadDays ?? DEFAULT_REMINDER_LEAD_DAYS));
  const sentIds = options?.sentIds ?? new Set<string>();
  const logsByVehicle = groupLogsByVehicleId(logs);
  const reminders: ScheduledPushReminder[] = [];

  for (const vehicle of vehicles) {
    const vehicleLabel = getVehicleDisplayLabel(vehicle, false);
    const vehicleLogs = logsByVehicle.get(vehicle.id) ?? [];
    const radar = buildMaintenanceRadar(vehicle, vehicleLogs, today);
    const timeline = buildUpcomingCalendarTimeline(vehicle, vehicleLogs, today, { radar });

    for (const milestone of timeline.milestones) {
      if (milestone.id !== 'periodic-oil' && milestone.id !== 'tuvturk') {
        continue;
      }

      const eventType: PushReminderEventType = milestone.id === 'tuvturk' ? 'muayene' : 'bakim';
      const eventTypeLabel = eventType === 'muayene' ? 'Muayene' : 'Periyodik Bakım';
      const notifyDateIso = subtractDaysIso(milestone.dueDateIso, leadDays);
      const id = `${vehicle.id}:${milestone.id}:${milestone.dueDateIso}:d${leadDays}`;

      reminders.push({
        id,
        vehicleId: vehicle.id,
        vehicleLabel,
        eventKey: milestone.id,
        eventType,
        eventTypeLabel,
        title: milestone.title,
        subtitle: milestone.subtitle,
        dueDateIso: milestone.dueDateIso,
        dueDateLabel: formatDateTr(milestone.dueDateIso),
        notifyDateIso,
        notifyDateLabel: formatDateTr(notifyDateIso),
        remainingDays: milestone.remainingDays,
        daysUntilNotify: milestone.remainingDays - leadDays,
        leadDays,
        triggerState: classifyTriggerState(milestone.remainingDays, leadDays),
        alreadySent: sentIds.has(id),
      });
    }

    const tireDueIso = radar.seasonalTire.dueDate;
    const tireDueDate = tireDueIso ? parseIsoDate(tireDueIso) : null;
    const needsWinterSwap = Boolean(tireDueIso?.endsWith('-12-01')) && vehicle.tireType === 'Yaz';
    const needsSummerSwap = Boolean(tireDueIso?.endsWith('-04-01')) && vehicle.tireType === 'Kış';

    if (tireDueIso && tireDueDate && (needsWinterSwap || needsSummerSwap)) {
      const remainingDays = diffDays(today, tireDueDate);
      const notifyDateIso = subtractDaysIso(tireDueIso, leadDays);
      const id = `${vehicle.id}:seasonal-tire:${tireDueIso}:d${leadDays}`;

      reminders.push({
        id,
        vehicleId: vehicle.id,
        vehicleLabel,
        eventKey: 'seasonal-tire',
        eventType: 'lastik',
        eventTypeLabel: 'Mevsimsel Lastik',
        title: 'Mevsimsel Lastik Geçişi',
        subtitle: radar.seasonalTire.subtitle,
        dueDateIso: tireDueIso,
        dueDateLabel: formatDateTr(tireDueIso),
        notifyDateIso,
        notifyDateLabel: formatDateTr(notifyDateIso),
        remainingDays,
        daysUntilNotify: remainingDays - leadDays,
        leadDays,
        triggerState: classifyTriggerState(remainingDays, leadDays),
        alreadySent: sentIds.has(id),
      });
    }
  }

  const typePriority: Record<PushReminderEventType, number> = {
    muayene: 0,
    bakim: 1,
    lastik: 2,
  };

  reminders.sort((a, b) => {
    if (a.remainingDays !== b.remainingDays) return a.remainingDays - b.remainingDays;
    if (typePriority[a.eventType] !== typePriority[b.eventType]) {
      return typePriority[a.eventType] - typePriority[b.eventType];
    }
    return a.vehicleLabel.localeCompare(b.vehicleLabel, 'tr-TR');
  });

  return reminders;
}

export function evaluateDuePushReminders(
  reminders: readonly ScheduledPushReminder[],
  sentIds: Set<string>,
): ScheduledPushReminder[] {
  return reminders.filter(
    (item) =>
      (item.triggerState === 'due-now' || item.triggerState === 'overdue') &&
      !sentIds.has(item.id),
  );
}

export function computeMsUntilNextReminderTrigger(
  reminders: readonly ScheduledPushReminder[],
  now: Date = new Date(),
  maxHorizonMs: number = 24 * 60 * 60 * 1000,
): number | null {
  let soonestMs: number | null = null;

  for (const item of reminders) {
    if (item.triggerState !== 'scheduled') continue;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.notifyDateIso);
    if (!match) continue;

    const triggerAt = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      9,
      0,
      0,
      0,
    );
    const deltaMs = triggerAt.getTime() - now.getTime();
    if (deltaMs > 0 && deltaMs <= maxHorizonMs) {
      if (soonestMs === null || deltaMs < soonestMs) {
        soonestMs = deltaMs;
      }
    }
  }

  return soonestMs;
}

export function buildThreeDayReminderPayload(
  reminder: ScheduledPushReminder,
): BrowserNotificationPayload {
  const tag = `otokarne-3day-${reminder.id}`;

  if (reminder.remainingDays < 0) {
    const overdueDays = Math.abs(reminder.remainingDays);
    return {
      title: `OtoKarne · ${reminder.eventTypeLabel} Gecikti`,
      body: `${reminder.vehicleLabel} — ${reminder.title} tarihi (${reminder.dueDateLabel}) ${overdueDays} gün geçti.`,
      tag,
    };
  }
  if (reminder.remainingDays === 0) {
    return {
      title: `OtoKarne · ${reminder.eventTypeLabel} Bugün Son Gün`,
      body: `${reminder.vehicleLabel} — ${reminder.title} için son gün bugün (${reminder.dueDateLabel}).`,
      tag,
    };
  }
  if (reminder.remainingDays === 1) {
    return {
      title: `OtoKarne · ${reminder.eventTypeLabel} Yarın`,
      body: `${reminder.vehicleLabel} — ${reminder.title} için son tarih yarın (${reminder.dueDateLabel}).`,
      tag,
    };
  }
  if (reminder.remainingDays <= reminder.leadDays) {
    return {
      title: `OtoKarne · ${reminder.eventTypeLabel} İçin ${reminder.remainingDays} Gün Kaldı`,
      body: `${reminder.vehicleLabel} — ${reminder.title} son tarihi ${reminder.dueDateLabel}. Randevunuzu şimdiden planlayın.`,
      tag,
    };
  }

  return {
    title: `OtoKarne · ${reminder.leadDays} Gün Önce Hatırlatma Önizlemesi`,
    body: `${reminder.vehicleLabel} — ${reminder.title} (${reminder.dueDateLabel}) için bu bildirim ${reminder.notifyDateLabel} tarihinde gönderilecektir.`,
    tag,
  };
}

export function buildUpcomingNotificationPayload(
  vehicle: Vehicle,
  alerts: readonly CriticalAlert[],
): BrowserNotificationPayload {
  const vehicleLabel = getVehicleDisplayLabel(vehicle, false);
  const tag = `otokarne-reminder-${vehicle.id}`;

  if (alerts.length === 0) {
    return {
      title: 'OtoKarne · Tarayıcı Bildirimleri Aktif',
      body: `${vehicleLabel} için yaklaşan bakım, muayene veya sigorta tarihi olduğunda 3 gün önce bildirim alacaksınız.`,
      tag,
    };
  }

  const hasOverdue = alerts.some((a) => a.severity === 'GECIKTI');
  const title = hasOverdue
    ? `OtoKarne · Acil Bakım / Tarih Uyarısı (${alerts.length})`
    : `OtoKarne · Yaklaşan İşlem Hatırlatıcısı (${alerts.length})`;

  const previewItems = alerts.slice(0, 2).map((a) => `${a.title}: ${a.summary}`);
  const extraSuffix = alerts.length > 2 ? ` (+${alerts.length - 2} diğer)` : '';

  return {
    title,
    body: `${vehicleLabel} — ${previewItems.join(' · ')}${extraSuffix}`,
    tag,
  };
}

export function trySendNativeNotification(payload: BrowserNotificationPayload): boolean {
  if (getBrowserNotificationPermission() !== 'granted') {
    return false;
  }
  try {
    new window.Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function dispatchBrowserPushNotification(
  payload: BrowserNotificationPayload,
): Promise<boolean> {
  if (getBrowserNotificationPermission() !== 'granted') {
    return false;
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(payload.title, {
          body: payload.body,
          tag: payload.tag,
        });
        return true;
      }
    } catch {
      // Fall through to window.Notification
    }
  }

  return trySendNativeNotification(payload);
}

export async function requestAndEnableBrowserReminders(
  payload: BrowserNotificationPayload,
  userId?: string,
): Promise<ReminderToggleResult> {
  const currentPermission = getBrowserNotificationPermission();

  if (currentPermission === 'unsupported' || currentPermission === 'denied') {
    saveReminderPreference(false, undefined, userId);
    return { ok: false, permission: currentPermission, deliveredNative: false };
  }

  let finalPermission: NotificationPermissionState = currentPermission;

  if (currentPermission === 'default') {
    try {
      const requested = await window.Notification.requestPermission();
      finalPermission =
        requested === 'granted' || requested === 'denied' || requested === 'default'
          ? requested
          : 'denied';
    } catch {
      finalPermission = 'denied';
    }
  }

  if (finalPermission === 'granted') {
    saveReminderPreference(true, undefined, userId);
    const deliveredNative = await dispatchBrowserPushNotification(payload);
    return { ok: true, permission: 'granted', deliveredNative };
  }

  saveReminderPreference(false, undefined, userId);
  return { ok: false, permission: finalPermission, deliveredNative: false };
}
