import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDateTr,
  formatKm,
  formatTry,
  groupLogsByVehicleId,
  isSafeReceiptUrl,
  parseIsoDate,
  slugifyAscii,
} from './formatters.ts';
import { LocalDemoGarageRepository } from '../infrastructure/repositories/localDemoGarageRepository.ts';

test('parseIsoDate rejects invalid calendar rollovers like Feb 31', () => {
  assert.ok(parseIsoDate('2026-02-28'));
  assert.equal(parseIsoDate('2026-02-31'), null);
  assert.equal(parseIsoDate('bad-date'), null);
});

test('cached TR formatters format km, TRY currency, dates, and ASCII slugs cleanly', () => {
  assert.equal(formatKm(118_400), '118.400 km');
  assert.equal(formatTry(6_800), '6.800 TL');
  assert.match(formatDateTr('2026-03-14'), /14.*2026/);
  assert.equal(slugifyAscii('2021 Şkoda Süperb ĞÜÇİÖ'), '2021-skoda-superb-gucio');
});

test('isSafeReceiptUrl allows safe HTTPS, blob, and whitelisted data URLs while blocking XSS schemes', () => {
  assert.equal(isSafeReceiptUrl('https://firebasestorage.googleapis.com/v0/b/x/o/r.pdf'), true);
  assert.equal(isSafeReceiptUrl('blob:https://otokarne.app/1234'), true);
  assert.equal(isSafeReceiptUrl('data:image/jpeg;base64,abc'), true);
  assert.equal(isSafeReceiptUrl('data:application/pdf;base64,abc'), true);
  assert.equal(isSafeReceiptUrl('javascript:alert(1)'), false);
  assert.equal(isSafeReceiptUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeReceiptUrl('http://insecure.example/x.jpg'), false);
  assert.equal(isSafeReceiptUrl(null), false);
});

test('LocalDemoGarageRepository supports full CRUD cycle and observer notifications', async () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
  };

  const repo = new LocalDemoGarageRepository(mockStorage);
  let latestVehiclesCount = 0;
  let latestLogsCount = 0;

  const unsubscribe = repo.subscribe({
    onVehicles: (v) => {
      latestVehiclesCount = v.length;
    },
    onLogs: (l) => {
      latestLogsCount = l.length;
    },
    onError: () => {},
  });

  assert.ok(latestVehiclesCount >= 2);
  assert.ok(latestLogsCount >= 5);

  const newVehId = await repo.createVehicle({
    brand: 'Toyota',
    model: 'Corolla 1.8 Hybrid',
    year: 2023,
    fuelType: 'Hibrit',
    transmission: 'Otomatik',
    nickname: 'Test',
    currentOdometerKm: 15_000,
    oilIntervalKm: 15_000,
    oilIntervalDays: 365,
    tuvturkDueDate: '2028-05-01',
    trafficInsuranceDueDate: '2027-05-01',
    kaskoDueDate: '',
    tireType: 'Yaz',
  });

  assert.ok(newVehId.startsWith('veh_'));
  await repo.updateVehicleOdometer(newVehId, 18_500);

  const newLogId = await repo.createMaintenanceLog({
    vehicleId: newVehId,
    date: '2026-10-01',
    odometerKm: 18_500,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı'],
    fluidSpec: '0W-20',
    workshopName: 'Yetkili Servis',
    totalCostTry: 7500,
    recommendedNextKm: 33_500,
    notes: 'Standart bakım',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
  });

  assert.ok(newLogId.startsWith('log_'));
  const grouped = groupLogsByVehicleId(JSON.parse(backing.get('otokarne_demo_logs_v1') ?? '[]'));
  assert.equal(grouped.get(newVehId)?.length, 1);

  unsubscribe();
});
