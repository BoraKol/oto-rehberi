import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGarageShareCardModel,
  buildGarageShareFilename,
} from './garageShareCard';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';

const SAMPLE_VEHICLE: Vehicle = {
  id: 'veh-corsa',
  userId: 'user-1',
  brand: 'Opel',
  model: 'Corsa 1.2 Turbo Elegance',
  year: 2021,
  fuelType: 'Benzin',
  transmission: 'Otomatik',
  nickname: 'Günlük Hatchback',
  currentOdometerKm: 118400,
  oilIntervalKm: 10000,
  oilIntervalDays: 365,
  tuvturkDueDate: '2027-06-14',
  trafficInsuranceDueDate: '2026-12-18',
  kaskoDueDate: '2027-02-05',
  tireType: 'Yaz',
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const SAMPLE_LOGS: MaintenanceLog[] = [
  {
    id: 'log-1',
    userId: 'user-1',
    vehicleId: 'veh-corsa',
    date: '2026-03-14',
    odometerKm: 110800,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi', 'Hava Filtresi'],
    fluidSpec: '5W-30',
    workshopName: 'Bosch Car Service',
    totalCostTry: 6800,
    recommendedNextKm: 120800,
    notes: 'Yıllık bakım yapıldı.',
    receiptUrl: 'https://example.com/r1.jpg',
    receiptPath: null,
    receiptFileName: 'r1.jpg',
    receiptMimeType: 'image/jpeg',
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
  {
    id: 'log-2',
    userId: 'user-1',
    vehicleId: 'veh-corsa',
    date: '2025-09-19',
    odometerKm: 101600,
    category: 'Fren & Yürüyen',
    partsReplaced: ['Ön Fren Balataları', 'Ön Fren Diskleri'],
    fluidSpec: 'DOT 4',
    workshopName: 'Maslak Oto',
    totalCostTry: 9400,
    recommendedNextKm: null,
    notes: '',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2025-09-19T10:00:00Z',
    updatedAt: '2025-09-19T10:00:00Z',
  },
];

test('buildGarageShareFilename transliterates Turkish letters and emits clean .png name', () => {
  const filename = buildGarageShareFilename(
    { year: 2023, brand: 'Şkoda', model: 'Süperb 1.5 Çift Kavrama' },
    new Date(2026, 10, 26),
  );
  assert.equal(filename, 'otokarne-2023-skoda-superb-1-5-cift-kavrama-ozet-2026-11-26.png');
});

test('buildGarageShareCardModel summarizes maintenance totals and prioritizes urgent reminders first', () => {
  const now = new Date('2026-11-26T10:00:00Z');
  const model = buildGarageShareCardModel(SAMPLE_VEHICLE, SAMPLE_LOGS, now);

  assert.equal(model.vehicleTitle, '2021 Opel Corsa 1.2 Turbo Elegance');
  assert.equal(model.totalLogsCount, 2);
  assert.equal(model.kpis.length, 4);
  assert.equal(model.kpis[0].value, '2 Kayıt');
  assert.equal(model.kpis[0].sublabel, '1 belgeli servis fişi');
  assert.equal(model.kpis[1].value, '16.200 TL');

  // Approaching reminders (seasonal tire & traffic insurance) must come before normal ones
  assert.equal(model.reminders.length, 4);
  assert.equal(model.urgentCount, 2);
  assert.equal(model.reminders[0].status, 'YAKLASIYOR');
  assert.equal(model.reminders[1].status, 'YAKLASIYOR');
  assert.equal(model.recentLogs.length, 2);
  assert.equal(model.recentLogs[0].id, 'log-1');
  assert.equal(model.criticalParts.length, 3);
});

test('buildGarageShareCardModel puts overdue reminders first and handles vehicles with zero logs', () => {
  const overdueVehicle: Vehicle = {
    ...SAMPLE_VEHICLE,
    tuvturkDueDate: '2026-11-01', // overdue relative to Nov 26, 2026
    trafficInsuranceDueDate: '2027-08-01',
    kaskoDueDate: '2027-09-01',
    tireType: 'Dört Mevsim',
  };

  const now = new Date('2026-11-26T10:00:00Z');
  const model = buildGarageShareCardModel(overdueVehicle, [], now);

  assert.equal(model.overallStatus, 'GECIKTI');
  assert.equal(model.reminders[0].status, 'GECIKTI');
  assert.equal(model.reminders[0].statusLabel, 'ACİL');
  assert.equal(model.totalLogsCount, 0);
  assert.equal(model.kpis[0].value, '0 Kayıt');
  assert.equal(model.kpis[1].value, 'Kayıt yok');
  assert.equal(model.recentLogs.length, 0);
});
