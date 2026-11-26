import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMaintenanceRadar,
  buildOdometerProgression,
  calculateCategorySpend,
  calculateCriticalPartsHealth,
  calculateDateDeadline,
  calculateOilMaintenance,
  calculateResaleSummaryStats,
  calculateSeasonalTireDeadline,
  extractGarageCriticalSummary,
  extractVehicleCriticalAlerts,
} from './maintenanceEngine';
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
  tuvturkDueDate: '2027-04-18',
  trafficInsuranceDueDate: '2026-12-12',
  kaskoDueDate: '2026-12-12',
  tireType: 'Yaz',
  createdAt: '2025-01-01T10:00:00Z',
  updatedAt: '2026-11-25T10:00:00Z',
};

const sampleLogs: MaintenanceLog[] = [
  {
    id: 'log-1',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2026-03-14',
    odometerKm: 111_000,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi', 'Hava Filtresi', 'Polen Filtresi'],
    fluidSpec: 'Castrol Edge 5W-30 LL',
    workshopName: 'Bostancı Bosch Car Service',
    totalCostTry: 6_800,
    recommendedNextKm: 121_000,
    notes: 'Rutin 10.000 km bakımı tamamlandı.',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
  {
    id: 'log-2',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2025-09-20',
    odometerKm: 102_500,
    category: 'Fren & Yürüyen',
    partsReplaced: ['Ön Fren Balataları', 'Ön Fren Diskleri'],
    fluidSpec: 'ATE DOT 4 SL.6',
    workshopName: 'Maslak Oto Fren',
    totalCostTry: 9_400,
    recommendedNextKm: null,
    notes: 'Ön fren seti yenilendi.',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2025-09-20T10:00:00Z',
    updatedAt: '2025-09-20T10:00:00Z',
  },
];

test('oil maintenance calculates exact remaining km and days', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25
  const oil = calculateOilMaintenance(baseVehicle, sampleLogs, today);
  assert.equal(oil.remainingKm, 2600);
  assert.equal(oil.remainingDays, 109);
  assert.equal(oil.status, 'OK');
  assert.equal(oil.dueDate, '2027-03-14');
});

test('oil maintenance flips to GECIKTI when odometer exceeds recommended next km', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const overdueVehicle = { ...baseVehicle, currentOdometerKm: 122_500 };
  const oil = calculateOilMaintenance(overdueVehicle, sampleLogs, today);
  assert.equal(oil.remainingKm, -1500);
  assert.equal(oil.status, 'GECIKTI');
  assert.equal(oil.progressPercent, 100);
});

test('statutory date deadline flags YAKLASIYOR within warn window and GECIKTI past due', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25
  const insurance = calculateDateDeadline(
    'traffic',
    'Trafik Sigortası',
    '2026-12-12',
    365,
    30,
    today,
  );
  assert.equal(insurance.remainingDays, 17);
  assert.equal(insurance.status, 'YAKLASIYOR');

  const overdue = calculateDateDeadline(
    'tuv',
    'TÜVTÜRK',
    '2026-11-20',
    730,
    45,
    today,
  );
  assert.equal(overdue.remainingDays, -5);
  assert.equal(overdue.status, 'GECIKTI');
});

test('seasonal tire deadline warns when summer tires approach Dec 1 or are in winter', () => {
  const lateNov = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 6 days before Dec 1
  const resNov = calculateSeasonalTireDeadline(baseVehicle, lateNov);
  assert.equal(resNov.status, 'YAKLASIYOR');
  assert.equal(resNov.remainingDays, 6);

  const midDec = new Date(Date.UTC(2026, 11, 15, 12, 0, 0));
  const resDec = calculateSeasonalTireDeadline(baseVehicle, midDec);
  assert.equal(resDec.status, 'GECIKTI');
});

test('critical parts calculate wear from last replacement log', () => {
  const parts = calculateCriticalPartsHealth(baseVehicle, sampleLogs);
  const brakes = parts.find((p) => p.id === 'brake-pads');
  assert.ok(brakes);
  assert.equal(brakes.lastReplacedKm, 102_500);
  assert.equal(brakes.remainingKm, 40_000 - (118_400 - 102_500));
  assert.equal(brakes.status, 'OK');
});

test('category spending aggregates all 5 categories accurately', () => {
  const spend = calculateCategorySpend(sampleLogs);
  assert.equal(spend.length, 5);
  assert.equal(spend.find((s) => s.category === 'Periyodik Bakım')?.totalTry, 6_800);
  assert.equal(spend.find((s) => s.category === 'Fren & Yürüyen')?.totalTry, 9_400);
  assert.equal(spend.find((s) => s.category === 'Lastik')?.totalTry, 0);
});

test('odometer progression stays chronologically consistent', () => {
  const points = buildOdometerProgression(baseVehicle, sampleLogs);
  assert.equal(points.length, 3);
  assert.equal(points[0].odometerKm, 102_500);
  assert.equal(points[1].odometerKm, 111_000);
  assert.equal(points[1].deltaKm, 8_500);
  assert.equal(points[2].odometerKm, 118_400);
  assert.ok(points.every((p) => p.isConsistent));
});

test('maintenance radar computes combined overall status', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const radar = buildMaintenanceRadar(baseVehicle, sampleLogs, today);
  assert.equal(radar.trafficInsurance.status, 'YAKLASIYOR');
  assert.equal(radar.tuvturk.status, 'OK');
});

test('extractVehicleCriticalAlerts returns approaching insurance and sorts overdue oil first', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const overdueOilVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 122_000, // exceeds recommendedNextKm (121_000)
  };
  const alerts = extractVehicleCriticalAlerts(overdueOilVehicle, sampleLogs, today);

  assert.ok(alerts.length >= 3);
  // Most urgent overdue item must be sorted first
  assert.equal(alerts[0].severity, 'GECIKTI');
  assert.equal(alerts[0].type, 'periodic-oil');

  const insuranceAlert = alerts.find((a) => a.type === 'traffic-insurance');
  assert.ok(insuranceAlert);
  assert.equal(insuranceAlert.severity, 'YAKLASIYOR');
});

test('extractGarageCriticalSummary aggregates multi-vehicle alerts accurately', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const healthyVehicle: Vehicle = {
    ...baseVehicle,
    id: 'veh-2',
    brand: 'Volkswagen',
    model: 'Golf',
    currentOdometerKm: 40_000,
    tuvturkDueDate: '2027-09-22',
    trafficInsuranceDueDate: '2027-05-15',
    kaskoDueDate: '2027-05-15',
    tireType: 'Dört Mevsim',
  };
  const healthyLog: MaintenanceLog = {
    ...sampleLogs[0],
    id: 'log-healthy',
    vehicleId: 'veh-2',
    odometerKm: 36_000,
    recommendedNextKm: 50_000,
    partsReplaced: ['Motor Yağı', 'Fren Balatası', 'Akü', 'Triger Seti'],
  };

  const summary = extractGarageCriticalSummary(
    [baseVehicle, healthyVehicle],
    [...sampleLogs, healthyLog],
    today,
  );

  assert.equal(summary.criticalVehicleCount, 1);
  assert.equal(summary.alertsByVehicleId['veh-2'].length, 0);
  assert.ok(summary.alertsByVehicleId['veh-1'].length >= 2);
  assert.equal(summary.approachingCount, summary.alertsByVehicleId['veh-1'].length);
});

test('calculateResaleSummaryStats computes total cost, distance since first service, and cost per km', () => {
  const stats = calculateResaleSummaryStats(baseVehicle, sampleLogs);
  // First service is log-2 at 102,500 km (2025-09-20), current odometer is 118,400 km
  assert.equal(stats.firstServiceDate, '2025-09-20');
  assert.equal(stats.firstServiceKm, 102_500);
  assert.equal(stats.latestOdometerKm, 118_400);
  assert.equal(stats.totalDistanceSinceFirstServiceKm, 15_900);
  assert.equal(stats.totalCostTry, 16_200);
  assert.equal(stats.costPerKmTry, Number((16_200 / 15_900).toFixed(2)));
  assert.equal(stats.serviceCount, 2);
  assert.equal(stats.receiptCount, 0);
});

test('calculateResaleSummaryStats handles empty logs and zero-distance single service safely', () => {
  const emptyStats = calculateResaleSummaryStats(baseVehicle, []);
  assert.equal(emptyStats.totalCostTry, 0);
  assert.equal(emptyStats.totalDistanceSinceFirstServiceKm, null);
  assert.equal(emptyStats.firstServiceDate, null);
  assert.equal(emptyStats.costPerKmTry, null);

  const sameKmLog: MaintenanceLog = {
    ...sampleLogs[0],
    odometerKm: baseVehicle.currentOdometerKm,
  };
  const zeroDistStats = calculateResaleSummaryStats(baseVehicle, [sameKmLog]);
  assert.equal(zeroDistStats.totalDistanceSinceFirstServiceKm, 0);
  assert.equal(zeroDistStats.costPerKmTry, null);
});


