import {
  createDemoLogs,
  createDemoVehicles,
  DEMO_USER_ID,
} from '../../data/demoVehicleData';
import type {
  GarageSubscriptionHandlers,
  IGarageRepository,
} from '../../domain/repositories/garageRepository';
import {
  clampInt,
  generateSafeId,
  sanitizeLogPayload,
  sanitizeVehiclePayload,
} from '../../domain/sanitizers';
import { sortLogsDescending } from '../../domain/formatters';
import {
  FIELD_LIMITS,
  type MaintenanceLog,
  type MaintenanceLogInput,
  type Vehicle,
  type VehicleInput,
} from '../../types/vehicle';

const DEMO_VEHICLES_KEY = 'otokarne_demo_vehicles_v1';
const DEMO_LOGS_KEY = 'otokarne_demo_logs_v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * LocalStorage-backed repository for Demo Mode.
 * Uses an in-memory observer list so UI subscriptions stay reactive just like Firestore.
 */
export class LocalDemoGarageRepository implements IGarageRepository {
  readonly mode = 'demo' as const;
  readonly userId = DEMO_USER_ID;

  private readonly storage: StorageLike | null;
  private vehicles: Vehicle[] = [];
  private logs: MaintenanceLog[] = [];
  private readonly listeners = new Set<GarageSubscriptionHandlers>();

  constructor(
    storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null,
  ) {
    this.storage = storage;
    this.hydrate();
  }

  private hydrate(): void {
    if (this.storage) {
      try {
        const rawV = this.storage.getItem(DEMO_VEHICLES_KEY);
        const rawL = this.storage.getItem(DEMO_LOGS_KEY);
        if (rawV && rawL) {
          const parsedV = JSON.parse(rawV) as Vehicle[];
          const parsedL = JSON.parse(rawL) as MaintenanceLog[];
          if (Array.isArray(parsedV) && Array.isArray(parsedL)) {
            this.vehicles = parsedV;
            this.logs = sortLogsDescending(parsedL);
            return;
          }
        }
      } catch {
        // Fall through to clean seed on corrupted JSON
      }
    }

    this.vehicles = createDemoVehicles(DEMO_USER_ID);
    this.logs = sortLogsDescending(createDemoLogs(DEMO_USER_ID));
    this.persist();
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(DEMO_VEHICLES_KEY, JSON.stringify(this.vehicles));
      this.storage.setItem(DEMO_LOGS_KEY, JSON.stringify(this.logs));
    } catch {
      console.warn('[OtoKarne] Demo verileri yerel depolamaya yazılamadı (kota dolmuş olabilir).');
    }
  }

  private emit(): void {
    const vehiclesSnapshot = [...this.vehicles];
    const logsSnapshot = [...this.logs];
    for (const listener of this.listeners) {
      listener.onVehicles(vehiclesSnapshot);
      listener.onLogs(logsSnapshot);
    }
  }

  subscribe(handlers: GarageSubscriptionHandlers): () => void {
    this.listeners.add(handlers);
    handlers.onVehicles([...this.vehicles]);
    handlers.onLogs([...this.logs]);
    return () => {
      this.listeners.delete(handlers);
    };
  }

  async createVehicle(input: VehicleInput): Promise<string> {
    const nowIso = new Date().toISOString();
    const clean = sanitizeVehiclePayload(input);
    const created: Vehicle = {
      id: generateSafeId('veh'),
      userId: DEMO_USER_ID,
      ...clean,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.vehicles = [...this.vehicles, created];
    this.persist();
    this.emit();
    return created.id;
  }

  async updateVehicleProfile(vehicleId: string, input: VehicleInput): Promise<void> {
    const nowIso = new Date().toISOString();
    const clean = sanitizeVehiclePayload(input);
    this.vehicles = this.vehicles.map((v) =>
      v.id === vehicleId ? { ...v, ...clean, updatedAt: nowIso } : v,
    );
    this.persist();
    this.emit();
  }

  async updateVehicleOdometer(vehicleId: string, newOdometerKm: number): Promise<void> {
    const nowIso = new Date().toISOString();
    const safeKm = clampInt(
      newOdometerKm,
      FIELD_LIMITS.ODOMETER_MIN,
      FIELD_LIMITS.ODOMETER_MAX,
      0,
    );
    this.vehicles = this.vehicles.map((v) =>
      v.id === vehicleId ? { ...v, currentOdometerKm: safeKm, updatedAt: nowIso } : v,
    );
    this.persist();
    this.emit();
  }

  async deleteVehicle(vehicleId: string): Promise<void> {
    this.vehicles = this.vehicles.filter((v) => v.id !== vehicleId);
    this.logs = this.logs.filter((l) => l.vehicleId !== vehicleId);
    this.persist();
    this.emit();
  }

  async createMaintenanceLog(input: MaintenanceLogInput): Promise<string> {
    const nowIso = new Date().toISOString();
    const clean = sanitizeLogPayload(input);
    const created: MaintenanceLog = {
      id: generateSafeId('log'),
      userId: DEMO_USER_ID,
      ...clean,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.logs = sortLogsDescending([created, ...this.logs]);
    this.persist();
    this.emit();
    return created.id;
  }

  async updateMaintenanceLog(logId: string, input: MaintenanceLogInput): Promise<void> {
    const nowIso = new Date().toISOString();
    const clean = sanitizeLogPayload(input);
    const { vehicleId: _immutableVehicleId, ...updatable } = clean;
    this.logs = sortLogsDescending(
      this.logs.map((l) => (l.id === logId ? { ...l, ...updatable, updatedAt: nowIso } : l)),
    );
    this.persist();
    this.emit();
  }

  async deleteMaintenanceLog(log: MaintenanceLog): Promise<void> {
    this.logs = this.logs.filter((l) => l.id !== log.id);
    this.persist();
    this.emit();
  }

  async seedSampleData(): Promise<string> {
    this.vehicles = createDemoVehicles(DEMO_USER_ID);
    this.logs = sortLogsDescending(createDemoLogs(DEMO_USER_ID));
    this.persist();
    this.emit();
    return this.vehicles[0]?.id ?? '';
  }
}
