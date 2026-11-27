import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  Copy,
  Download,
  Edit3,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTr } from '../domain/formatters';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import {
  buildIcsFilename,
  buildVehicleCalendarEvents,
  downloadIcsFile,
  generateIcsContent,
  getVehicleDisplayLabel,
  type CalendarEventCategory,
  type VehicleCalendarEvent,
} from '../utils/icalExport';
import { ModalShell } from './ui/ModalShell';
import { getStatusVisual } from './ui/statusVisuals';

interface CalendarExportModalProps {
  isOpen: boolean;
  vehicle: Vehicle;
  logs: MaintenanceLog[];
  onClose: () => void;
  onEditVehicle?: (vehicle: Vehicle) => void;
}

const REMINDER_OPTIONS = [
  { days: 30, label: '30 gün önce' },
  { days: 7, label: '7 gün önce' },
  { days: 1, label: '1 gün önce' },
] as const;

function formatRemainingText(remainingDays: number | null): string {
  if (remainingDays === null) return '';
  if (remainingDays < 0) return `${Math.abs(remainingDays)} gün gecikti`;
  if (remainingDays === 0) return 'Bugün son gün';
  return `${remainingDays} gün kaldı`;
}

export function CalendarExportModal({
  isOpen,
  vehicle,
  logs,
  onClose,
  onEditVehicle,
}: CalendarExportModalProps) {
  const events = useMemo(() => buildVehicleCalendarEvents(vehicle, logs), [vehicle, logs]);

  const [selectedIds, setSelectedIds] = useState<CalendarEventCategory[]>([]);
  const [reminderDays, setReminderDays] = useState<number[]>([30, 7]);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaults = events.filter((e) => e.defaultSelected).map((e) => e.id);
    setSelectedIds(defaults.length > 0 ? defaults : events.map((e) => e.id));
    setCopied(false);
  }, [isOpen, vehicle.id, events]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const statutoryEvents = events.filter((e) => e.group === 'statutory');
  const maintenanceEvents = events.filter((e) => e.group === 'maintenance');
  const selectedEvents = events.filter((e) => selectedIds.includes(e.id));

  const toggleEvent = (id: CalendarEventCategory) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleReminder = (days: number) => {
    setReminderDays((prev) =>
      prev.includes(days) ? prev.filter((d) => d !== days) : [...prev, days].sort((a, b) => b - a),
    );
  };

  const handleDownloadSelected = () => {
    if (selectedEvents.length === 0) {
      toast.error('Takvime aktarmak için en az bir tarih seçin.');
      return;
    }
    const content = generateIcsContent(vehicle, selectedEvents, {
      reminderDaysBefore: reminderDays,
    });
    downloadIcsFile(content, buildIcsFilename(vehicle));
    toast.success(
      `${selectedEvents.length} etkinlik iCal (.ics) olarak indirildi. Apple, Google veya Outlook takviminize aktarabilirsiniz.`,
    );
    onClose();
  };

  const handleDownloadSingle = (evt: VehicleCalendarEvent) => {
    const content = generateIcsContent(vehicle, [evt], {
      reminderDaysBefore: reminderDays,
    });
    downloadIcsFile(content, buildIcsFilename(vehicle, evt.id));
    toast.success(`${evt.title} (.ics) indirildi.`);
  };

  const handleCopyIcs = async () => {
    if (selectedEvents.length === 0) return;
    const content = generateIcsContent(vehicle, selectedEvents, {
      reminderDaysBefore: reminderDays,
    });
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      toast.success('iCal (.ics) içeriği panoya kopyalandı.');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Panoya kopyalanamadı. Lütfen .ics dosyasını doğrudan indirin.');
    }
  };

  const renderEventRow = (evt: VehicleCalendarEvent) => {
    const checked = selectedIds.includes(evt.id);
    const vis = getStatusVisual(evt.status);
    return (
      <div
        key={evt.id}
        className={`cockpit-well flex items-center justify-between gap-3 p-3 rounded-lg transition-all ${
          checked ? 'border-[#F59E0B]/50' : 'opacity-80'
        }`}
      >
        <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
          <input
            type="checkbox"
            checked={checked}
            onChange={() => toggleEvent(evt.id)}
            className="mt-0.5 h-4 w-4 rounded border-[#334155] bg-[#141B29] accent-[#F59E0B] cursor-pointer shrink-0"
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#F8FAFC]">{evt.title}</span>
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border ${vis.badgeClass}`}
              >
                {formatRemainingText(evt.remainingDays)}
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              Tarih: <span className="text-[#CBD5E1]">{formatDateTr(evt.dueDate)}</span>
            </div>
          </div>
        </label>

        <button
          type="button"
          onClick={() => handleDownloadSingle(evt)}
          aria-label={`${evt.title} etkinliğini tekli .ics olarak indir`}
          title="Sadece bu tarihi indir"
          className="cockpit-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-[#CBD5E1] hover:text-[#FBBF24] hover:border-[#F59E0B]/50 shrink-0 cursor-pointer"
        >
          <Download className="w-3 h-3" />
          .ics
        </button>
      </div>
    );
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="ical-export-title"
      maxWidthClass="max-w-lg"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-white/[0.08] flex items-start justify-between gap-4 shrink-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-[#FBBF24] shrink-0">
            <CalendarPlus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 id="ical-export-title" className="text-base font-bold text-[#F8FAFC] tracking-tight">
              Takvime Aktar (iCal / .ics)
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
              {getVehicleDisplayLabel(vehicle)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Takvim dışa aktarım penceresini kapat"
          className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {events.length === 0 ? (
          <div className="cockpit-well rounded-lg p-6 text-center space-y-3">
            <Calendar className="w-7 h-7 text-[#64748B] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F8FAFC]">
                Henüz yaklaşan tarih tanımlanmamış
              </p>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                TÜVTÜRK muayene, trafik sigortası veya kasko bitiş tarihlerini araç profilinden
                eklediğinizde takvim dosyanızı anında oluşturabilirsiniz.
              </p>
            </div>
            {onEditVehicle && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditVehicle(vehicle);
                }}
                className="cockpit-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Araç Tarihlerini Düzenle
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Muayene &amp; Sigorta Bitiş Tarihleri
                </h4>
                {statutoryEvents.length < 3 && onEditVehicle && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditVehicle(vehicle);
                    }}
                    className="text-[11px] font-medium text-[#FBBF24] hover:text-[#FDE68A] cursor-pointer"
                  >
                    Eksik Tarih Ekle
                  </button>
                )}
              </div>

              {statutoryEvents.length === 0 ? (
                <div className="cockpit-well p-3 rounded-lg text-xs text-[#94A3B8]">
                  Bu araç için TÜVTÜRK, trafik sigortası veya kasko tarihi girilmemiş.
                </div>
              ) : (
                <div className="space-y-2">{statutoryEvents.map(renderEventRow)}</div>
              )}
            </div>

            {maintenanceEvents.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  İsteğe Bağlı Bakım &amp; Lastik Hatırlatıcıları
                </h4>
                <div className="space-y-2">{maintenanceEvents.map(renderEventRow)}</div>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                <Bell className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Takvim Bildirim Alarmları</span>
              </div>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Takvim hatırlatma zamanları"
              >
                {REMINDER_OPTIONS.map((opt) => {
                  const active = reminderDays.includes(opt.days);
                  return (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => toggleReminder(opt.days)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-[#F59E0B]/15 border-[#F59E0B]/60 text-[#FBBF24]'
                          : 'cockpit-well text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cockpit-well flex items-start gap-2.5 p-3 rounded-lg text-[11px] text-[#94A3B8] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
              <span>
                Apple Takvim, Google Takvim ve Outlook ile uyumlu takvim dosyası indirilir; yaklaşan
                muayene, sigorta ve bakım tarihleriniz otomatik hatırlatıcılarla eklenir.
              </span>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      {events.length > 0 && (
        <div className="px-5 py-3.5 border-t border-white/[0.08] cockpit-subsurface flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyIcs()}
            disabled={selectedEvents.length === 0}
            className="cockpit-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] disabled:opacity-40 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#10B981]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Kopyalandı' : '.ics Kopyala'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cockpit-btn-secondary px-3.5 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="button"
              disabled={selectedEvents.length === 0}
              onClick={handleDownloadSelected}
              className="cockpit-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Seçilenleri İndir ({selectedEvents.length})
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
