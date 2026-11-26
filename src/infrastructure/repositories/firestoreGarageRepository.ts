import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { createDemoLogs, createDemoVehicles } from '../../data/demoVehicleData';
import { sortLogsDescending } from '../../domain/formatters';
import type {
  GarageSubscriptionHandlers,
  IGarageRepository,
} from '../../domain/repositories/garageRepository';
import {
  AppDataError,
  clampInt,
  generateSafeId,
  sanitizeLogPayload,
  sanitizeVehiclePayload,
  type DataOperationType,
} from '../../domain/sanitizers';
import { deleteReceiptFile } from '../../services/storageService';
import {
  FIELD_LIMITS,
  type FuelType,
  type MaintenanceCategory,
  type MaintenanceLog,
  type MaintenanceLogInput,
  type TireType,
  type TransmissionType,
  type Vehicle,
  type VehicleInput,
} from '../../types/vehicle';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function mapFirestoreError(error: unknown, operation: DataOperationType): AppDataError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : 'unknown';

  if (code === 'permission-denied') {
    return new AppDataError(
      operation,
      code,
      'Bu işlem için yetkiniz doğrulanamadı. E-posta adresinizin doğrulandığından emin olun.',
    );
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return new AppDataError(
      operation,
      code,
      'Bulut veritabanına şu anda ulaşılamıyor. İnternet bağlantınızı kontrol edin.',
    );
  }
  return new AppDataError(
    operation,
    code,
    'Veri işlemi sırasında beklenmeyen bir sorun oluştu. Lütfen tekrar deneyin.',
  );
}

/**
 * Cloud Firestore implementation of IGarageRepository.
 * Enforces Zero-KVKK payload sanitization and never leaks auth PII into logs or thrown errors.
 */
export class FirestoreGarageRepository implements IGarageRepository {
  readonly mode = 'cloud' as const;
  readonly userId: string;
  private readonly firestore: Firestore;

  constructor(firestore: Firestore, userId: string) {
    this.firestore = firestore;
    this.userId = userId;
  }

  subscribe(handlers: GarageSubscriptionHandlers): () => void {
    const vehiclesQuery = query(
      collection(this.firestore, 'users', this.userId, 'vehicles'),
      where('userId', '==', this.userId),
    );
    const logsQuery = query(
      collection(this.firestore, 'users', this.userId, 'logs'),
      where('userId', '==', this.userId),
    );

    const unsubVehicles = onSnapshot(
      vehiclesQuery,
      (snapshot) => {
        const list: Vehicle[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId ?? this.userId),
            brand: String(data.brand ?? ''),
            model: String(data.model ?? ''),
            year: Number(data.year ?? 2020),
            fuelType: (data.fuelType as FuelType) ?? 'Benzin',
            transmission: (data.transmission as TransmissionType) ?? 'Otomatik',
            nickname: String(data.nickname ?? ''),
            currentOdometerKm: Number(data.currentOdometerKm ?? 0),
            oilIntervalKm: Number(data.oilIntervalKm ?? 10_000),
            oilIntervalDays: Number(data.oilIntervalDays ?? 365),
            tuvturkDueDate: String(data.tuvturkDueDate ?? ''),
            trafficInsuranceDueDate: String(data.trafficInsuranceDueDate ?? ''),
            kaskoDueDate: String(data.kaskoDueDate ?? ''),
            tireType: (data.tireType as TireType) ?? 'Yaz',
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        handlers.onVehicles(list);
      },
      (err) => {
        const mapped = mapFirestoreError(err, 'list');
        handlers.onError(mapped.message);
      },
    );

    const unsubLogs = onSnapshot(
      logsQuery,
      (snapshot) => {
        const list: MaintenanceLog[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId ?? this.userId),
            vehicleId: String(data.vehicleId ?? ''),
            date: String(data.date ?? ''),
            odometerKm: Number(data.odometerKm ?? 0),
            category: (data.category as MaintenanceCategory) ?? 'Diğer',
            partsReplaced: Array.isArray(data.partsReplaced)
              ? data.partsReplaced.map((p: unknown) => String(p))
              : [],
            fluidSpec: data.fluidSpec ? String(data.fluidSpec) : null,
            workshopName: data.workshopName ? String(data.workshopName) : null,
            totalCostTry: typeof data.totalCostTry === 'number' ? data.totalCostTry : null,
            recommendedNextKm:
              typeof data.recommendedNextKm === 'number' ? data.recommendedNextKm : null,
            notes: String(data.notes ?? ''),
            receiptUrl: data.receiptUrl ? String(data.receiptUrl) : null,
            receiptPath: data.receiptPath ? String(data.receiptPath) : null,
            receiptFileName: data.receiptFileName ? String(data.receiptFileName) : null,
            receiptMimeType: data.receiptMimeType ? String(data.receiptMimeType) : null,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        handlers.onLogs(sortLogsDescending(list));
      },
      (err) => {
        const mapped = mapFirestoreError(err, 'list');
        handlers.onError(mapped.message);
      },
    );

    return () => {
      unsubVehicles();
      unsubLogs();
    };
  }

  async createVehicle(input: VehicleInput): Promise<string> {
    const id = generateSafeId('veh');
    const clean = sanitizeVehiclePayload(input);
    try {
      await setDoc(doc(this.firestore, 'users', this.userId, 'vehicles', id), {
        userId: this.userId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return id;
    } catch (err) {
      throw mapFirestoreError(err, 'create');
    }
  }

  async updateVehicleOdometer(vehicleId: string, newOdometerKm: number): Promise<void> {
    const safeKm = clampInt(
      newOdometerKm,
      FIELD_LIMITS.ODOMETER_MIN,
      FIELD_LIMITS.ODOMETER_MAX,
      0,
    );
    try {
      await updateDoc(doc(this.firestore, 'users', this.userId, 'vehicles', vehicleId), {
        currentOdometerKm: safeKm,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      throw mapFirestoreError(err, 'update');
    }
  }

  async updateVehicleProfile(vehicleId: string, input: VehicleInput): Promise<void> {
    const clean = sanitizeVehiclePayload(input);
    try {
      await updateDoc(doc(this.firestore, 'users', this.userId, 'vehicles', vehicleId), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      throw mapFirestoreError(err, 'update');
    }
  }

  async deleteVehicle(vehicleId: string): Promise<void> {
    try {
      // Single-field filter complies with firestore.rules `list` policy without requiring a composite index
      const logsQuery = query(
        collection(this.firestore, 'users', this.userId, 'logs'),
        where('userId', '==', this.userId),
      );
      const logsSnapshot = await getDocs(logsQuery);
      const vehicleLogDocs = logsSnapshot.docs.filter((d) => d.data().vehicleId === vehicleId);

      // Clean up associated invoice/receipt blobs from Firebase Storage
      for (const logDoc of vehicleLogDocs) {
        const receiptPath = logDoc.data().receiptPath;
        if (typeof receiptPath === 'string' && receiptPath.length > 0) {
          await deleteReceiptFile(receiptPath);
        }
      }

      // Delete child logs first and then the parent vehicle in chunked atomic batches (< 500 ops/batch)
      const MAX_BATCH_OPS = 450;
      const refsToDelete = [
        ...vehicleLogDocs.map((d) => d.ref),
        doc(this.firestore, 'users', this.userId, 'vehicles', vehicleId),
      ];

      for (let i = 0; i < refsToDelete.length; i += MAX_BATCH_OPS) {
        const batch = writeBatch(this.firestore);
        for (const targetRef of refsToDelete.slice(i, i + MAX_BATCH_OPS)) {
          batch.delete(targetRef);
        }
        await batch.commit();
      }
    } catch (err) {
      throw mapFirestoreError(err, 'delete');
    }
  }

  async createMaintenanceLog(input: MaintenanceLogInput): Promise<string> {
    const id = generateSafeId('log');
    const clean = sanitizeLogPayload(input);
    try {
      await setDoc(doc(this.firestore, 'users', this.userId, 'logs', id), {
        userId: this.userId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return id;
    } catch (err) {
      throw mapFirestoreError(err, 'create');
    }
  }

  async updateMaintenanceLog(logId: string, input: MaintenanceLogInput): Promise<void> {
    const clean = sanitizeLogPayload(input);
    const { vehicleId: _immutableVehicleId, ...updatableFields } = clean;
    try {
      await updateDoc(doc(this.firestore, 'users', this.userId, 'logs', logId), {
        ...updatableFields,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      throw mapFirestoreError(err, 'update');
    }
  }

  async deleteMaintenanceLog(log: MaintenanceLog): Promise<void> {
    try {
      if (log.receiptPath) {
        await deleteReceiptFile(log.receiptPath);
      }
      await deleteDoc(doc(this.firestore, 'users', this.userId, 'logs', log.id));
    } catch (err) {
      throw mapFirestoreError(err, 'delete');
    }
  }

  async seedSampleData(): Promise<string> {
    const sampleVehicles = createDemoVehicles(this.userId);
    const primary = sampleVehicles[0];
    const { id: _oldId, userId: _oldUid, createdAt: _c, updatedAt: _u, ...vehInput } = primary;
    const newVehicleId = await this.createVehicle(vehInput);

    const sampleLogs = createDemoLogs(this.userId).filter((l) => l.vehicleId === primary.id);
    for (const log of sampleLogs) {
      const {
        id: _lid,
        userId: _luid,
        createdAt: _lc,
        updatedAt: _lu,
        receiptUrl: _inlineSvg,
        ...rest
      } = log;
      await this.createMaintenanceLog({
        ...rest,
        vehicleId: newVehicleId,
        receiptUrl: null,
        receiptPath: null,
        receiptFileName: null,
        receiptMimeType: null,
      });
    }

    return newVehicleId;
  }
}
