import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { formatKm } from '../domain/formatters';
import {
  extractGarageCriticalSummary,
  type GarageCriticalSummary,
} from '../engine/maintenanceEngine';
import { createGarageRepository } from '../infrastructure/repositories/garageRepositoryFactory';
import { db } from '../services/firebase';
import type {
  MaintenanceLog,
  MaintenanceLogInput,
  Vehicle,
  VehicleInput,
} from '../types/vehicle';

const UNVERIFIED_WRITE_ERROR =
  'Buluta kayıt eklemek, düzenlemek veya silmek için önce e-posta adresinizi doğrulayın.';

export interface UseGarageDataParams {
  firebaseUserId: string | null;
  isDemoMode: boolean;
  isEmailVerified?: boolean;
}

export interface GarageDataController {
  vehicles: Vehicle[];
  logs: MaintenanceLog[];
  activeVehicleId: string;
  activeVehicle: Vehicle | null;
  dataLoading: boolean;
  garageCritical: GarageCriticalSummary;
  setActiveVehicleId: (id: string) => void;
  saveVehicle: (input: VehicleInput, editingId?: string) => Promise<void>;
  deleteVehicle: (vehicle: Vehicle) => Promise<void>;
  updateOdometer: (vehicleId: string, newKm: number) => Promise<void>;
  saveLog: (input: MaintenanceLogInput, editingLogId?: string) => Promise<void>;
  deleteLog: (log: MaintenanceLog) => Promise<void>;
  loadSampleData: () => Promise<void>;
}

/**
 * Application-layer use-case hook backed by IGarageRepository.
 * Completely decoupled from whether storage is Firestore or Local Demo Storage (DIP).
 */
export function useGarageData({
  firebaseUserId,
  isDemoMode,
  isEmailVerified = true,
}: UseGarageDataParams): GarageDataController {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [logs, setLogs] = useState<MaintenanceLog[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string>('');
  const [dataLoading, setDataLoading] = useState(false);

  const repository = useMemo(
    () =>
      createGarageRepository({
        userId: firebaseUserId,
        isDemoMode,
        firestore: db,
      }),
    [firebaseUserId, isDemoMode],
  );

  useEffect(() => {
    if (!repository) {
      setVehicles([]);
      setLogs([]);
      setActiveVehicleId('');
      setDataLoading(false);
      return;
    }

    setDataLoading(repository.mode === 'cloud');
    let vehiclesReady = false;
    let logsReady = false;

    const markReady = () => {
      if (vehiclesReady && logsReady) {
        setDataLoading(false);
      }
    };

    const unsubscribe = repository.subscribe({
      onVehicles: (nextVehicles) => {
        setVehicles(nextVehicles);
        vehiclesReady = true;
        markReady();
      },
      onLogs: (nextLogs) => {
        setLogs(nextLogs);
        logsReady = true;
        markReady();
      },
      onError: (message) => {
        setDataLoading(false);
        toast.error(message);
      },
    });

    return () => unsubscribe();
  }, [repository]);

  // Keep activeVehicleId pointing at an existing vehicle
  useEffect(() => {
    if (vehicles.length === 0) {
      setActiveVehicleId('');
      return;
    }
    if (!vehicles.some((v) => v.id === activeVehicleId)) {
      setActiveVehicleId(vehicles[0].id);
    }
  }, [vehicles, activeVehicleId]);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0] ?? null,
    [vehicles, activeVehicleId],
  );

  const garageCritical = useMemo(
    () => extractGarageCriticalSummary(vehicles, logs),
    [vehicles, logs],
  );

  const assertWritableRepository = useCallback(() => {
    if (!repository) {
      throw new Error('Aktif bir oturum bulunamadı.');
    }
    if (repository.mode === 'cloud' && !isEmailVerified) {
      throw new Error(UNVERIFIED_WRITE_ERROR);
    }
    return repository;
  }, [repository, isEmailVerified]);

  const saveVehicle = useCallback(
    async (input: VehicleInput, editingId?: string) => {
      const repo = assertWritableRepository();
      if (editingId) {
        await repo.updateVehicleProfile(editingId, input);
        toast.success(
          repo.mode === 'cloud'
            ? 'Araç bilgileri bulutta güncellendi.'
            : 'Araç bilgileri güncellendi.',
        );
      } else {
        const newId = await repo.createVehicle(input);
        setActiveVehicleId(newId);
        toast.success(`${input.year} ${input.brand} ${input.model} garajınıza eklendi.`);
      }
    },
    [assertWritableRepository],
  );

  const deleteVehicle = useCallback(
    async (vehicle: Vehicle) => {
      const repo = assertWritableRepository();
      await repo.deleteVehicle(vehicle.id);
      toast.success(
        repo.mode === 'cloud'
          ? `${vehicle.year} ${vehicle.brand} ${vehicle.model}, bakım kayıtları ve fişleri kalıcı olarak silindi.`
          : `${vehicle.year} ${vehicle.brand} ${vehicle.model} ve bakım kayıtları silindi.`,
      );
    },
    [assertWritableRepository],
  );

  const updateOdometer = useCallback(
    async (vehicleId: string, newKm: number) => {
      const repo = assertWritableRepository();
      await repo.updateVehicleOdometer(vehicleId, newKm);
      toast.success(`Kilometre ${formatKm(newKm)} olarak güncellendi.`);
    },
    [assertWritableRepository],
  );

  const saveLog = useCallback(
    async (input: MaintenanceLogInput, editingLogId?: string) => {
      const repo = assertWritableRepository();
      const targetVehicle = vehicles.find((v) => v.id === input.vehicleId);
      const shouldBumpOdometer =
        targetVehicle && input.odometerKm > targetVehicle.currentOdometerKm;

      if (editingLogId) {
        await repo.updateMaintenanceLog(editingLogId, input);
        toast.success('Bakım kaydı güncellendi.');
      } else {
        await repo.createMaintenanceLog(input);
        toast.success('Yeni bakım kaydı kaydedildi ve sayaçlar yenilendi.');
      }

      if (shouldBumpOdometer) {
        await repo.updateVehicleOdometer(input.vehicleId, input.odometerKm);
        toast.info(`Araç kilometresi otomatik olarak ${formatKm(input.odometerKm)} yapıldı.`);
      }
    },
    [assertWritableRepository, vehicles],
  );

  const deleteLog = useCallback(
    async (log: MaintenanceLog) => {
      const repo = assertWritableRepository();
      await repo.deleteMaintenanceLog(log);
      toast.success(
        repo.mode === 'cloud'
          ? 'Bakım kaydı ve ekli fiş kalıcı olarak silindi.'
          : 'Bakım kaydı silindi.',
      );
    },
    [assertWritableRepository],
  );

  const loadSampleData = useCallback(async () => {
    const repo = assertWritableRepository();
    const newId = await repo.seedSampleData();
    if (newId) setActiveVehicleId(newId);
    toast.success(
      repo.mode === 'cloud'
        ? 'Örnek araç ve bakım kayıtları hesabınıza eklendi.'
        : 'Örnek araç ve bakım veri seti yeniden yüklendi.',
    );
  }, [assertWritableRepository]);

  return {
    vehicles,
    logs,
    activeVehicleId,
    activeVehicle,
    dataLoading,
    garageCritical,
    setActiveVehicleId,
    saveVehicle,
    deleteVehicle,
    updateOdometer,
    saveLog,
    deleteLog,
    loadSampleData,
  };
}
