import test from 'node:test';
import assert from 'node:assert/strict';
import type { Firestore } from 'firebase/firestore';
import { createGarageRepository } from './garageRepositoryFactory';
import { LocalDemoGarageRepository } from './localDemoGarageRepository';
import type { MaintenanceLog, Vehicle } from '../../types/vehicle';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

test('createGarageRepository strictly isolates cloud users from demo mode', () => {
  const fakeFirestore = {} as Firestore;

  const cloudRepo = createGarageRepository({
    userId: 'uid-alice',
    isDemoMode: false,
    firestore: fakeFirestore,
  });
  assert.ok(cloudRepo);
  assert.equal(cloudRepo.mode, 'cloud');
  assert.equal(cloudRepo.userId, 'uid-alice');

  // Even if demo flag were accidentally true alongside a signed-in user, cloud strategy wins
  const cloudPriorityRepo = createGarageRepository({
    userId: 'uid-bob',
    isDemoMode: true,
    firestore: fakeFirestore,
  });
  assert.ok(cloudPriorityRepo);
  assert.equal(cloudPriorityRepo.mode, 'cloud');
  assert.equal(cloudPriorityRepo.userId, 'uid-bob');

  const demoRepo = createGarageRepository({
    userId: null,
    isDemoMode: true,
    firestore: null,
  });
  assert.ok(demoRepo);
  assert.equal(demoRepo.mode, 'demo');

  const noneRepo = createGarageRepository({
    userId: null,
    isDemoMode: false,
    firestore: fakeFirestore,
  });
  assert.equal(noneRepo, null);
});

test('LocalDemoGarageRepository.deleteVehicle cascades to vehicle logs while preserving other vehicles', async () => {
  const storage = createMemoryStorage();
  const repo = new LocalDemoGarageRepository(storage);

  let latestVehicles: Vehicle[] = [];
  let latestLogs: MaintenanceLog[] = [];
  const unsubscribe = repo.subscribe({
    onVehicles: (v) => {
      latestVehicles = v;
    },
    onLogs: (l) => {
      latestLogs = l;
    },
    onError: () => {},
  });

  assert.equal(latestVehicles.length, 2);
  const corsa = latestVehicles.find((v) => v.brand === 'Opel')!;
  const golf = latestVehicles.find((v) => v.brand === 'Volkswagen')!;
  assert.ok(latestLogs.some((l) => l.vehicleId === corsa.id));
  assert.ok(latestLogs.some((l) => l.vehicleId === golf.id));

  await repo.deleteVehicle(corsa.id);

  assert.equal(latestVehicles.length, 1);
  assert.equal(latestVehicles[0].id, golf.id);
  assert.equal(
    latestLogs.some((l) => l.vehicleId === corsa.id),
    false,
  );
  assert.equal(
    latestLogs.some((l) => l.vehicleId === golf.id),
    true,
  );

  // Deleting the remaining vehicle persists an empty garage that survives reload
  await repo.deleteVehicle(golf.id);
  assert.equal(latestVehicles.length, 0);
  assert.equal(latestLogs.length, 0);
  unsubscribe();

  const reloadedRepo = new LocalDemoGarageRepository(storage);
  let reloadedVehicles: Vehicle[] = [];
  reloadedRepo.subscribe({
    onVehicles: (v) => {
      reloadedVehicles = v;
    },
    onLogs: () => {},
    onError: () => {},
  })();
  assert.equal(reloadedVehicles.length, 0);
});
