import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { isSafeReceiptUrl } from '../domain/formatters';
import { parseMechanicNoteWithAI } from '../services/geminiMechanicParser';
import {
  deleteReceiptFile,
  isUsingInlineReceiptStorage,
  uploadReceiptFile,
  validateReceiptFile,
} from '../services/storageService';
import {
  FIELD_LIMITS,
  MAINTENANCE_CATEGORIES,
  type MaintenanceCategory,
  type MaintenanceLog,
  type MaintenanceLogInput,
  type Vehicle,
} from '../types/vehicle';

interface AddMaintenanceProps {
  activeVehicle: Vehicle | null;
  editingLog: MaintenanceLog | null;
  userId: string;
  isDemoMode: boolean;
  autoFocusReceipt?: boolean;
  onReceiptFocusHandled?: () => void;
  onSaveLog: (input: MaintenanceLogInput, editingLogId?: string) => Promise<void>;
  onCancelEdit: () => void;
}

const SAMPLE_MECHANIC_NOTE =
  "124.500 km'de Liqui Moly Top Tec 5W-30 yağ, Mann yağ/hava/polen filtresi ve arka fren balataları değişti. Bostancı Özel Servis, toplam 7.650 TL tuttu, usta 10 bin km sonra tekrar gel dedi.";

export function AddMaintenance({
  activeVehicle,
  editingLog,
  userId,
  isDemoMode,
  autoFocusReceipt = false,
  onReceiptFocusHandled,
  onSaveLog,
  onCancelEdit,
}: AddMaintenanceProps) {
  const [rawNote, setRawNote] = useState('');
  const [parsing, setParsing] = useState(false);
  const [aiFilledBanner, setAiFilledBanner] = useState(false);

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [odometerKm, setOdometerKm] = useState<string>('');
  const [category, setCategory] = useState<MaintenanceCategory>('Periyodik Bakım');
  const [partsReplaced, setPartsReplaced] = useState<string[]>([]);
  const [newPartInput, setNewPartInput] = useState('');
  const [fluidSpec, setFluidSpec] = useState('');
  const [workshopName, setWorkshopName] = useState('');
  const [totalCostTry, setTotalCostTry] = useState('');
  const [recommendedNextKm, setRecommendedNextKm] = useState('');
  const [notes, setNotes] = useState('');

  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [receiptMimeType, setReceiptMimeType] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [receiptHighlighted, setReceiptHighlighted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const receiptSectionRef = useRef<HTMLDivElement | null>(null);
  const chooseFileBtnRef = useRef<HTMLButtonElement | null>(null);
  const parseAbortRef = useRef<AbortController | null>(null);
  const progressResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      parseAbortRef.current?.abort();
      if (progressResetTimerRef.current !== null) {
        window.clearTimeout(progressResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!autoFocusReceipt || !activeVehicle) return;
    setReceiptHighlighted(true);
    const scrollTimer = window.setTimeout(() => {
      receiptSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      chooseFileBtnRef.current?.focus({ preventScroll: true });
      onReceiptFocusHandled?.();
    }, 80);
    const clearTimer = window.setTimeout(() => setReceiptHighlighted(false), 2200);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [autoFocusReceipt, activeVehicle, onReceiptFocusHandled]);

  useEffect(() => {
    if (editingLog) {
      setDate(editingLog.date);
      setOdometerKm(String(editingLog.odometerKm));
      setCategory(editingLog.category);
      setPartsReplaced(editingLog.partsReplaced);
      setFluidSpec(editingLog.fluidSpec ?? '');
      setWorkshopName(editingLog.workshopName ?? '');
      setTotalCostTry(editingLog.totalCostTry !== null ? String(editingLog.totalCostTry) : '');
      setRecommendedNextKm(
        editingLog.recommendedNextKm !== null ? String(editingLog.recommendedNextKm) : '',
      );
      setNotes(editingLog.notes);
      setReceiptUrl(editingLog.receiptUrl);
      setReceiptPath(editingLog.receiptPath);
      setReceiptFileName(editingLog.receiptFileName);
      setReceiptMimeType(editingLog.receiptMimeType);
      setAiFilledBanner(false);
    } else if (activeVehicle) {
      setOdometerKm(String(activeVehicle.currentOdometerKm));
    }
  }, [editingLog, activeVehicle]);

  if (!activeVehicle) {
    return (
      <div className="cockpit-panel rounded-xl p-8 text-center text-sm text-[#94A3B8]">
        Bakım kaydı eklemek için önce Garaj sekmesinden bir araç oluşturun.
      </div>
    );
  }

  const handleParseWithAI = async () => {
    if (rawNote.trim().length < 4) {
      toast.error('Lütfen ayrıştırmak için bakım notunuzu yazın.');
      return;
    }

    parseAbortRef.current?.abort();
    const controller = new AbortController();
    parseAbortRef.current = controller;

    setParsing(true);
    const toastId = toast.loading('Bakım notu yapay zeka ile ayrıştırılıyor...');
    try {
      const { parsed } = await parseMechanicNoteWithAI(rawNote, {
        currentOdometerKm: activeVehicle.currentOdometerKm,
        signal: controller.signal,
      });

      if (parsed.odometerKm !== null) setOdometerKm(String(parsed.odometerKm));
      if (parsed.date) setDate(parsed.date);
      setCategory(parsed.category);
      if (parsed.partsReplaced.length > 0) setPartsReplaced(parsed.partsReplaced);
      setFluidSpec(parsed.fluidSpec ?? '');
      setWorkshopName(parsed.workshopName ?? '');
      if (parsed.totalCostTry !== null) setTotalCostTry(String(parsed.totalCostTry));
      if (parsed.recommendedNextKm !== null) {
        setRecommendedNextKm(String(parsed.recommendedNextKm));
      }
      setNotes(parsed.notes);
      setAiFilledBanner(true);

      toast.success('Not başarıyla ayrıştırıldı. Lütfen bilgileri kontrol edip kaydedin.', {
        id: toastId,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.dismiss(toastId);
        return;
      }
      toast.error(
        err instanceof Error
          ? err.message
          : 'Ayrıştırma başarısız oldu. Aşağıdaki formu manuel doldurabilirsiniz.',
        { id: toastId },
      );
    } finally {
      if (parseAbortRef.current === controller) {
        setParsing(false);
      }
    }
  };

  const handleAddPart = () => {
    const val = newPartInput.trim();
    if (!val) return;
    if (partsReplaced.length >= FIELD_LIMITS.PARTS_MAX_COUNT) {
      toast.error(`En fazla ${FIELD_LIMITS.PARTS_MAX_COUNT} parça ekleyebilirsiniz.`);
      return;
    }
    if (!partsReplaced.includes(val)) {
      setPartsReplaced([...partsReplaced, val.slice(0, FIELD_LIMITS.PART_ITEM_MAX)]);
    }
    setNewPartInput('');
  };

  const handleRemovePart = (part: string) => {
    setPartsReplaced(partsReplaced.filter((p) => p !== part));
  };

  const inlineReceiptMode = isUsingInlineReceiptStorage(isDemoMode);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    const err = validateReceiptFile(file, { inlineMode: inlineReceiptMode });
    if (err) {
      toast.error(err);
      return;
    }

    setUploadProgress(5);
    const uploadPromise = uploadReceiptFile({
      file,
      userId,
      isDemoMode,
      onProgress: (pct) => setUploadProgress(pct),
    });

    toast.promise(uploadPromise, {
      loading: inlineReceiptMode
        ? 'Fatura sıkıştırılıp dijital arşive hazırlanıyor...'
        : 'Fatura bulut depolamaya yükleniyor...',
      success: 'Servis fişi başarıyla eklendi.',
      error: (e) => (e instanceof Error ? e.message : 'Fatura yüklenemedi.'),
    });

    try {
      const uploaded = await uploadPromise;
      setReceiptUrl(uploaded.url);
      setReceiptPath(uploaded.path);
      setReceiptFileName(uploaded.fileName);
      setReceiptMimeType(uploaded.mimeType);
    } finally {
      if (progressResetTimerRef.current !== null) {
        window.clearTimeout(progressResetTimerRef.current);
      }
      progressResetTimerRef.current = window.setTimeout(() => setUploadProgress(null), 400);
    }
  };

  const handleRemoveReceipt = async () => {
    const pathToDelete = receiptPath;
    setReceiptUrl(null);
    setReceiptPath(null);
    setReceiptFileName(null);
    setReceiptMimeType(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (pathToDelete) {
      try {
        await deleteReceiptFile(pathToDelete);
        toast.success('Ekli fiş bulut depolamadan kaldırıldı.');
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Fiş silinemedi.');
      }
    } else {
      toast.info('Fiş eki kaldırıldı.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsedKm = Number(odometerKm.replace(/[^0-9]/g, ''));
    if (
      !odometerKm.trim() ||
      !Number.isFinite(parsedKm) ||
      parsedKm < 0 ||
      parsedKm > FIELD_LIMITS.ODOMETER_MAX
    ) {
      toast.error('Lütfen geçerli bir kilometre değeri girin.');
      return;
    }
    if (!FIELD_LIMITS.DATE_PATTERN.test(date)) {
      toast.error('Lütfen geçerli bir işlem tarihi seçin.');
      return;
    }

    const parsedCost = totalCostTry.trim() ? Number(totalCostTry) : null;
    if (parsedCost !== null && (!Number.isFinite(parsedCost) || parsedCost < 0)) {
      toast.error('Toplam tutar geçerli bir pozitif sayı olmalıdır.');
      return;
    }

    const parsedNextKm = recommendedNextKm.trim() ? Number(recommendedNextKm) : null;
    if (parsedNextKm !== null && (!Number.isFinite(parsedNextKm) || parsedNextKm < 0)) {
      toast.error('Sonraki bakım kilometresi geçerli bir sayı olmalıdır.');
      return;
    }

    setSaving(true);
    try {
      await onSaveLog(
        {
          vehicleId: activeVehicle.id,
          date,
          odometerKm: Math.round(parsedKm),
          category,
          partsReplaced,
          fluidSpec: fluidSpec.trim() || null,
          workshopName: workshopName.trim() || null,
          totalCostTry: parsedCost !== null ? Math.round(parsedCost) : null,
          recommendedNextKm: parsedNextKm !== null ? Math.round(parsedNextKm) : null,
          notes: notes.trim(),
          receiptUrl,
          receiptPath,
          receiptFileName,
          receiptMimeType,
        },
        editingLog?.id,
      );

      if (!editingLog) {
        setRawNote('');
        setPartsReplaced([]);
        setFluidSpec('');
        setWorkshopName('');
        setTotalCostTry('');
        setRecommendedNextKm('');
        setNotes('');
        setReceiptUrl(null);
        setReceiptPath(null);
        setReceiptFileName(null);
        setReceiptMimeType(null);
        setAiFilledBanner(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bakım kaydı kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const safeReceiptPreviewUrl = isSafeReceiptUrl(receiptUrl) ? receiptUrl : null;

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] tracking-tight">
            {editingLog ? 'Bakım Kaydını Düzenle' : 'AI Hızlı Bakım Kaydı & Fiş Yükleme'}
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Aktif Araç: {activeVehicle.year} {activeVehicle.brand} {activeVehicle.model}
          </p>
        </div>
        {editingLog && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="cockpit-btn-secondary px-3.5 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
          >
            Düzenlemeyi İptal Et
          </button>
        )}
      </div>

      {/* Step 1: Natural Language AI Mechanic Parser */}
      {!editingLog && (
        <section className="cockpit-panel-amber rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FBBF24]" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                1. Serbest Usta Notunu Yapay Zeka ile Ayrıştır
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setRawNote(SAMPLE_MECHANIC_NOTE)}
              className="text-xs font-medium text-[#FBBF24] hover:text-[#FDE68A] transition-colors cursor-pointer"
            >
              Örnek Usta Notu Doldur
            </button>
          </div>

          <div>
            <label htmlFor="ai-mechanic-note" className="sr-only">
              Servis veya usta bakım notu
            </label>
            <textarea
              id="ai-mechanic-note"
              rows={3}
              maxLength={1500}
              value={rawNote}
              onChange={(e) => setRawNote(e.target.value)}
              placeholder="Örn: 124.500 km'de Liqui Moly 5W-30 yağ, yağ/hava/polen filtresi değişti. Toplam 5.400 TL."
              className="cockpit-input w-full px-3.5 py-3 rounded-lg text-sm text-[#F8FAFC] placeholder-[#475569]"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#94A3B8]">
              Bakım notunuz otomatik olarak düzenli form alanlarına ayrılır; kaydetmeden önce her
              bilgiyi dilediğiniz gibi kontrol edip düzenleyebilirsiniz.
            </p>
            <button
              type="button"
              disabled={parsing}
              onClick={() => void handleParseWithAI()}
              className="cockpit-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {parsing ? 'Ayrıştırılıyor...' : 'AI ile Ayrıştır'}
            </button>
          </div>
        </section>
      )}

      {/* Step 2: Structured Review & Manual Form */}
      <form onSubmit={handleSubmit} className="cockpit-panel rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
          <h3 className="text-sm font-semibold text-[#F8FAFC]">
            {editingLog ? 'Kayıt Detayları' : '2. Kayıt Kontrolü ve Manuel Düzenleme'}
          </h3>
          {aiFilledBanner && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              AI tarafından dolduruldu — kaydetmeden önce doğrulayın
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="log-odo" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              İşlem Kilometresi (km) *
            </label>
            <input
              id="log-odo"
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={FIELD_LIMITS.ODOMETER_MAX}
              value={odometerKm}
              onChange={(e) => setOdometerKm(e.target.value)}
              placeholder="118400"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono tabular-nums text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="log-date" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              İşlem Tarihi *
            </label>
            <input
              id="log-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="log-category" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Kategori *
            </label>
            <select
              id="log-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as MaintenanceCategory)}
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            >
              {MAINTENANCE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[#0E131E] text-[#F8FAFC]">
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="log-part-input" className="block text-xs font-medium text-[#94A3B8]">
            Değişen Parçalar &amp; İşlemler
          </label>
          <div className="flex gap-2">
            <input
              id="log-part-input"
              type="text"
              maxLength={FIELD_LIMITS.PART_ITEM_MAX}
              value={newPartInput}
              onChange={(e) => setNewPartInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPart();
                }
              }}
              placeholder="Örn: Mann Yağ Filtresi (Enter ile ekle)"
              className="cockpit-input flex-1 px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            />
            <button
              type="button"
              onClick={handleAddPart}
              className="cockpit-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#F8FAFC] cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Ekle
            </button>
          </div>

          {partsReplaced.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {partsReplaced.map((part) => (
                <span
                  key={part}
                  className="cockpit-well inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-[#E2E8F0]"
                >
                  <span>{part}</span>
                  <button
                    type="button"
                    onClick={() => handleRemovePart(part)}
                    aria-label={`Parçayı kaldır: ${part}`}
                    className="text-[#64748B] hover:text-[#EF4444] transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="log-fluid" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Yağ / Sıvı Spesifikasyonu
            </label>
            <input
              id="log-fluid"
              type="text"
              maxLength={FIELD_LIMITS.FLUID_SPEC_MAX}
              value={fluidSpec}
              onChange={(e) => setFluidSpec(e.target.value)}
              placeholder="Castrol Edge 5W-30"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="log-cost" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Toplam Tutar (TL)
            </label>
            <input
              id="log-cost"
              type="number"
              inputMode="numeric"
              min={0}
              max={FIELD_LIMITS.COST_MAX}
              value={totalCostTry}
              onChange={(e) => setTotalCostTry(e.target.value)}
              placeholder="6800"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono tabular-nums text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="log-next-km" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Önerilen Sonraki Km
            </label>
            <input
              id="log-next-km"
              type="number"
              inputMode="numeric"
              min={0}
              max={2_500_000}
              value={recommendedNextKm}
              onChange={(e) => setRecommendedNextKm(e.target.value)}
              placeholder="128400"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm font-mono tabular-nums text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="log-workshop" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Servis / Usta Adı
            </label>
            <input
              id="log-workshop"
              type="text"
              maxLength={FIELD_LIMITS.WORKSHOP_MAX}
              value={workshopName}
              onChange={(e) => setWorkshopName(e.target.value)}
              placeholder="Bostancı Bosch Servis"
              className="cockpit-input w-full px-3 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="log-notes" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            Ek Notlar
          </label>
          <textarea
            id="log-notes"
            rows={2}
            maxLength={FIELD_LIMITS.NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Servis kontrol notları, işçilik garantisi veya bir sonraki bakımda kontrol edilecekler..."
            className="cockpit-input w-full px-3 py-2 rounded-lg text-sm text-[#F8FAFC]"
          />
        </div>

        {/* Step 3: Receipt Uploader */}
        <div
          ref={receiptSectionRef}
          id="add-maintenance-receipt-section"
          data-testid="receipt-upload-section"
          className="space-y-2.5 pt-3 border-t border-white/[0.08] scroll-mt-24"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#94A3B8]">
              Servis Faturası / Fiş veya Kilometre Fotoğrafı
            </span>
            <span className="text-[11px] font-mono text-[#64748B]">
              {inlineReceiptMode
                ? 'JPG, PNG, WEBP (oto. sıkıştırma) · PDF ≤ 250 KB'
                : 'JPG, PNG, WEBP, PDF · Maks. 5 MB'}
            </span>
          </div>

          {!safeReceiptPreviewUrl ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileSelected(e.dataTransfer.files?.[0] ?? null);
              }}
              className={`cockpit-well border-dashed transition-all rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 ${
                receiptHighlighted
                  ? 'border-[#F5B038]/75 ring-1 ring-[#F5B038]/35'
                  : 'border-slate-500/35 hover:border-[#F59E0B]/50'
              }`}
            >
              <div className="flex items-center gap-3">
                <UploadCloud className="w-6 h-6 text-[#F59E0B] shrink-0" />
                <div>
                  <div className="text-sm font-medium text-[#F8FAFC]">
                    Dosyayı buraya sürükleyin veya seçin
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {isDemoMode
                      ? 'Demo Modunda yerel önizleme olarak saklanır.'
                      : 'Fatura ve fişleriniz dijital arşivinizde güvenle saklanır.'}
                  </div>
                </div>
              </div>

              <input
                ref={fileInputRef}
                id="receipt-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
              <button
                ref={chooseFileBtnRef}
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cockpit-btn-secondary w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dosya Seç
              </button>
            </div>
          ) : (
            <div className="cockpit-well rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {receiptMimeType === 'application/pdf' ? (
                  <div className="w-12 h-12 rounded-lg bg-[#141B29] border border-white/[0.1] flex items-center justify-center text-[#F59E0B] shrink-0">
                    <FileText className="w-6 h-6" />
                  </div>
                ) : (
                  <img
                    src={safeReceiptPreviewUrl}
                    alt={receiptFileName || 'Yüklenen servis fişi önizlemesi'}
                    className="w-12 h-12 rounded-lg object-cover border border-white/[0.1] shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F8FAFC] truncate">
                    {receiptFileName || 'Servis Fişi'}
                  </div>
                  <div className="text-xs text-[#10B981]">Yüklendi · Fiş Mevcut ✓</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleRemoveReceipt()}
                aria-label="Yüklenen fişi kaldır"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/[0.1] text-xs font-medium text-[#FCA5A5] hover:bg-[#EF4444]/10 hover:border-[#EF4444]/40 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Kaldır
              </button>
            </div>
          )}

          {uploadProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-mono text-[#94A3B8]">
                <span>Yükleniyor...</span>
                <span>%{uploadProgress}</span>
              </div>
              <div className="cockpit-track h-1.5 w-full rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FCD34D] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-white/[0.08]">
          {editingLog && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="cockpit-btn-secondary px-4 py-2.5 rounded-lg text-sm font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
            >
              İptal
            </button>
          )}
          <button
            type="submit"
            disabled={saving || uploadProgress !== null}
            className="cockpit-btn-primary px-6 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? 'Kaydediliyor...'
              : editingLog
                ? 'Bakım Kaydını Güncelle'
                : 'Bakım Kaydını Kaydet'}
          </button>
        </div>
      </form>
    </div>
  );
}
