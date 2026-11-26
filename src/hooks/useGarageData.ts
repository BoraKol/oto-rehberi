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

export interface UseGarageDataParams {
  firebaseUserId: string | null;
  isDemoMode: boolean;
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

  const saveVehicle = useCallback(
    async (input: VehicleInput, editingId?: string) => {
      if (!repository) return;
      if (editingId) {
        await repository.updateVehicleProfile(editingId, input);
        toast.success(
          repository.mode === 'cloud'
            ? 'Araç bilgileri bulutta güncellendi.'
            : 'Araç bilgileri güncellendi.',
        );
      } else {
        const newId = await repository.createVehicle(input);
        setActiveVehicleId(newId);
        toast.success(`${input.year} ${input.brand} ${input.model} garajınıza eklendi.`);
      }
    },
    [repository],
  );

  const updateOdometer = useCallback(
    async (vehicleId: string, newKm: number) => {
      if (!repository) return;
      await repository.updateVehicleOdometer(vehicleId, newKm);
      toast.success(`Kilometre ${formatKm(newKm)} olarak güncellendi.`);
    },
    [repository],
  );

  const saveLog = useCallback(
    async (input: MaintenanceLogInput, editingLogId?: string) => {
      if (!repository) return;
      const targetVehicle = vehicles.find((v) => v.id === input.vehicleId);
      const shouldBumpOdometer =
        targetVehicle && input.odometerKm > targetVehicle.currentOdometerKm;

      if (editingLogId) {
        await repository.updateMaintenanceLog(editingLogId, input);
        toast.success('Bakım kaydı güncellendi.');
      } else {
        await repository.createMaintenanceLog(input);
        toast.success('Yeni bakım kaydı kaydedildi ve sayaçlar yenilendi.');
      }

      if (shouldBumpOdometer) {
        await repository.updateVehicleOdometer(input.vehicleId, input.odometerKm);
        toast.info(`Araç kilometresi otomatik olarak ${formatKm(input.odometerKm)} yapıldı.`);
      }
    },
    [repository, vehicles],
  );

  const deleteLog = useCallback(
    async (log: MaintenanceLog) => {
      if (!repository) return;
      await repository.deleteMaintenanceLog(log);
      toast.success(
        repository.mode === 'cloud'
          ? 'Bakım kaydı ve ekli fiş kalıcı olarak silindi.'
          : 'Bakım kaydı silindi.',
      );
    },
    [repository],
  );

  const loadSampleData = useCallback(async () => {
    if (!repository) return;
    const newId = await repository.seedSampleData();
    if (newId) setActiveVehicleId(newId);
    toast.success(
      repository.mode === 'cloud'
        ? 'Örnek araç ve bakım kayıtları hesabınıza eklendi.'
        : 'Örnek araç ve bakım veri seti yeniden yüklendi.',
    );
  }, [repository]);

  return {
    vehicles,
    logs,
    activeVehicleId,
    activeVehicle,
    dataLoading,
    garageCritical,
    setActiveVehicleId,
    saveVehicle,
    updateOdometer,
    saveLog,
    deleteLog,
    loadSampleData,
  };
}
