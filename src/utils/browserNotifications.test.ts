import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REMINDER_LEAD_DAYS,
  buildScheduledPushReminders,
  buildScopedStorageKey,
  buildThreeDayReminderPayload,
  buildUpcomingNotificationPayload,
  clearSentReminderIds,
  computeMsUntilNextReminderTrigger,
  evaluateDuePushReminders,
  getBrowserNotificationPermission,
  loadReminderPreference,
  loadSentReminderIds,
  markReminderIdsSent,
  saveReminderPreference,
  subtractDaysIso,
} from './browserNotifications';
import type { CriticalAlert } from '../engine/maintenanceEngine';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';

const mockVehicle: Vehicle = {
  id: 'veh-corsa',
  userId: 'usr-1',
  brand: 'Opel',
  model: 'Corsa 1.2 Turbo',
  year: 2021,
  fuelType: 'Benzin',
  transmission: 'Otomatik',
  nickname: 'Günlük',
  currentOdometerKm: 118400,
  oilIntervalKm: 10000,
  oilIntervalDays: 365,
  tuvturkDueDate: '2027-06-14',
  trafficInsuranceDueDate: '2026-12-18',
  kaskoDueDate: '2027-02-05',
  tireType: 'Yaz',
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2026-11-25T00:00:00Z',
};

const mockLogs: MaintenanceLog[] = [
  {
    id: 'log-1',
    vehicleId: 'veh-corsa',
    userId: 'usr-1',
    date: '2026-06-01',
    odometerKm: 115000,
    category: 'Periyodik Bakım',
    fluidSpec: '5W-30',
    workshopName: 'Yetkili Servis',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi'],
    totalCostTry: 4200,
    recommendedNextKm: null,
    notes: 'Standart periyodik bakım',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2026-06-01T10:00:00Z',
    updatedAt: '2026-06-01T10:00:00Z',
  },
];

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

test('getBrowserNotificationPermission detects all browser states safely', () => {
  assert.equal(getBrowserNotificationPermission(undefined), 'unsupported');
  assert.equal(getBrowserNotificationPermission({}), 'unsupported');
  assert.equal(
    getBrowserNotificationPermission({ Notification: { permission: 'default' } }),
    'default',
  );
  assert.equal(
    getBrowserNotificationPermission({ Notification: { permission: 'granted' } }),
    'granted',
  );
  assert.equal(
    getBrowserNotificationPermission({ Notification: { permission: 'denied' } }),
    'denied',
  );
});

test('reminder preference saves and loads cleanly via storage interface', () => {
  const mockStorage = createMemoryStorage();

  assert.equal(loadReminderPreference(mockStorage), false);
  saveReminderPreference(true, mockStorage);
  assert.equal(loadReminderPreference(mockStorage), true);
  saveReminderPreference(false, mockStorage);
  assert.equal(loadReminderPreference(mockStorage), false);
});

test('buildUpcomingNotificationPayload formats approaching, overdue, and healthy payloads without KVKK PII', () => {
  const healthyPayload = buildUpcomingNotificationPayload(mockVehicle, []);
  assert.equal(healthyPayload.title, 'OtoKarne · Tarayıcı Bildirimleri Aktif');
  assert.ok(healthyPayload.body.includes('2021 Opel Corsa 1.2 Turbo'));
  assert.equal(healthyPayload.tag, 'otokarne-reminder-veh-corsa');

  const alerts: CriticalAlert[] = [
    {
      id: 'veh-corsa:periodic-oil',
      vehicleId: 'veh-corsa',
      vehicleLabel: '2021 Opel Corsa 1.2 Turbo',
      type: 'periodic-oil',
      title: 'Periyodik Yağ & Filtre Bakımı',
      severity: 'GECIKTI',
      summary: '700 km aşıldı',
      subtitle: 'Son bakım: 14 Mar 2026',
      actionHint: 'add-maintenance',
      urgencyScore: 1100,
    },
    {
      id: 'veh-corsa:traffic-insurance',
      vehicleId: 'veh-corsa',
      vehicleLabel: '2021 Opel Corsa 1.2 Turbo',
      type: 'traffic-insurance',
      title: 'Zorunlu Trafik Sigortası',
      severity: 'YAKLASIYOR',
      summary: '23 gün kaldı',
      subtitle: 'Son geçerlilik: 18 Ara 2026',
      actionHint: 'edit-dates',
      urgencyScore: 577,
    },
    {
      id: 'veh-corsa:seasonal-tire',
      vehicleId: 'veh-corsa',
      vehicleLabel: '2021 Opel Corsa 1.2 Turbo',
      type: 'seasonal-tire',
      title: 'Mevsimsel Lastik Durumu',
      severity: 'YAKLASIYOR',
      summary: 'Değişime 6 gün kaldı',
      subtitle: '1 Aralık Kış Lastiği',
      actionHint: 'add-maintenance',
      urgencyScore: 594,
    },
  ];

  const urgentPayload = buildUpcomingNotificationPayload(mockVehicle, alerts);
  assert.equal(urgentPayload.title, 'OtoKarne · Acil Bakım / Tarih Uyarısı (3)');
  assert.ok(urgentPayload.body.includes('Periyodik Yağ & Filtre Bakımı: 700 km aşıldı'));
  assert.ok(urgentPayload.body.includes('Zorunlu Trafik Sigortası: 23 gün kaldı'));
  assert.ok(urgentPayload.body.includes('(+1 diğer)'));
});

test('subtractDaysIso handles standard dates, month rollovers, leap years, and year boundaries', () => {
  assert.equal(subtractDaysIso('2027-06-14', 3), '2027-06-11');
  assert.equal(subtractDaysIso('2027-03-01', 3), '2027-02-26');
  assert.equal(subtractDaysIso('2028-03-01', 3), '2028-02-27'); // 2028 leap year
  assert.equal(subtractDaysIso('2027-01-02', 3), '2026-12-30');
});

test('buildScheduledPushReminders computes exact 3-day-before trigger dates and window states', () => {
  assert.equal(DEFAULT_REMINDER_LEAD_DAYS, 3);

  // 4 days before TÜVTÜRK (2027-06-14) => should still be 'scheduled' (NOT due yet)
  const fourDaysBefore = new Date(Date.UTC(2027, 5, 10));
  const scheduledList = buildScheduledPushReminders([mockVehicle], mockLogs, fourDaysBefore);
  const tuvFourDays = scheduledList.find((r) => r.eventKey === 'tuvturk');
  assert.ok(tuvFourDays);
  assert.equal(tuvFourDays.dueDateIso, '2027-06-14');
  assert.equal(tuvFourDays.notifyDateIso, '2027-06-11');
  assert.equal(tuvFourDays.remainingDays, 4);
  assert.equal(tuvFourDays.daysUntilNotify, 1);
  assert.equal(tuvFourDays.triggerState, 'scheduled');

  // Exactly 3 days before TÜVTÜRK (2027-06-11) => transitions to 'due-now'
  const threeDaysBefore = new Date(Date.UTC(2027, 5, 11));
  const dueList = buildScheduledPushReminders([mockVehicle], mockLogs, threeDaysBefore);
  const tuvThreeDays = dueList.find((r) => r.eventKey === 'tuvturk');
  assert.ok(tuvThreeDays);
  assert.equal(tuvThreeDays.remainingDays, 3);
  assert.equal(tuvThreeDays.daysUntilNotify, 0);
  assert.equal(tuvThreeDays.triggerState, 'due-now');
});

test('evaluateDuePushReminders triggers strictly inside 3-day window or overdue and deduplicates sent IDs', () => {
  const storage = createMemoryStorage();
  const threeDaysBefore = new Date(Date.UTC(2027, 5, 11));

  // Vehicle with only TÜVTÜRK 3 days away and fresh periodic oil far away
  const freshVehicle: Vehicle = {
    ...mockVehicle,
    tuvturkDueDate: '2027-06-14',
    tireType: 'Dört Mevsim',
  };
  const recentOilLog: MaintenanceLog[] = [
    {
      ...mockLogs[0],
      date: '2027-05-20',
      odometerKm: 118000,
    },
  ];

  const reminders = buildScheduledPushReminders([freshVehicle], recentOilLog, threeDaysBefore);
  const initialDue = evaluateDuePushReminders(reminders, loadSentReminderIds(storage));

  // TÜVTÜRK is 3 days away => must trigger; oil maintenance is far away => must NOT trigger
  assert.equal(initialDue.length, 1);
  assert.equal(initialDue[0].eventKey, 'tuvturk');

  // Mark dispatched in storage -> re-evaluating must produce zero duplicates
  const updatedSent = markReminderIdsSent(
    initialDue.map((r) => r.id),
    storage,
  );
  assert.equal(updatedSent.has(initialDue[0].id), true);

  const afterSendDue = evaluateDuePushReminders(reminders, loadSentReminderIds(storage));
  assert.equal(afterSendDue.length, 0);

  // Clear sent log -> reminder is eligible again
  clearSentReminderIds(storage);
  assert.equal(loadSentReminderIds(storage).size, 0);
});

test('buildThreeDayReminderPayload formats 3-day, 1-day, same-day, overdue, and preview messages cleanly', () => {
  const base = buildScheduledPushReminders(
    [{ ...mockVehicle, tireType: 'Dört Mevsim' }],
    mockLogs,
    new Date(Date.UTC(2027, 5, 11)),
  ).find((r) => r.eventKey === 'tuvturk')!;

  const threeDayPayload = buildThreeDayReminderPayload(base);
  assert.equal(threeDayPayload.title, 'OtoKarne · Muayene İçin 3 Gün Kaldı');
  assert.ok(threeDayPayload.body.includes('2021 Opel Corsa 1.2 Turbo'));
  assert.ok(threeDayPayload.body.includes('14 Haz 2027'));

  const oneDayPayload = buildThreeDayReminderPayload({ ...base, remainingDays: 1 });
  assert.equal(oneDayPayload.title, 'OtoKarne · Muayene Yarın');

  const todayPayload = buildThreeDayReminderPayload({ ...base, remainingDays: 0 });
  assert.equal(todayPayload.title, 'OtoKarne · Muayene Bugün Son Gün');

  const overduePayload = buildThreeDayReminderPayload({
    ...base,
    remainingDays: -2,
    triggerState: 'overdue',
  });
  assert.equal(overduePayload.title, 'OtoKarne · Muayene Gecikti');
  assert.ok(overduePayload.body.includes('2 gün geçti'));

  const previewPayload = buildThreeDayReminderPayload({
    ...base,
    remainingDays: 20,
    triggerState: 'scheduled',
  });
  assert.equal(previewPayload.title, 'OtoKarne · 3 Gün Önce Hatırlatma Önizlemesi');
  assert.ok(previewPayload.body.includes('11 Haz 2027'));
});

test('computeMsUntilNextReminderTrigger arms in-session timer only when trigger falls within horizon', () => {
  const now = new Date(2027, 5, 10, 21, 0, 0, 0); // June 10 21:00 local -> 12h before June 11 09:00
  const reminders = buildScheduledPushReminders(
    [{ ...mockVehicle, tireType: 'Dört Mevsim' }],
    [{ ...mockLogs[0], date: '2027-05-20', odometerKm: 118000 }],
    new Date(Date.UTC(2027, 5, 10)),
  );

  const ms = computeMsUntilNextReminderTrigger(reminders, now, 24 * 60 * 60 * 1000);
  assert.ok(ms !== null);
  assert.equal(ms, 12 * 60 * 60 * 1000);

  // When next trigger is weeks away, returns null (no pointless timer)
  const farNow = new Date(2027, 4, 1, 9, 0, 0, 0);
  const farMs = computeMsUntilNextReminderTrigger(reminders, farNow, 24 * 60 * 60 * 1000);
  assert.equal(farMs, null);
});

test('buildScheduledPushReminders schedules Dec 1 tire reminder only for summer tires, not already-fitted winter tires', () => {
  const nov28 = new Date(Date.UTC(2026, 10, 28)); // 3 days before Dec 1
  const summerCar: Vehicle = { ...mockVehicle, id: 'veh-summer', tireType: 'Yaz' };
  const winterCar: Vehicle = { ...mockVehicle, id: 'veh-winter', tireType: 'Kış' };

  const reminders = buildScheduledPushReminders([summerCar, winterCar], [], nov28);
  const tireReminders = reminders.filter((r) => r.eventKey === 'seasonal-tire');

  assert.equal(tireReminders.length, 1);
  assert.equal(tireReminders[0].vehicleId, 'veh-summer');
  assert.equal(tireReminders[0].notifyDateIso, '2026-11-28');
  assert.equal(tireReminders[0].triggerState, 'due-now');
});

test('reminder preferences and sent history are strictly isolated per userId on shared browsers', () => {
  const sharedStorage = createMemoryStorage();

  assert.equal(
    buildScopedStorageKey('otokarne_browser_reminders_v1', 'uid_alice-1'),
    'otokarne_browser_reminders_v1:uid_alice-1',
  );
  assert.equal(
    buildScopedStorageKey('otokarne_browser_reminders_v1', '../bad/key!'),
    'otokarne_browser_reminders_v1:badkey',
  );

  saveReminderPreference(true, sharedStorage, 'uid-alice');
  saveReminderPreference(false, sharedStorage, 'uid-bob');
  assert.equal(loadReminderPreference(sharedStorage, 'uid-alice'), true);
  assert.equal(loadReminderPreference(sharedStorage, 'uid-bob'), false);
  assert.equal(loadReminderPreference(sharedStorage, 'demo-local-user'), false);

  markReminderIdsSent(['veh-1:tuvturk:2027-06-14:d3'], sharedStorage, 'uid-alice');
  markReminderIdsSent(['veh-2:periodic-oil:2027-05-01:d3'], sharedStorage, 'uid-bob');

  assert.equal(
    loadSentReminderIds(sharedStorage, 'uid-alice').has('veh-1:tuvturk:2027-06-14:d3'),
    true,
  );
  assert.equal(
    loadSentReminderIds(sharedStorage, 'uid-alice').has('veh-2:periodic-oil:2027-05-01:d3'),
    false,
  );
  assert.equal(
    loadSentReminderIds(sharedStorage, 'uid-bob').has('veh-2:periodic-oil:2027-05-01:d3'),
    true,
  );

  clearSentReminderIds(sharedStorage, 'uid-alice');
  assert.equal(loadSentReminderIds(sharedStorage, 'uid-alice').size, 0);
  assert.equal(loadSentReminderIds(sharedStorage, 'uid-bob').size, 1);
});

