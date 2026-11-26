import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessVehicleLogsCriticalStatus,
  countCategories,
  countCriticalStatuses,
  filterMaintenanceLogs,
  sortMaintenanceLogs,
} from './historyFilter';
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

const baseLogs: MaintenanceLog[] = [
  {
    id: 'log-oil',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2026-03-14',
    odometerKm: 110_800,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi'],
    fluidSpec: 'Castrol Edge 5W-30 LL',
    workshopName: 'Bostancı Bosch Car Service',
    totalCostTry: 6_800,
    recommendedNextKm: 120_800,
    notes: '10.000 km bakımı yapıldı.',
    receiptUrl: 'data:image/svg+xml;base64,abc',
    receiptPath: null,
    receiptFileName: 'fis.svg',
    receiptMimeType: 'image/svg+xml',
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
  {
    id: 'log-tire',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2025-04-08',
    odometerKm: 93_400,
    category: 'Lastik',
    partsReplaced: ['4 Adet Yaz Lastiği (205/55 R16)'],
    fluidSpec: null,
    workshopName: 'Ümraniye Lastik Park',
    totalCostTry: 14_200,
    recommendedNextKm: null,
    notes: 'Yaz lastiği takıldı.',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2025-04-08T10:00:00Z',
    updatedAt: '2025-04-08T10:00:00Z',
  },
  {
    id: 'log-brakes',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2025-09-19',
    odometerKm: 101_600,
    category: 'Fren & Yürüyen',
    partsReplaced: ['Ön Fren Balataları (Bosch)'],
    fluidSpec: 'ATE DOT 4',
    workshopName: 'Maslak Fren',
    totalCostTry: 9_400,
    recommendedNextKm: null,
    notes: 'Ön balatalar değişti.',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2025-09-19T10:00:00Z',
    updatedAt: '2025-09-19T10:00:00Z',
  },
  {
    id: 'log-old-oil',
    userId: 'demo-user',
    vehicleId: 'veh-1',
    date: '2024-06-11',
    odometerKm: 80_100,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Buji Takımı'],
    fluidSpec: 'Liqui Moly 5W-30',
    workshopName: 'Bostancı Bosch Car Service',
    totalCostTry: 7_200,
    recommendedNextKm: 90_100,
    notes: 'Eski periyodik bakım — yeni bakım ile kapatıldı.',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2024-06-11T10:00:00Z',
    updatedAt: '2024-06-11T10:00:00Z',
  },
];

test('assesses seasonal tire log as YAKLASIYOR before Dec 1 and does not flag superseded oil logs', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25
  const assessments = assessVehicleLogsCriticalStatus(baseVehicle, baseLogs, today);

  assert.equal(assessments['log-tire'].status, 'YAKLASIYOR');
  assert.equal(assessments['log-tire'].primaryLabel, 'Mevsimsel Lastik');
  assert.equal(assessments['log-oil'].status, 'OK');
  assert.equal(assessments['log-old-oil'].status, 'OK');
  assert.equal(assessments['log-brakes'].status, 'OK');

  const counts = countCriticalStatuses(baseLogs, assessments);
  assert.deepEqual(counts, { all: 4, critical: 1, overdue: 0, approaching: 1 });
});

test('marks latest periodic oil log as GECIKTI when odometer exceeds recommendedNextKm and supports overdue/approaching/critical filters', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const overdueVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 122_000, // exceeds 120,800 km oil target
  };

  const assessments = assessVehicleLogsCriticalStatus(overdueVehicle, baseLogs, today);
  assert.equal(assessments['log-oil'].status, 'GECIKTI');
  assert.equal(assessments['log-tire'].status, 'YAKLASIYOR');
  assert.equal(assessments['log-old-oil'].status, 'OK');

  const overdueOnly = filterMaintenanceLogs('veh-1', baseLogs, assessments, {
    search: '',
    categoryFilter: 'Tümü',
    onlyWithReceipt: false,
    criticalFilter: 'overdue',
  });
  assert.deepEqual(
    overdueOnly.map((l) => l.id),
    ['log-oil'],
  );

  const approachingOnly = filterMaintenanceLogs('veh-1', baseLogs, assessments, {
    search: '',
    categoryFilter: 'Tümü',
    onlyWithReceipt: false,
    criticalFilter: 'approaching',
  });
  assert.deepEqual(
    approachingOnly.map((l) => l.id),
    ['log-tire'],
  );

  const allCritical = filterMaintenanceLogs('veh-1', baseLogs, assessments, {
    search: '',
    categoryFilter: 'Tümü',
    onlyWithReceipt: false,
    criticalFilter: 'critical',
  });
  assert.deepEqual(
    allCritical.map((l) => l.id),
    ['log-oil', 'log-tire'],
  );
});

test('search input matches critical status Turkish keywords and combines cleanly with category/receipt filters', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const overdueVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 122_000,
  };
  const assessments = assessVehicleLogsCriticalStatus(overdueVehicle, baseLogs, today);

  const searchOverdue = filterMaintenanceLogs('veh-1', baseLogs, assessments, {
    search: 'gecikmiş',
    categoryFilter: 'Tümü',
    onlyWithReceipt: false,
    criticalFilter: 'all',
  });
  assert.deepEqual(
    searchOverdue.map((l) => l.id),
    ['log-oil'],
  );

  const searchApproaching = filterMaintenanceLogs('veh-1', baseLogs, assessments, {
    search: 'yaklaşan',
    categoryFilter: 'Tümü',
    onlyWithReceipt: false,
    criticalFilter: 'all',
  });
  assert.deepEqual(
    searchApproaching.map((l) => l.id),
    ['log-tire'],
  );

  // Combining critical + receipt filter only returns log-oil (which has a receipt)
  const criticalWithReceipt = filterMaintenanceLogs('veh-1', baseLogs, assessments, {
    search: '',
    categoryFilter: 'Tümü',
    onlyWithReceipt: true,
    criticalFilter: 'critical',
  });
  assert.deepEqual(
    criticalWithReceipt.map((l) => l.id),
    ['log-oil'],
  );
});

test('flags critical part replacement log when driven distance nears or exceeds component lifespan', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const wornBrakeVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 138_000, // 36,400 km since 101,600 km brake change -> 3,600 km left (<= 6,000 warn)
  };
  const assessments = assessVehicleLogsCriticalStatus(wornBrakeVehicle, baseLogs, today);
  assert.equal(assessments['log-brakes'].status, 'YAKLASIYOR');
  assert.equal(assessments['log-brakes'].primaryLabel, 'Fren Balataları');
});

test('sorts maintenance logs by date, cost (with nulls last), and odometer in desc and asc order', () => {
  const logsWithNullCost: MaintenanceLog[] = [
    ...baseLogs,
    {
      ...baseLogs[0],
      id: 'log-no-cost',
      date: '2025-11-01',
      odometerKm: 105_000,
      category: 'Diğer',
      totalCostTry: null,
    },
  ];

  // Date ascending vs descending
  assert.deepEqual(
    sortMaintenanceLogs(logsWithNullCost, 'date', 'desc').map((l) => l.id),
    ['log-oil', 'log-no-cost', 'log-brakes', 'log-tire', 'log-old-oil'],
  );
  assert.deepEqual(
    sortMaintenanceLogs(logsWithNullCost, 'date', 'asc').map((l) => l.id),
    ['log-old-oil', 'log-tire', 'log-brakes', 'log-no-cost', 'log-oil'],
  );

  // Cost descending & ascending — null cost always stays at the end
  assert.deepEqual(
    sortMaintenanceLogs(logsWithNullCost, 'cost', 'desc').map((l) => l.id),
    ['log-tire', 'log-brakes', 'log-old-oil', 'log-oil', 'log-no-cost'],
  );
  assert.deepEqual(
    sortMaintenanceLogs(logsWithNullCost, 'cost', 'asc').map((l) => l.id),
    ['log-oil', 'log-old-oil', 'log-brakes', 'log-tire', 'log-no-cost'],
  );

  // Odometer descending & ascending
  assert.deepEqual(
    sortMaintenanceLogs(logsWithNullCost, 'odometer', 'desc').map((l) => l.id),
    ['log-oil', 'log-no-cost', 'log-brakes', 'log-tire', 'log-old-oil'],
  );
  assert.deepEqual(
    sortMaintenanceLogs(logsWithNullCost, 'odometer', 'asc').map((l) => l.id),
    ['log-old-oil', 'log-tire', 'log-brakes', 'log-no-cost', 'log-oil'],
  );
});

test('counts categories accurately and combines category filter with custom sorting', () => {
  const counts = countCategories(baseLogs);
  assert.deepEqual(counts, {
    Tümü: 4,
    'Periyodik Bakım': 2,
    'Fren & Yürüyen': 1,
    Lastik: 1,
    'Akü & Elektrik': 0,
    Diğer: 0,
  });

  const periodicByCostDesc = filterMaintenanceLogs('veh-1', baseLogs, {}, {
    search: '',
    categoryFilter: 'Periyodik Bakım',
    onlyWithReceipt: false,
    criticalFilter: 'all',
    sortBy: 'cost',
    sortDirection: 'desc',
  });
  assert.deepEqual(
    periodicByCostDesc.map((l) => l.id),
    ['log-old-oil', 'log-oil'], // 7.200 TL before 6.800 TL
  );

  const brakesOnly = filterMaintenanceLogs('veh-1', baseLogs, {}, {
    search: '',
    categoryFilter: 'Fren & Yürüyen',
    onlyWithReceipt: false,
    criticalFilter: 'all',
    sortBy: 'odometer',
    sortDirection: 'asc',
  });
  assert.deepEqual(
    brakesOnly.map((l) => l.id),
    ['log-brakes'],
  );
});
