import { lazy, Suspense, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  CalendarPlus,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_PRESENTATION } from '../domain/constants';
import { formatDateTr, formatKm, formatTry, isSafeReceiptUrl } from '../domain/formatters';
import { extractVehicleCriticalAlerts } from '../engine/maintenanceEngine';
import {
  MAINTENANCE_CATEGORIES,
  type MaintenanceCategory,
  type MaintenanceLog,
  type Vehicle,
} from '../types/vehicle';
import {
  assessVehicleLogsCriticalStatus,
  countCategories,
  countCriticalStatuses,
  filterMaintenanceLogs,
  type CriticalFilterMode,
  type HistorySortField,
  type SortDirection,
} from '../utils/historyFilter';
import { buildVehicleCalendarEvents } from '../utils/icalExport';
import { CriticalStatusBadge, CriticalStatusBanner } from './CriticalStatusBanner';
import { ModalShell } from './ui/ModalShell';

const CalendarExportModal = lazy(() =>
  import('./CalendarExportModal').then((m) => ({ default: m.CalendarExportModal })),
);

const SORT_OPTIONS: ReadonlyArray<{
  id: HistorySortField;
  label: string;
  descLabel: string;
  ascLabel: string;
}> = [
  { id: 'date', label: 'Tarih', descLabel: 'Yeni → Eski', ascLabel: 'Eski → Yeni' },
  { id: 'cost', label: 'Maliyet', descLabel: 'Yüksek → Düşük', ascLabel: 'Düşük → Yüksek' },
  { id: 'odometer', label: 'Kilometre', descLabel: 'Yüksek → Düşük', ascLabel: 'Düşük → Yüksek' },
];

interface MaintenanceHistoryProps {
  activeVehicle: Vehicle | null;
  logs: MaintenanceLog[];
  onEditLog: (log: MaintenanceLog) => void;
  onDeleteLog: (log: MaintenanceLog) => Promise<void>;
  onNavigateAdd: () => void;
  onEditVehicle?: (vehicle: Vehicle) => void;
}

export function MaintenanceHistory({
  activeVehicle,
  logs,
  onEditLog,
  onDeleteLog,
  onNavigateAdd,
  onEditVehicle,
}: MaintenanceHistoryProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<MaintenanceCategory | 'Tümü'>('Tümü');
  const [criticalFilter, setCriticalFilter] = useState<CriticalFilterMode>('all');
  const [onlyWithReceipt, setOnlyWithReceipt] = useState(false);
  const [sortBy, setSortBy] = useState<HistorySortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [selectedLog, setSelectedLog] = useState<MaintenanceLog | null>(null);
  const [lightboxLog, setLightboxLog] = useState<MaintenanceLog | null>(null);
  const [confirmDeleteLog, setConfirmDeleteLog] = useState<MaintenanceLog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);

  const statutoryCalendarCount = useMemo(() => {
    if (!activeVehicle) return 0;
    return buildVehicleCalendarEvents(activeVehicle, logs).filter(
      (evt) => evt.group === 'statutory',
    ).length;
  }, [activeVehicle, logs]);

  const activeAlerts = useMemo(() => {
    if (!activeVehicle) return [];
    return extractVehicleCriticalAlerts(activeVehicle, logs);
  }, [activeVehicle, logs]);

  const allActiveVehicleLogs = useMemo(() => {
    if (!activeVehicle) return [];
    return logs.filter((l) => l.vehicleId === activeVehicle.id);
  }, [activeVehicle, logs]);

  const logAssessments = useMemo(() => {
    if (!activeVehicle) return {};
    return assessVehicleLogsCriticalStatus(activeVehicle, logs);
  }, [activeVehicle, logs]);

  const criticalCounts = useMemo(
    () => countCriticalStatuses(allActiveVehicleLogs, logAssessments),
    [allActiveVehicleLogs, logAssessments],
  );

  const categoryCounts = useMemo(
    () => countCategories(allActiveVehicleLogs),
    [allActiveVehicleLogs],
  );

  const vehicleLogs = useMemo(() => {
    if (!activeVehicle) return [];
    return filterMaintenanceLogs(activeVehicle.id, logs, logAssessments, {
      search,
      categoryFilter,
      onlyWithReceipt,
      criticalFilter,
      sortBy,
      sortDirection,
    });
  }, [
    activeVehicle,
    logs,
    logAssessments,
    search,
    categoryFilter,
    onlyWithReceipt,
    criticalFilter,
    sortBy,
    sortDirection,
  ]);

  const filteredTotalCost = useMemo(
    () => vehicleLogs.reduce((sum, l) => sum + (l.totalCostTry ?? 0), 0),
    [vehicleLogs],
  );

  const activeSortMeta = SORT_OPTIONS.find((opt) => opt.id === sortBy) ?? SORT_OPTIONS[0];

  const handleSelectSortField = (field: HistorySortField) => {
    if (sortBy === field) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDirection('desc');
    }
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'Tümü' ||
    onlyWithReceipt ||
    criticalFilter !== 'all' ||
    sortBy !== 'date' ||
    sortDirection !== 'desc';

  const handleResetFilters = () => {
    setSearch('');
    setCategoryFilter('Tümü');
    setOnlyWithReceipt(false);
    setCriticalFilter('all');
    setSortBy('date');
    setSortDirection('desc');
  };

  if (!activeVehicle) {
    return (
      <div className="cockpit-panel rounded-xl p-8 text-center text-sm text-[#94A3B8]">
        Kayıtları görüntülemek için önce Garaj sekmesinden bir araç seçin.
      </div>
    );
  }

  const handleConfirmDelete = async () => {
    if (!confirmDeleteLog) return;
    setDeleting(true);
    try {
      await onDeleteLog(confirmDeleteLog);
      if (selectedLog?.id === confirmDeleteLog.id) setSelectedLog(null);
      setConfirmDeleteLog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bakım kaydı silinemedi.');
    } finally {
      setDeleting(false);
    }
  };

  const safeLightboxUrl =
    lightboxLog && isSafeReceiptUrl(lightboxLog.receiptUrl) ? lightboxLog.receiptUrl : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] tracking-tight">
              Bakım Geçmişi &amp; Fiş Arşivi
            </h2>
            <CriticalStatusBadge alerts={activeAlerts} size="sm" />
          </div>
          <p className="text-xs text-[#94A3B8] mt-1">
            {activeVehicle.year} {activeVehicle.brand} {activeVehicle.model} · Toplam{' '}
            <span
              data-testid="history-visible-count"
              className="font-mono tabular-nums text-[#F8FAFC]"
            >
              {vehicleLogs.length}
            </span>{' '}
            kayıt
            {filteredTotalCost > 0 && (
              <>
                {' '}
                ·{' '}
                <span
                  data-testid="history-filtered-total-cost"
                  className="font-mono tabular-nums text-[#CBD5E1]"
                >
                  {formatTry(filteredTotalCost)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCalendarModalOpen(true)}
            className="cockpit-btn-secondary inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-[#F8FAFC] text-xs sm:text-sm font-medium hover:border-[#F59E0B]/60 whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-none"
          >
            <CalendarPlus className="w-4 h-4 text-[#F59E0B]" />
            <span>Takvime Aktar (.ics)</span>
            {statutoryCalendarCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[#080C14] border border-white/[0.1] text-[#FBBF24]">
                {statutoryCalendarCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onNavigateAdd}
            className="cockpit-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-none"
          >
            <Plus className="w-4 h-4" />
            Yeni Bakım Ekle
          </button>
        </div>
      </div>

      <CriticalStatusBanner
        activeVehicleAlerts={activeAlerts}
        variant="compact"
        onAddMaintenance={onNavigateAdd}
        onEditDates={onEditVehicle ? () => onEditVehicle(activeVehicle) : undefined}
        onExportCalendar={() => setCalendarModalOpen(true)}
      />

      {/* Search, Sort & Filter Toolbar */}
      <div className="cockpit-panel rounded-xl p-3.5 sm:p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="history-search" className="sr-only">
              Bakım kayıtlarında ara
            </label>
            <input
              id="history-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Parça, yağ viskozitesi (5W-30), servis, km veya durum ara..."
              className="cockpit-input w-full pl-9 pr-9 py-2.5 sm:py-2 rounded-lg text-sm text-[#F8FAFC] placeholder-[#475569]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Aramayı temizle"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#64748B] hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              data-testid="history-sort-controls"
              role="group"
              aria-label="Sıralama ölçütü"
              className="inline-flex items-center p-0.5 rounded-lg cockpit-well max-w-full overflow-x-auto no-scrollbar"
            >
              <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] font-medium text-[#64748B] select-none">
                <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                Sırala
              </span>
              {SORT_OPTIONS.map((option) => {
                const isActive = sortBy === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isActive}
                    data-testid={`sort-by-${option.id}`}
                    onClick={() => handleSelectSortField(option.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-all duration-150 whitespace-nowrap cursor-pointer border ${
                      isActive
                        ? 'bg-white/[0.10] border-white/[0.14] text-[#F8FAFC] shadow-xs'
                        : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="sort-direction-toggle"
              onClick={() => setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              aria-label={`Sıralama yönünü değiştir: şu an ${
                sortDirection === 'desc' ? activeSortMeta.descLabel : activeSortMeta.ascLabel
              }`}
              className="cockpit-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sortDirection === 'desc' ? (
                <ArrowDownWideNarrow className="w-3.5 h-3.5 text-[#F5B038]" />
              ) : (
                <ArrowUpNarrowWide className="w-3.5 h-3.5 text-[#F5B038]" />
              )}
              <span className="font-mono text-[11px]">
                {sortDirection === 'desc' ? activeSortMeta.descLabel : activeSortMeta.ascLabel}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={onlyWithReceipt}
              onClick={() => setOnlyWithReceipt((v) => !v)}
              className={`px-3 py-2 rounded-lg border text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                onlyWithReceipt
                  ? 'bg-[#10B981]/12 border-[#10B981]/45 text-[#34D399]'
                  : 'cockpit-well text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Sadece Fişli
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div
          data-testid="history-category-filter"
          className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/[0.07]"
          role="group"
          aria-label="Kategori filtresi"
        >
          <span className="text-[11px] font-medium text-[#64748B] mr-1 select-none">Kategori:</span>

          <button
            type="button"
            aria-pressed={categoryFilter === 'Tümü'}
            data-testid="category-filter-all"
            onClick={() => setCategoryFilter('Tümü')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'Tümü'
                ? 'bg-white/[0.10] border-white/[0.16] text-[#F8FAFC] shadow-xs'
                : 'cockpit-well text-[#94A3B8] hover:text-[#F8FAFC] hover:border-slate-500/35'
            }`}
          >
            <span>Tümü</span>
            <span className="font-mono tabular-nums text-[10px] text-[#94A3B8]">
              {categoryCounts.Tümü}
            </span>
          </button>

          {MAINTENANCE_CATEGORIES.map((cat) => {
            const meta = CATEGORY_PRESENTATION[cat];
            const isActive = categoryFilter === cat;
            const count = categoryCounts[cat];

            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isActive}
                data-testid={`category-filter-${cat}`}
                onClick={() => setCategoryFilter(cat)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white/[0.10] border-white/[0.18] text-[#F8FAFC] shadow-xs'
                    : count === 0
                      ? 'cockpit-well text-[#64748B] hover:text-[#CBD5E1] hover:border-slate-600/35'
                      : 'cockpit-well text-[#94A3B8] hover:text-[#F8FAFC] hover:border-slate-500/35'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: meta.color,
                    opacity: isActive || count > 0 ? 1 : 0.4,
                  }}
                />
                <span>{meta.filterLabel}</span>
                <span
                  className={`font-mono tabular-nums text-[10px] ${
                    isActive ? 'text-[#E2E8F0]' : count > 0 ? 'text-[#64748B]' : 'text-[#475569]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Critical Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/[0.07]">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Kritik durum filtresi"
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] mr-1 select-none">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F5B038]" />
              Kritik Durum:
            </span>

            {(
              [
                {
                  id: 'all',
                  label: 'Tüm Kayıtlar',
                  count: criticalCounts.all,
                  activeClass: 'bg-white/[0.10] border-white/[0.16] text-[#F8FAFC]',
                  countClass: 'text-[#94A3B8]',
                },
                {
                  id: 'critical',
                  label: 'Kritik Durum',
                  count: criticalCounts.critical,
                  activeClass: 'bg-[#F59E0B]/12 border-[#F59E0B]/45 text-[#F5B038]',
                  countClass: criticalCounts.critical > 0 ? 'text-[#F5B038]' : 'text-[#64748B]',
                },
                {
                  id: 'overdue',
                  label: 'Gecikmiş',
                  count: criticalCounts.overdue,
                  activeClass: 'bg-[#EF4444]/12 border-[#EF4444]/45 text-[#FCA5A5]',
                  countClass: criticalCounts.overdue > 0 ? 'text-[#FCA5A5]' : 'text-[#64748B]',
                },
                {
                  id: 'approaching',
                  label: 'Yaklaşan',
                  count: criticalCounts.approaching,
                  activeClass: 'bg-[#F59E0B]/12 border-[#F59E0B]/45 text-[#F5B038]',
                  countClass:
                    criticalCounts.approaching > 0 ? 'text-[#F5B038]' : 'text-[#64748B]',
                },
              ] as const
            ).map((option) => {
              const isActive = criticalFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setCriticalFilter(option.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? option.activeClass
                      : 'cockpit-well text-[#94A3B8] hover:text-[#F8FAFC] hover:border-slate-500/35'
                  }`}
                >
                  {option.id === 'overdue' && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        criticalCounts.overdue > 0 ? 'bg-[#EF4444]' : 'bg-[#475569]'
                      }`}
                    />
                  )}
                  {option.id === 'approaching' && (
                    <Clock
                      className={`w-3 h-3 ${
                        criticalCounts.approaching > 0 ? 'text-[#F5B038]' : 'text-[#475569]'
                      }`}
                    />
                  )}
                  <span>{option.label}</span>
                  <span className={`font-mono tabular-nums text-[10px] ${option.countClass}`}>
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              data-testid="reset-history-filters"
              onClick={handleResetFilters}
              className="text-xs font-medium text-[#F5B038] hover:text-[#FCD34D] whitespace-nowrap cursor-pointer"
            >
              Filtreleri Sıfırla
            </button>
          )}
        </div>
      </div>

      {/* Chronological Records List */}
      {vehicleLogs.length === 0 ? (
        <div className="cockpit-panel rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#94A3B8]">
            {criticalFilter === 'overdue'
              ? 'Gecikmiş durumunda bakım kaydı bulunamadı.'
              : criticalFilter === 'approaching'
                ? 'Yaklaşan durumunda bakım kaydı bulunamadı.'
                : criticalFilter === 'critical'
                  ? 'Kritik durumda (gecikmiş veya yaklaşan) bakım kaydı bulunamadı.'
                  : 'Seçili filtrelere uygun bakım kaydı bulunamadı.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-semibold text-[#FBBF24] hover:text-[#FDE68A] cursor-pointer"
            >
              Filtreleri Temizle
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {vehicleLogs.map((log) => {
            const isExpanded = selectedLog?.id === log.id;
            const assessment = logAssessments[log.id];
            const isOverdue = assessment?.status === 'GECIKTI';
            const isApproaching = assessment?.status === 'YAKLASIYOR';
            const hasSafeReceipt = isSafeReceiptUrl(log.receiptUrl);

            return (
              <article
                key={log.id}
                data-testid="history-log-card"
                data-log-id={log.id}
                data-category={log.category}
                className={`rounded-xl overflow-hidden ${
                  isOverdue
                    ? 'cockpit-panel-crimson'
                    : isApproaching
                      ? 'cockpit-panel-amber'
                      : 'cockpit-panel-interactive'
                }`}
              >
                <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setSelectedLog(isExpanded ? null : log)}
                    className="flex-1 text-left min-w-0 space-y-1.5 cursor-pointer"
                    aria-expanded={isExpanded}
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums text-[#94A3B8]">
                      <span
                        className={
                          sortBy === 'date'
                            ? 'text-[#F8FAFC] font-semibold'
                            : 'text-[#CBD5E1] font-medium'
                        }
                      >
                        {formatDateTr(log.date)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          sortBy === 'odometer'
                            ? 'text-[#F5B038] font-semibold'
                            : 'text-[#CBD5E1]'
                        }
                      >
                        {formatKm(log.odometerKm)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5 font-sans text-[#CBD5E1]">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              CATEGORY_PRESENTATION[log.category]?.color ?? '#64748B',
                          }}
                        />
                        {log.category}
                      </span>
                      {hasSafeReceipt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#34D399]">Fiş ✓</span>
                        </>
                      )}
                      {(isOverdue || isApproaching) && assessment?.primaryDetail && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-sans font-medium ${
                              isOverdue ? 'text-[#FCA5A5]' : 'text-[#F5B038]'
                            }`}
                          >
                            {isOverdue ? 'Gecikmiş' : 'Yaklaşıyor'}
                            {assessment.primaryLabel ? ` (${assessment.primaryLabel})` : ''}:{' '}
                            {assessment.primaryDetail}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-[#F8FAFC] break-words">
                      {log.partsReplaced.length > 0
                        ? log.partsReplaced.join(', ')
                        : log.notes || log.category}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                      {log.fluidSpec && <span>Sıvı: {log.fluidSpec}</span>}
                      {log.fluidSpec && log.workshopName && <span aria-hidden="true">·</span>}
                      {log.workshopName && <span>Servis: {log.workshopName}</span>}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5 sm:gap-3 shrink-0 pt-2 md:pt-0 border-t border-white/[0.06] md:border-t-0">
                    <div
                      className={`font-mono tabular-nums text-base font-semibold mr-auto md:mr-2 ${
                        sortBy === 'cost' && log.totalCostTry !== null
                          ? 'text-[#F5B038]'
                          : 'text-[#F8FAFC]'
                      }`}
                    >
                      {log.totalCostTry !== null ? formatTry(log.totalCostTry) : '—'}
                    </div>

                    <div className="flex items-center gap-2">
                      {hasSafeReceipt && (
                        <button
                          type="button"
                          onClick={() => setLightboxLog(log)}
                          aria-label={`Fişi Aç — ${formatDateTr(log.date)}`}
                          className="cockpit-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#34D399] hover:border-[#10B981]/50 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          Fişi Aç
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onEditLog(log)}
                        aria-label={`${formatDateTr(log.date)} bakım kaydını düzenle`}
                        className="cockpit-btn-secondary p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLog(log)}
                        aria-label={`${formatDateTr(log.date)} bakım kaydını sil`}
                        className="cockpit-btn-secondary p-2 rounded-lg text-[#94A3B8] hover:text-[#EF4444] hover:border-[#EF4444]/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-5 pt-3.5 border-t border-white/[0.08] cockpit-subsurface grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="md:col-span-2 space-y-2">
                      <div className="text-[#64748B] font-medium">Servis &amp; Usta Notu</div>
                      <p className="text-[#CBD5E1] leading-relaxed">
                        {log.notes || 'Ek not kaydedilmedi.'}
                      </p>
                      {log.recommendedNextKm && (
                        <div className="font-mono tabular-nums text-[#FBBF24]">
                          Önerilen Sonraki Bakım: {formatKm(log.recommendedNextKm)}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="text-[#64748B] font-medium">Fatura / Fiş Eki</div>
                      {hasSafeReceipt && log.receiptUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxLog(log)}
                          className="cockpit-panel-interactive w-full flex items-center gap-3 p-2.5 rounded-lg hover:border-[#F59E0B]/60 text-left cursor-pointer"
                        >
                          {log.receiptMimeType === 'application/pdf' ? (
                            <FileText className="w-6 h-6 text-[#F59E0B] shrink-0" />
                          ) : (
                            <img
                              src={log.receiptUrl}
                              alt={log.receiptFileName || 'Servis fişi'}
                              loading="lazy"
                              className="w-10 h-10 rounded object-cover border border-white/[0.1] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-[#F8FAFC] font-medium truncate">
                              {log.receiptFileName || 'Fatura Görseli'}
                            </div>
                            <div className="text-[11px] text-[#FBBF24]">Tam ekran büyüt</div>
                          </div>
                        </button>
                      ) : (
                        <div className="text-[#64748B]">Bu kayda fiş eklenmemiş.</div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Size Receipt Lightbox Modal */}
      <ModalShell
        isOpen={Boolean(lightboxLog && safeLightboxUrl)}
        onClose={() => setLightboxLog(null)}
        labelledBy="lightbox-title"
        maxWidthClass="max-w-3xl"
      >
        {lightboxLog && safeLightboxUrl && (
          <>
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3 id="lightbox-title" className="text-sm font-semibold text-[#F8FAFC] truncate">
                  {lightboxLog.receiptFileName || 'Servis Fişi'}
                </h3>
                <div className="text-xs font-mono tabular-nums text-[#94A3B8]">
                  {formatDateTr(lightboxLog.date)} · {formatKm(lightboxLog.odometerKm)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={safeLightboxUrl}
                  download={lightboxLog.receiptFileName || 'otokarne-fis'}
                  rel="noopener noreferrer"
                  className="cockpit-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#F8FAFC] hover:border-[#F59E0B]/60"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  İndir
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxLog(null)}
                  aria-label="Fiş önizlemesini kapat"
                  className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 cockpit-stage flex items-center justify-center">
              {lightboxLog.receiptMimeType === 'application/pdf' ? (
                <iframe
                  src={safeLightboxUrl}
                  title="PDF Servis Fişi"
                  className="w-full h-[68dvh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={safeLightboxUrl}
                  alt={lightboxLog.receiptFileName || 'Tam boy servis fişi'}
                  className="max-w-full max-h-[70dvh] object-contain rounded-lg border border-white/[0.1]"
                />
              )}
            </div>
          </>
        )}
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(confirmDeleteLog)}
        onClose={() => setConfirmDeleteLog(null)}
        labelledBy="delete-confirm-title"
        maxWidthClass="max-w-sm"
      >
        {confirmDeleteLog && (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <h3 id="delete-confirm-title" className="text-base font-bold text-[#F8FAFC]">
                Bakım Kaydını Sil
              </h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {formatDateTr(confirmDeleteLog.date)} tarihli ({formatKm(confirmDeleteLog.odometerKm)}
                ) bakım kaydı ve varsa ekli fatura dosyası kalıcı olarak silinecektir.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteLog(null)}
                className="cockpit-btn-secondary px-4 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-gradient-to-b from-[#F87171] via-[#EF4444] to-[#DC2626] text-white text-xs font-semibold shadow-[0_8px_20px_-8px_rgba(239,68,68,0.6)] hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Siliniyor...' : 'Kalıcı Olarak Sil'}
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Lazy-loaded Calendar Export Modal */}
      {calendarModalOpen && (
        <Suspense fallback={null}>
          <CalendarExportModal
            isOpen={calendarModalOpen}
            vehicle={activeVehicle}
            logs={logs}
            onClose={() => setCalendarModalOpen(false)}
            onEditVehicle={onEditVehicle}
          />
        </Suspense>
      )}
    </div>
  );
}
