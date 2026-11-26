import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMonthlyOdometerSeries } from './monthlyOdometer';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';

const baseVehicle: Vehicle = {
  id: 'veh-1',
  userId: 'demo-user',
  brand: 'Opel',
  model: 'Corsa 1.2 Turbo Elegance',
  year: 2021,
  fuelType: 'Benzin',
  transmission: 'Otomatik',
  nickname: 'Günlük Hatchback',
  currentOdometerKm: 118_400,
  oilIntervalKm: 10_000,
  oilIntervalDays: 365,
  tuvturkDueDate: '2027-06-14',
  trafficInsuranceDueDate: '2026-12-18',
  kaskoDueDate: '2027-02-05',
  tireType: 'Yaz',
  createdAt: '2025-01-01T10:00:00Z',
  updatedAt: '2026-11-25T10:00:00Z',
};

const sampleLogs: MaintenanceLog[] = [
  {
    id: 'l-1',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2025-09-19',
    odometerKm: 101_600,
    category: 'Fren & Yürüyen',
    partsReplaced: ['Ön Fren Balataları'],
    fluidSpec: null,
    workshopName: 'Maslak Fren',
    totalCostTry: 9_400,
    recommendedNextKm: null,
    notes: '',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2025-09-19T10:00:00Z',
    updatedAt: '2025-09-19T10:00:00Z',
  },
  {
    id: 'l-2',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2026-03-14',
    odometerKm: 110_800,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi'],
    fluidSpec: 'Castrol 5W-30',
    workshopName: 'Bostancı Bosch',
    totalCostTry: 6_800,
    recommendedNextKm: 120_800,
    notes: '',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
];

test('builds continuous monthly series with exact recorded checkpoints and smooth interpolated months', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25
  const series = buildMonthlyOdometerSeries(baseVehicle, sampleLogs, { today });

  // From 2025-09 through 2026-11 = 15 months
  assert.equal(series.points.length, 15);
  assert.equal(series.hasEnoughHistory, true);
  assert.equal(series.recordedAnchorCount, 3);

  const first = series.points[0];
  assert.equal(first.monthKey, '2025-09');
  assert.equal(first.odometerKm, 101_600);
  assert.equal(first.isRecorded, true);
  assert.equal(first.checkpointLabel, 'Fren & Yürüyen');
  assert.equal(first.monthlyDeltaKm, null);

  const march = series.points.find((p) => p.monthKey === '2026-03');
  assert.ok(march);
  assert.equal(march.odometerKm, 110_800);
  assert.equal(march.isRecorded, true);
  assert.equal(march.checkpointLabel, 'Periyodik Bakım');

  const last = series.points[series.points.length - 1];
  assert.equal(last.monthKey, '2026-11');
  assert.equal(last.odometerKm, 118_400);
  assert.equal(last.isRecorded, true);
  assert.equal(last.checkpointLabel, 'Güncel Sayaç');

  // Monotonically non-decreasing across every month
  for (let i = 1; i < series.points.length; i++) {
    assert.ok(series.points[i].odometerKm >= series.points[i - 1].odometerKm);
    assert.ok((series.points[i].monthlyDeltaKm ?? 0) >= 0);
  }

  assert.equal(series.totalIncreaseKm, 118_400 - 101_600);
  assert.ok(series.averageMonthlyKm >= 1_000 && series.averageMonthlyKm <= 1_400);
});

test('slices to maxMonths while preserving accurate first-month delta from preceding month', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const series12 = buildMonthlyOdometerSeries(baseVehicle, sampleLogs, {
    today,
    maxMonths: 12,
  });

  assert.equal(series12.points.length, 12);
  assert.equal(series12.points[0].monthKey, '2025-12');
  assert.equal(series12.points[11].monthKey, '2026-11');
  assert.ok(
    series12.points[0].monthlyDeltaKm !== null && series12.points[0].monthlyDeltaKm > 0,
  );
});

test('handles vehicles with zero logs gracefully without crashing', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const series = buildMonthlyOdometerSeries(baseVehicle, [], { today });

  assert.equal(series.points.length, 1);
  assert.equal(series.hasEnoughHistory, false);
  assert.equal(series.points[0].odometerKm, 118_400);
  assert.equal(series.totalIncreaseKm, 0);
});
