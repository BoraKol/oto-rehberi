import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSmartMaintenanceForecast } from './maintenanceForecast';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';

const baseVehicle: Vehicle = {
  id: 'veh-corsa',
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

const demoStyleLogs: MaintenanceLog[] = [
  {
    id: 'l-1',
    userId: 'demo-user',
    vehicleId: 'veh-corsa',
    date: '2026-03-14',
    odometerKm: 110_800,
    category: 'Periyodik Bakım',
    partsReplaced: ['Motor Yağı', 'Yağ Filtresi'],
    fluidSpec: 'Castrol 5W-30',
    workshopName: 'Bostancı Bosch',
    totalCostTry: 6_800,
    recommendedNextKm: 120_800,
    notes: '10 bin bakımı',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
  {
    id: 'l-2',
    userId: 'demo-user',
    vehicleId: 'veh-corsa',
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
    id: 'l-3',
    userId: 'demo-user',
    vehicleId: 'veh-corsa',
    date: '2024-06-11',
    odometerKm: 80_100,
    category: 'Periyodik Bakım',
    partsReplaced: ['Triger Kayış Seti', 'Motor Yağı'],
    fluidSpec: 'Liqui Moly 5W-30',
    workshopName: 'Bostancı Bosch',
    totalCostTry: 16_900,
    recommendedNextKm: 90_100,
    notes: '80 bin ağır bakım',
    receiptUrl: null,
    receiptPath: null,
    receiptFileName: null,
    receiptMimeType: null,
    createdAt: '2024-06-11T10:00:00Z',
    updatedAt: '2024-06-11T10:00:00Z',
  },
];

test('forecasts next periodic maintenance date and km from driving pace before calendar limit', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25
  const forecast = calculateSmartMaintenanceForecast(baseVehicle, demoStyleLogs, today);

  assert.equal(forecast.targetKm, 120_800);
  assert.equal(forecast.remainingKm, 2_400);
  assert.equal(forecast.trigger, 'odometer');
  assert.equal(forecast.confidence, 'high');
  assert.ok(forecast.remainingDays > 50 && forecast.remainingDays < 90);
  assert.ok(forecast.monthlyKmRate >= 900 && forecast.monthlyKmRate <= 1200);
  assert.ok(forecast.daysEarlierThanCalendar !== null && forecast.daysEarlierThanCalendar > 20);
  assert.equal(forecast.calendarDueDateIso, '2027-03-14');
});

test('learns user historical periodic interval when consecutive periodic logs follow a regular cycle', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const regularLogs: MaintenanceLog[] = [
    {
      ...demoStyleLogs[0],
      id: 'reg-1',
      date: '2025-05-01',
      odometerKm: 100_000,
      recommendedNextKm: null,
    },
    {
      ...demoStyleLogs[0],
      id: 'reg-2',
      date: '2026-01-15',
      odometerKm: 109_000,
      recommendedNextKm: null,
    },
    {
      ...demoStyleLogs[0],
      id: 'reg-3',
      date: '2026-09-25',
      odometerKm: 118_000,
      recommendedNextKm: null,
    },
  ];
  const regularVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 120_500,
  };

  const forecast = calculateSmartMaintenanceForecast(regularVehicle, regularLogs, today);
  assert.equal(forecast.learnedFromHistory, true);
  assert.equal(forecast.effectiveIntervalKm, 9_000);
  assert.equal(forecast.targetKm, 127_000);
  assert.equal(forecast.remainingKm, 6_500);
});

test('flags overdue forecast when current odometer exceeds target km', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const overdueVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 122_000,
  };
  const forecast = calculateSmartMaintenanceForecast(overdueVehicle, demoStyleLogs, today);
  assert.equal(forecast.status, 'GECIKTI');
  assert.equal(forecast.trigger, 'overdue');
  assert.equal(forecast.remainingKm, -1_200);
  assert.match(forecast.insightText, /aşıldı/i);
});

test('picks calendar trigger for low-mileage driver when annual limit arrives before km limit', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const lowMileageVehicle: Vehicle = {
    ...baseVehicle,
    currentOdometerKm: 112_200, // only 1,400 km driven in 256 days (~5.5 km/day)
  };
  const forecast = calculateSmartMaintenanceForecast(lowMileageVehicle, [demoStyleLogs[0]], today);
  assert.equal(forecast.trigger, 'calendar');
  assert.equal(forecast.estimatedDateIso, '2027-03-14');
  assert.equal(forecast.remainingDays, 109);
});

test('provides graceful baseline forecast when vehicle has no maintenance logs', () => {
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const forecast = calculateSmartMaintenanceForecast(baseVehicle, [], today);
  assert.equal(forecast.confidence, 'baseline');
  assert.equal(forecast.trigger, 'baseline');
  assert.equal(forecast.targetKm, baseVehicle.currentOdometerKm + baseVehicle.oilIntervalKm);
});
