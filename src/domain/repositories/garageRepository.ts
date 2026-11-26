import type {
  MaintenanceLog,
  MaintenanceLogInput,
  Vehicle,
  VehicleInput,
} from '../../types/vehicle';

export interface GarageSubscriptionHandlers {
  onVehicles: (vehicles: Vehicle[]) => void;
  onLogs: (logs: MaintenanceLog[]) => void;
  onError: (message: string) => void;
}

/**
 * Dependency-Inversion contract for vehicle & maintenance persistence.
 * Allows seamless swapping between Cloud Firestore, Local Demo Storage, or future backends.
 */
export interface IGarageRepository {
  readonly mode: 'cloud' | 'demo';
  readonly userId: string;

  subscribe(handlers: GarageSubscriptionHandlers): () => void;
  createVehicle(input: VehicleInput): Promise<string>;
  updateVehicleProfile(vehicleId: string, input: VehicleInput): Promise<void>;
  updateVehicleOdometer(vehicleId: string, newOdometerKm: number): Promise<void>;
  deleteVehicle(vehicleId: string): Promise<void>;
  createMaintenanceLog(input: MaintenanceLogInput): Promise<string>;
  updateMaintenanceLog(logId: string, input: MaintenanceLogInput): Promise<void>;
  deleteMaintenanceLog(log: MaintenanceLog): Promise<void>;
  seedSampleData(): Promise<string>;
}
