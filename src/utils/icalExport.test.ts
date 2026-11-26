import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  buildIcsFilename,
  buildVehicleCalendarEvents,
  escapeIcsText,
  foldIcsLine,
  generateIcsContent,
} from './icalExport';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';

const sampleVehicle: Vehicle = {
  id: 'veh_test_1',
  userId: 'usr_1',
  brand: 'Opel',
  model: 'Corsa 1.2 Turbo',
  year: 2021,
  fuelType: 'Benzin',
  transmission: 'Otomatik',
  nickname: 'Şehir İçi',
  currentOdometerKm: 118400,
  oilIntervalKm: 10000,
  oilIntervalDays: 365,
  tuvturkDueDate: '2026-12-31',
  trafficInsuranceDueDate: '2026-12-10',
  kaskoDueDate: '2027-02-15',
  tireType: 'Yaz',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleLogs: MaintenanceLog[] = [
  {
    id: 'log_1',
    userId: 'usr_1',
    vehicleId: 'veh_test_1',
    date: '2026-05-10',
    odometerKm: 110000,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi'],
    fluidSpec: '5W-30',
    workshopName: 'Özel Servis',
    totalCostTry: 4800,
    recommendedNextKm: 120000,
    notes: 'Standart bakım yapıldı.',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2026-05-10T00:00:00Z',
    updatedAt: '2026-05-10T00:00:00Z',
  },
];

test('buildVehicleCalendarEvents extracts statutory inspection/insurance dates as default selected', () => {
  const today = new Date('2026-11-25T12:00:00Z');
  const events = buildVehicleCalendarEvents(sampleVehicle, sampleLogs, today);

  const ids = events.map((e) => e.id);
  assert.deepEqual(ids, [
    'tuvturk',
    'traffic-insurance',
    'kasko',
    'periodic-oil',
    'seasonal-tire',
  ]);

  const statutory = events.filter((e) => e.group === 'statutory');
  assert.equal(statutory.length, 3);
  assert.ok(statutory.every((e) => e.defaultSelected === true));

  const maintenance = events.filter((e) => e.group === 'maintenance');
  assert.equal(maintenance.length, 2);
  assert.ok(maintenance.every((e) => e.defaultSelected === false));

  const tuv = events.find((e) => e.id === 'tuvturk')!;
  assert.equal(tuv.dueDate, '2026-12-31');
  assert.equal(tuv.remainingDays, 36);
});

test('buildVehicleCalendarEvents omits unset inspection and insurance dates', () => {
  const minimalVehicle: Vehicle = {
    ...sampleVehicle,
    tuvturkDueDate: '',
    trafficInsuranceDueDate: '',
    kaskoDueDate: '',
  };
  const events = buildVehicleCalendarEvents(minimalVehicle, [], new Date('2026-11-25T12:00:00Z'));
  const statutory = events.filter((e) => e.group === 'statutory');
  assert.equal(statutory.length, 0);
});

test('addDaysIso rolls over year and month boundaries cleanly', () => {
  assert.equal(addDaysIso('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysIso('2028-02-28', 1), '2028-02-29');
});

test('escapeIcsText escapes RFC 5545 special characters and newlines', () => {
  assert.equal(
    escapeIcsText('Not: A, B; C\\D\nİkinci satır'),
    'Not: A\\, B\\; C\\\\D\\nİkinci satır',
  );
});

test('foldIcsLine respects 75 UTF-8 octets limit with Turkish multibyte characters', () => {
  const longLine =
    'DESCRIPTION:Şehir içi kullanımda TÜVTÜRK muayene, zorunlu trafik sigortası ve kasko poliçesi yenileme hatırlatıcısı.';
  const folded = foldIcsLine(longLine);
  const parts = folded.split('\r\n');
  assert.ok(parts.length >= 2);
  const encoder = new TextEncoder();
  for (const part of parts) {
    assert.ok(encoder.encode(part).length <= 75, `Line exceeded 75 octets: ${part}`);
  }
  const unfolded = parts.map((p, idx) => (idx === 0 ? p : p.slice(1))).join('');
  assert.equal(unfolded, longLine);
});

test('generateIcsContent outputs valid RFC 5545 VCALENDAR with VEVENT, VALARM, and CRLF', () => {
  const today = new Date('2026-11-25T12:00:00Z');
  const events = buildVehicleCalendarEvents(sampleVehicle, sampleLogs, today).filter(
    (e) => e.defaultSelected,
  );
  const ics = generateIcsContent(sampleVehicle, events, {
    reminderDaysBefore: [30, 7, 1],
    now: today,
  });

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('VERSION:2.0\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261231\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270101\r\n'));
  assert.ok(ics.includes('UID:otokarne-veh_test_1-tuvturk-20261231@otokarne.app\r\n'));
  assert.ok(ics.includes('TRIGGER:-P30D\r\n'));
  assert.ok(ics.includes('TRIGGER:-P7D\r\n'));
  assert.ok(ics.includes('TRIGGER:-P1D\r\n'));

  const veventCount = (ics.match(/BEGIN:VEVENT\r\n/g) ?? []).length;
  assert.equal(veventCount, 3);
  const valarmCount = (ics.match(/BEGIN:VALARM\r\n/g) ?? []).length;
  assert.equal(valarmCount, 9);
});

test('buildIcsFilename transliterates Turkish letters into clean ASCII slugs', () => {
  const trVehicle: Vehicle = {
    ...sampleVehicle,
    brand: 'Tofaş',
    model: 'Şahin 1.6 İE',
    year: 1998,
  };
  assert.equal(buildIcsFilename(trVehicle), 'otokarne-1998-tofas-sahin-1-6-ie-takvim.ics');
  assert.equal(
    buildIcsFilename(trVehicle, 'tuvturk'),
    'otokarne-1998-tofas-sahin-1-6-ie-tuvturk.ics',
  );
});
