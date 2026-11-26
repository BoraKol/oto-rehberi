import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoLogs, createDemoVehicles } from '../data/demoVehicleData';
import type { Vehicle } from '../types/vehicle';
import {
  buildCalendarMonthGrid,
  buildPlanningHorizon,
  buildUpcomingCalendarTimeline,
  filterTimelineMilestones,
  getInitialCalendarMonth,
} from './upcomingTimeline';

test('buildUpcomingCalendarTimeline sorts periodic maintenance, inspection, and insurance chronologically', () => {
  const vehicles = createDemoVehicles();
  const logs = createDemoLogs();
  const corsa = vehicles[0];
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25

  const timeline = buildUpcomingCalendarTimeline(corsa, logs, today);

  assert.equal(timeline.milestones.length, 4);
  assert.equal(timeline.missingLabels.length, 0);

  // Verify strict ascending chronological order by remainingDays
  for (let i = 1; i < timeline.milestones.length; i++) {
    assert.ok(
      timeline.milestones[i].remainingDays >= timeline.milestones[i - 1].remainingDays,
      `Expected ${timeline.milestones[i].id} to be on or after ${timeline.milestones[i - 1].id}`,
    );
  }

  // First upcoming item for Corsa on 2026-11-25 is Traffic Insurance (2026-12-18, 23 days)
  assert.equal(timeline.nextMilestone?.id, 'traffic-insurance');
  assert.equal(timeline.nextMilestone?.remainingDays, 23);
  assert.equal(timeline.nextMilestone?.status, 'YAKLASIYOR');
  assert.equal(timeline.countsByCategory.all, 4);
  assert.equal(timeline.countsByCategory.bakim, 1);
  assert.equal(timeline.countsByCategory.muayene, 1);
  assert.equal(timeline.countsByCategory.sigorta, 2);

  // TÜVTÜRK is last (2027-06-14)
  assert.equal(timeline.milestones[timeline.milestones.length - 1].id, 'tuvturk');
});

test('buildUpcomingCalendarTimeline surfaces overdue inspection first and flags status correctly', () => {
  const overdueVehicle: Vehicle = {
    id: 'veh-overdue',
    userId: 'u1',
    brand: 'Renault',
    model: 'Clio 1.0 TCe',
    year: 2020,
    fuelType: 'Benzin',
    transmission: 'Otomatik',
    nickname: '',
    currentOdometerKm: 65_000,
    oilIntervalKm: 10_000,
    oilIntervalDays: 365,
    tuvturkDueDate: '2026-11-10', // 15 days overdue
    trafficInsuranceDueDate: '2027-01-15',
    kaskoDueDate: '', // intentionally blank
    tireType: 'Dört Mevsim',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2026-11-25T00:00:00Z',
  };

  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));
  const timeline = buildUpcomingCalendarTimeline(overdueVehicle, [], today);

  assert.equal(timeline.milestones[0].id, 'tuvturk');
  assert.equal(timeline.milestones[0].status, 'GECIKTI');
  assert.equal(timeline.milestones[0].remainingDays, -15);
  assert.equal(timeline.milestones[0].countdownLabel, '15 gün gecikti');
  assert.equal(timeline.overdueCount, 1);
  assert.deepEqual(timeline.missingLabels, ['Kasko Poliçesi']);
});

test('filterTimelineMilestones filters by category cleanly', () => {
  const vehicles = createDemoVehicles();
  const logs = createDemoLogs();
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0));

  const timeline = buildUpcomingCalendarTimeline(vehicles[0], logs, today);

  assert.equal(filterTimelineMilestones(timeline.milestones, 'all').length, 4);
  assert.equal(filterTimelineMilestones(timeline.milestones, 'sigorta').length, 2);
  assert.equal(filterTimelineMilestones(timeline.milestones, 'muayene').length, 1);
  assert.equal(filterTimelineMilestones(timeline.milestones, 'bakim').length, 1);
  assert.equal(filterTimelineMilestones(timeline.milestones, 'bakim')[0].id, 'periodic-oil');
});

test('buildCalendarMonthGrid produces Monday-first Turkish grid and maps milestones onto exact dates', () => {
  const vehicles = createDemoVehicles();
  const logs = createDemoLogs();
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // 2026-11-25
  const timeline = buildUpcomingCalendarTimeline(vehicles[0], logs, today);

  // Initial month should jump straight to December 2026 (Traffic Insurance: 2026-12-18)
  const initial = getInitialCalendarMonth(timeline.milestones, today);
  assert.deepEqual(initial, { year: 2026, monthIndex: 11 });

  const decGrid = buildCalendarMonthGrid(2026, 11, timeline.milestones, timeline.todayIso);
  assert.equal(decGrid.monthLabel, 'Aralık 2026');
  assert.equal(decGrid.cells.length % 7, 0);

  // Dec 1, 2026 is Tuesday -> index 1 in Monday-first grid
  assert.equal(decGrid.cells[1].isoDate, '2026-12-01');
  assert.equal(decGrid.cells[1].inCurrentMonth, true);
  assert.equal(decGrid.cells[0].inCurrentMonth, false);

  const dec18 = decGrid.cells.find((c) => c.isoDate === '2026-12-18');
  assert.ok(dec18);
  assert.equal(dec18.milestones.length, 1);
  assert.equal(dec18.milestones[0].id, 'traffic-insurance');
});

test('buildPlanningHorizon builds 12 rolling months with urgency flags for upcoming dates', () => {
  const vehicles = createDemoVehicles();
  const logs = createDemoLogs();
  const today = new Date(Date.UTC(2026, 10, 25, 12, 0, 0)); // Nov 2026
  const timeline = buildUpcomingCalendarTimeline(vehicles[0], logs, today);

  const horizon = buildPlanningHorizon(timeline.milestones, today, 12);
  assert.equal(horizon.length, 12);
  assert.equal(horizon[0].key, '2026-11');
  assert.equal(horizon[0].isCurrentMonth, true);

  const dec2026 = horizon.find((m) => m.key === '2026-12');
  assert.ok(dec2026);
  assert.equal(dec2026.milestones.length, 1);
  assert.equal(dec2026.highestUrgency, 'YAKLASIYOR');

  const feb2027 = horizon.find((m) => m.key === '2027-02');
  assert.ok(feb2027);
  assert.equal(feb2027.milestones.length, 2); // Periodic oil + Kasko
  assert.equal(feb2027.highestUrgency, 'OK');

  const jun2027 = horizon.find((m) => m.key === '2027-06');
  assert.ok(jun2027);
  assert.equal(jun2027.milestones[0].id, 'tuvturk');
});
