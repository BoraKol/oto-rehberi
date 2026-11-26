import test from 'node:test';
import assert from 'node:assert/strict';
import type { MaintenanceLog, Vehicle } from '../types/vehicle.ts';
import {
  buildMaintenanceAnalytics,
  classifyUsageIntensity,
} from './maintenanceAnalytics.ts';

const SAMPLE_VEHICLE: Vehicle = {
  id: 'veh-1',
  userId: 'user-1',
  brand: 'Opel',
  model: 'Corsa 1.2 Turbo',
  year: 2021,
  fuelType: 'Benzin',
  transmission: 'Otomatik',
  nickname: 'Günlük',
  currentOdometerKm: 118_400,
  oilIntervalKm: 10_000,
  oilIntervalDays: 365,
  tuvturkDueDate: '2027-06-14',
  trafficInsuranceDueDate: '2026-12-18',
  kaskoDueDate: '2027-02-05',
  tireType: 'Yaz',
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

function makeLog(
  overrides: Pick<
    MaintenanceLog,
    'id' | 'date' | 'odometerKm' | 'category' | 'partsReplaced' | 'totalCostTry'
  >,
): MaintenanceLog {
  return {
    vehicleId: 'veh-1',
    userId: 'user-1',
    fluidSpec: null,
    workshopName: null,
    recommendedNextKm: null,
    notes: '',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: `${overrides.date}T10:00:00.000Z`,
    updatedAt: `${overrides.date}T10:00:00.000Z`,
    ...overrides,
  };
}

const SAMPLE_LOGS: MaintenanceLog[] = [
  makeLog({
    id: 'log-1',
    date: '2024-06-11',
    odometerKm: 80_100,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Triger Seti'],
    totalCostTry: 18_500,
  }),
  makeLog({
    id: 'log-2',
    date: '2025-04-08',
    odometerKm: 93_400,
    category: 'Lastik',
    partsReplaced: ['4 Adet Yaz Lastiği'],
    totalCostTry: 14_200,
  }),
  makeLog({
    id: 'log-3',
    date: '2025-09-19',
    odometerKm: 101_600,
    category: 'Fren & Yürüyen',
    partsReplaced: ['Ön Fren Balataları'],
    totalCostTry: 9_800,
  }),
  makeLog({
    id: 'log-4',
    date: '2026-03-14',
    odometerKm: 110_800,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Filtre Seti'],
    totalCostTry: 7_500,
  }),
];

test('buildMaintenanceAnalytics computes category spend totals, averages, and shares accurately', () => {
  const result = buildMaintenanceAnalytics(
    SAMPLE_VEHICLE,
    SAMPLE_LOGS,
    new Date(2026, 10, 26),
  );

  assert.equal(result.totalSpendTry, 50_000);
  assert.equal(result.pricedLogCount, 4);
  assert.equal(result.avgSpendPerVisitTry, 12_500);
  assert.equal(result.categories.length, 3);

  assert.equal(result.topCategory?.category, 'Periyodik Bakım');
  assert.equal(result.topCategory?.totalTry, 26_000);
  assert.equal(result.topCategory?.count, 2);
  assert.equal(result.topCategory?.avgCostTry, 13_000);
  assert.equal(result.topCategory?.sharePercent, 52);
});

test('buildMaintenanceAnalytics builds periodic usage intensity points across intervals and current odometer', () => {
  const result = buildMaintenanceAnalytics(
    SAMPLE_VEHICLE,
    SAMPLE_LOGS,
    new Date(2026, 10, 26),
  );

  // 4 logs + current odometer = 4 intervals
  assert.equal(result.usagePoints.length, 4);
  assert.equal(result.usagePoints[result.usagePoints.length - 1].periodLabel, 'Güncel');
  assert.ok(result.averageMonthlyKm !== null && result.averageMonthlyKm > 1000);
  assert.equal(result.overallIntensityLevel, 'balanced');
  assert.ok(result.peakPeriodLabel !== null);
});

test('classifyUsageIntensity categorizes low, balanced, and high monthly km rates cleanly', () => {
  assert.equal(classifyUsageIntensity(450).level, 'low');
  assert.equal(classifyUsageIntensity(1200).level, 'balanced');
  assert.equal(classifyUsageIntensity(2400).level, 'high');
});

test('buildMaintenanceAnalytics handles vehicles with zero logs gracefully', () => {
  const result = buildMaintenanceAnalytics(SAMPLE_VEHICLE, [], new Date(2026, 10, 26));

  assert.equal(result.totalSpendTry, 0);
  assert.equal(result.pricedLogCount, 0);
  assert.equal(result.avgSpendPerVisitTry, null);
  assert.equal(result.categories.length, 0);
  assert.equal(result.usagePoints.length, 0);
  assert.equal(result.overallIntensityLevel, 'unknown');
});
