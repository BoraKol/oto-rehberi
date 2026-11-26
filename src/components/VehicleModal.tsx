import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  FIELD_LIMITS,
  FUEL_TYPES,
  TIRE_TYPES,
  TRANSMISSION_TYPES,
  type FuelType,
  type TireType,
  type TransmissionType,
  type Vehicle,
  type VehicleInput,
} from '../types/vehicle';
import { ModalShell } from './ui/ModalShell';

interface VehicleModalProps {
  isOpen: boolean;
  editingVehicle: Vehicle | null;
  onClose: () => void;
  onSave: (input: VehicleInput, editingId?: string) => Promise<void>;
}

const DEFAULT_FORM: VehicleInput = {
  brand: '',
  model: '',
  year: 2022,
  fuelType: 'Benzin',
  transmission: 'Otomatik',
  nickname: '',
  currentOdometerKm: 45_000,
  oilIntervalKm: 10_000,
  oilIntervalDays: 365,
  tuvturkDueDate: '',
  trafficInsuranceDueDate: '',
  kaskoDueDate: '',
  tireType: 'Yaz',
};

function parseSafeNumberInput(raw: string, fallback: number): number {
  if (raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function VehicleModal({
  isOpen,
  editingVehicle,
  onClose,
  onSave,
}: VehicleModalProps) {
  const [form, setForm] = useState<VehicleInput>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingVehicle) {
      setForm({
        brand: editingVehicle.brand,
        model: editingVehicle.model,
        year: editingVehicle.year,
        fuelType: editingVehicle.fuelType,
        transmission: editingVehicle.transmission,
        nickname: editingVehicle.nickname,
        currentOdometerKm: editingVehicle.currentOdometerKm,
        oilIntervalKm: editingVehicle.oilIntervalKm,
        oilIntervalDays: editingVehicle.oilIntervalDays,
        tuvturkDueDate: editingVehicle.tuvturkDueDate,
        trafficInsuranceDueDate: editingVehicle.trafficInsuranceDueDate,
        kaskoDueDate: editingVehicle.kaskoDueDate,
        tireType: editingVehicle.tireType,
      });
    } else {
      setForm(DEFAULT_FORM);
    }
  }, [editingVehicle, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim() || !form.model.trim()) {
      toast.error('Lütfen araç markası ve modelini girin.');
      return;
    }
    if (form.year < FIELD_LIMITS.YEAR_MIN || form.year > FIELD_LIMITS.YEAR_MAX) {
      toast.error(
        `Model yılı ${FIELD_LIMITS.YEAR_MIN} ile ${FIELD_LIMITS.YEAR_MAX} arasında olmalıdır.`,
      );
      return;
    }
    if (form.currentOdometerKm < 0 || form.currentOdometerKm > FIELD_LIMITS.ODOMETER_MAX) {
      toast.error('Geçerli bir kilometre değeri girin.');
      return;
    }

    setSaving(true);
    try {
      await onSave(form, editingVehicle?.id);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Araç kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="vehicle-modal-title"
      maxWidthClass="max-w-2xl"
    >
      {/* Sticky Header */}
      <div className="px-5 sm:px-6 py-4 border-b border-white/[0.08] flex items-start justify-between gap-4 shrink-0">
        <div>
          <h2 id="vehicle-modal-title" className="text-base sm:text-lg font-bold text-[#F8FAFC]">
            {editingVehicle ? 'Araç Bilgilerini Düzenle' : 'Yeni Araç Ekle'}
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            Araç bilgilerinizi ve muayene tarihlerini ekleyerek akıllı takibi hemen başlatın.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Araç penceresini kapat"
          className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Form Body */}
      <form id="vehicle-profile-form" onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-brand" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Marka *
            </label>
            <input
              id="veh-brand"
              type="text"
              required
              maxLength={FIELD_LIMITS.BRAND_MAX}
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
              placeholder="Örn: Volkswagen"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="veh-model" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Model *
            </label>
            <input
              id="veh-model"
              type="text"
              required
              maxLength={FIELD_LIMITS.MODEL_MAX}
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              placeholder="Örn: Golf 1.5 TSI"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="veh-year" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Model Yılı *
            </label>
            <input
              id="veh-year"
              type="number"
              inputMode="numeric"
              required
              min={FIELD_LIMITS.YEAR_MIN}
              max={FIELD_LIMITS.YEAR_MAX}
              value={form.year}
              onChange={(e) =>
                setForm({ ...form, year: parseSafeNumberInput(e.target.value, form.year) })
              }
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono tabular-nums text-[#F8FAFC]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-fuel" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Yakıt Tipi
            </label>
            <select
              id="veh-fuel"
              value={form.fuelType}
              onChange={(e) => setForm({ ...form, fuelType: e.target.value as FuelType })}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            >
              {FUEL_TYPES.map((ft) => (
                <option key={ft} value={ft} className="bg-[#0E131E] text-[#F8FAFC]">
                  {ft}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="veh-trans" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Şanzıman
            </label>
            <select
              id="veh-trans"
              value={form.transmission}
              onChange={(e) =>
                setForm({ ...form, transmission: e.target.value as TransmissionType })
              }
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            >
              {TRANSMISSION_TYPES.map((tr) => (
                <option key={tr} value={tr} className="bg-[#0E131E] text-[#F8FAFC]">
                  {tr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="veh-tire" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Takılı Lastik
            </label>
            <select
              id="veh-tire"
              value={form.tireType}
              onChange={(e) => setForm({ ...form, tireType: e.target.value as TireType })}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            >
              {TIRE_TYPES.map((t) => (
                <option key={t} value={t} className="bg-[#0E131E] text-[#F8FAFC]">
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-nick" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Takma Ad (Opsiyonel)
            </label>
            <input
              id="veh-nick"
              type="text"
              maxLength={FIELD_LIMITS.NICKNAME_MAX}
              value={form.nickname}
              onChange={(e) => setForm({ ...form, nickname: e.target.value })}
              placeholder="Örn: Günlük Hatchback"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="veh-km" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Güncel Kilometre (km) *
            </label>
            <input
              id="veh-km"
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={FIELD_LIMITS.ODOMETER_MAX}
              value={form.currentOdometerKm}
              onChange={(e) =>
                setForm({
                  ...form,
                  currentOdometerKm: parseSafeNumberInput(e.target.value, 0),
                })
              }
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono tabular-nums text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="veh-oil-km" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Yağ Bakım Periyodu (km)
            </label>
            <input
              id="veh-oil-km"
              type="number"
              inputMode="numeric"
              min={FIELD_LIMITS.OIL_INTERVAL_KM_MIN}
              max={FIELD_LIMITS.OIL_INTERVAL_KM_MAX}
              step={1000}
              value={form.oilIntervalKm}
              onChange={(e) =>
                setForm({
                  ...form,
                  oilIntervalKm: parseSafeNumberInput(e.target.value, 10_000),
                })
              }
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono tabular-nums text-[#F8FAFC]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-tuv" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              TÜVTÜRK Muayene Bitiş
            </label>
            <input
              id="veh-tuv"
              type="date"
              value={form.tuvturkDueDate}
              onChange={(e) => setForm({ ...form, tuvturkDueDate: e.target.value })}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="veh-trafik" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Trafik Sigortası Bitiş
            </label>
            <input
              id="veh-trafik"
              type="date"
              value={form.trafficInsuranceDueDate}
              onChange={(e) => setForm({ ...form, trafficInsuranceDueDate: e.target.value })}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="veh-kasko" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Kasko Bitiş (Opsiyonel)
            </label>
            <input
              id="veh-kasko"
              type="date"
              value={form.kaskoDueDate}
              onChange={(e) => setForm({ ...form, kaskoDueDate: e.target.value })}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono text-[#F8FAFC]"
            />
          </div>
        </div>
      </form>

      {/* Sticky Footer */}
      <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.08] bg-[#0A0E17]/75 flex items-center justify-end gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="cockpit-btn-secondary px-4 py-2.5 rounded-lg text-sm font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
        >
          İptal
        </button>
        <button
          type="submit"
          form="vehicle-profile-form"
          disabled={saving}
          className="cockpit-btn-primary px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Kaydediliyor...' : editingVehicle ? 'Değişiklikleri Kaydet' : 'Aracı Ekle'}
        </button>
      </div>
    </ModalShell>
  );
}
