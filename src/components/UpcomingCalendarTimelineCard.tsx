import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  PlusCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { WEEKDAYS_TR } from '../domain/constants';
import { parseIsoDate } from '../domain/formatters';
import type { MaintenanceLog, MaintenanceStatus, Vehicle } from '../types/vehicle';
import {
  buildIcsFilename,
  buildVehicleCalendarEvents,
  downloadIcsFile,
  generateIcsContent,
} from '../utils/icalExport';
import {
  buildCalendarMonthGrid,
  buildPlanningHorizon,
  buildUpcomingCalendarTimeline,
  filterTimelineMilestones,
  getInitialCalendarMonth,
  type TimelineFilter,
  type TimelineMilestone,
  type UpcomingTimelineSummary,
} from '../utils/upcomingTimeline';
import { SegmentedControl } from './ui/SegmentedControl';
import { getStatusVisual } from './ui/statusVisuals';

interface UpcomingCalendarTimelineCardProps {
  vehicle: Vehicle;
  logs: MaintenanceLog[];
  precomputedTimeline?: UpcomingTimelineSummary;
  onAddMaintenance: () => void;
  onEditDates: () => void;
}

const FILTER_META: ReadonlyArray<{ id: TimelineFilter; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'bakim', label: 'Bakım' },
  { id: 'muayene', label: 'Muayene' },
  { id: 'sigorta', label: 'Sigorta' },
];

function pickHighestStatus(milestones: readonly TimelineMilestone[]): MaintenanceStatus {
  if (milestones.some((m) => m.status === 'GECIKTI')) return 'GECIKTI';
  if (milestones.some((m) => m.status === 'YAKLASIYOR')) return 'YAKLASIYOR';
  return 'OK';
}

export function UpcomingCalendarTimelineCard({
  vehicle,
  logs,
  precomputedTimeline,
  onAddMaintenance,
  onEditDates,
}: UpcomingCalendarTimelineCardProps) {
  const [activeFilter, setActiveFilter] = useState<TimelineFilter>('all');

  const computedTimeline = useMemo(
    () => (precomputedTimeline ? null : buildUpcomingCalendarTimeline(vehicle, logs)),
    [precomputedTimeline, vehicle, logs],
  );
  const timeline = precomputedTimeline ?? computedTimeline!;

  const visibleMilestones = useMemo(
    () => filterTimelineMilestones(timeline.milestones, activeFilter),
    [timeline.milestones, activeFilter],
  );

  const initialMonth = useMemo(
    () => getInitialCalendarMonth(timeline.milestones),
    [timeline.milestones],
  );

  const [calendarMonth, setCalendarMonth] = useState<{ year: number; monthIndex: number }>(
    initialMonth,
  );
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(
    timeline.nextMilestone?.id ?? null,
  );

  useEffect(() => {
    setCalendarMonth(initialMonth);
    setSelectedMilestoneId(timeline.nextMilestone?.id ?? null);
  }, [vehicle.id, initialMonth, timeline.nextMilestone?.id]);

  const monthGrid = useMemo(
    () =>
      buildCalendarMonthGrid(
        calendarMonth.year,
        calendarMonth.monthIndex,
        visibleMilestones,
        timeline.todayIso,
      ),
    [calendarMonth.year, calendarMonth.monthIndex, visibleMilestones, timeline.todayIso],
  );

  const planningHorizon = useMemo(
    () => buildPlanningHorizon(visibleMilestones, new Date(), 12),
    [visibleMilestones],
  );

  const exportableEvents = useMemo(
    () => buildVehicleCalendarEvents(vehicle, logs),
    [vehicle, logs],
  );

  const filterOptions = useMemo(
    () =>
      FILTER_META.map((opt) => ({
        id: opt.id,
        label: opt.label,
        count: timeline.countsByCategory[opt.id],
        testId: `timeline-filter-${opt.id}`,
      })),
    [timeline.countsByCategory],
  );

  const buildEventFromMilestone = (milestone: TimelineMilestone) => {
    const existing = exportableEvents.find((evt) => evt.id === milestone.id);
    const vehicleLabel = `${vehicle.year} ${vehicle.brand} ${vehicle.model}`.trim();
    if (existing) {
      return {
        ...existing,
        dueDate: milestone.dueDateIso,
        remainingDays: milestone.remainingDays,
      };
    }
    return {
      id: milestone.id,
      group: milestone.category === 'bakim' ? ('maintenance' as const) : ('statutory' as const),
      title: milestone.title,
      summary: `${milestone.title} — ${vehicleLabel}`,
      description: [
        `Araç: ${vehicleLabel}`,
        `Hedef Tarih: ${milestone.fullDateLabel}`,
        milestone.subtitle,
        milestone.secondaryDetail,
        'OtoKarne bakım ve muayene hatırlatıcısı ile oluşturuldu.',
      ].join('\n'),
      categoryLabel: milestone.categoryLabel,
      dueDate: milestone.dueDateIso,
      remainingDays: milestone.remainingDays,
      status: milestone.status,
      defaultSelected: true,
    };
  };

  const handleExportAllVisible = () => {
    if (visibleMilestones.length === 0) {
      toast.info('Dışa aktarılacak kayıtlı bir takvim tarihi bulunmuyor.');
      return;
    }
    const eventsToExport = visibleMilestones.map(buildEventFromMilestone);
    const content = generateIcsContent(vehicle, eventsToExport, { reminderDaysBefore: [30, 7] });
    downloadIcsFile(content, buildIcsFilename(vehicle));
    toast.success(`${eventsToExport.length} yaklaşan tarih takvim dosyası (.ics) olarak indirildi.`);
  };

  const handleExportSingleMilestone = (milestone: TimelineMilestone) => {
    const eventToExport = buildEventFromMilestone(milestone);
    const content = generateIcsContent(vehicle, [eventToExport], { reminderDaysBefore: [30, 7] });
    downloadIcsFile(content, buildIcsFilename(vehicle, eventToExport.id));
    toast.success(`${milestone.title} takvim dosyanıza (.ics) indirildi.`);
  };

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.monthIndex + delta, 1));
      return { year: next.getUTCFullYear(), monthIndex: next.getUTCMonth() };
    });
  };

  const jumpToMilestone = (milestone: TimelineMilestone) => {
    setSelectedMilestoneId(milestone.id);
    const parsed = parseIsoDate(milestone.dueDateIso);
    if (parsed) {
      setCalendarMonth({
        year: parsed.getUTCFullYear(),
        monthIndex: parsed.getUTCMonth(),
      });
    }
  };

  const jumpToToday = () => {
    const now = new Date();
    setCalendarMonth({ year: now.getUTCFullYear(), monthIndex: now.getUTCMonth() });
  };

  const activeMonthKey = `${monthGrid.year}-${String(monthGrid.monthIndex + 1).padStart(2, '0')}`;
  const selectedMilestone = visibleMilestones.find((m) => m.id === selectedMilestoneId) ?? null;

  return (
    <section
      id="dashboard-bakim-takvimi"
      aria-label="Bakım Zaman Çizelgesi — Yaklaşan muayene, bakım ve sigorta takvimi"
      data-testid="calendar-timeline-card"
      className="cockpit-panel rounded-xl p-4 sm:p-5 space-y-5 scroll-mt-20"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg cockpit-well flex items-center justify-center shrink-0 text-[#F5B038]">
            <CalendarDays className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC] tracking-tight">
              Bakım Zaman Çizelgesi
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Yaklaşan muayene, periyodik bakım ve sigorta tarihlerinin takvim planlaması
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            options={filterOptions}
            value={activeFilter}
            ariaLabel="Zaman çizelgesi kategorisi filtresi"
            onChange={(nextFilter) => {
              setActiveFilter(nextFilter);
              const nextList = filterTimelineMilestones(timeline.milestones, nextFilter);
              if (nextList.length > 0) jumpToMilestone(nextList[0]);
            }}
          />

          <button
            type="button"
            onClick={handleExportAllVisible}
            disabled={visibleMilestones.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:border-[#F59E0B]/50 hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#F5B038]" />
            Takvime Aktar
          </button>
        </div>
      </div>

      {/* Overview Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-y border-white/[0.07] text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[#94A3B8]">
          <span className="font-mono tabular-nums text-[#F8FAFC] font-medium">
            Bugün · {timeline.todayLabel}
          </span>
          {timeline.nextMilestone && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Sıradaki işlem:{' '}
                <strong className="font-semibold text-[#F8FAFC]">
                  {timeline.nextMilestone.title}
                </strong>{' '}
                <span className="font-mono tabular-nums text-[#F5B038]">
                  ({timeline.nextMilestone.countdownLabel})
                </span>
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px] text-[#94A3B8]">
          {timeline.overdueCount > 0 && (
            <>
              <span className="text-[#FCA5A5] font-medium">{timeline.overdueCount} geciken</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          {timeline.approachingCount > 0 && (
            <>
              <span className="text-[#F5B038] font-medium">
                {timeline.approachingCount} yaklaşan
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="text-[#34D399]">{timeline.plannedCount} planlı</span>
        </div>
      </div>

      {/* 12-Month Rolling Planning Horizon Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#64748B] font-medium">12 Aylık Planlama Görünümü</span>
          <span className="text-[#64748B] hidden sm:inline">
            İşaretli aylara tıklayarak takvimde inceleyin
          </span>
        </div>

        <div
          data-testid="planning-horizon-strip"
          className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5"
        >
          {planningHorizon.map((month) => {
            const isSelectedMonth = month.key === activeMonthKey;
            const hasEvents = month.milestones.length > 0;

            return (
              <button
                key={month.key}
                type="button"
                data-testid={`horizon-month-${month.key}`}
                aria-pressed={isSelectedMonth}
                onClick={() => {
                  setCalendarMonth({ year: month.year, monthIndex: month.monthIndex });
                  if (month.milestones.length > 0) {
                    setSelectedMilestoneId(month.milestones[0].id);
                  }
                }}
                className={`flex flex-col items-center justify-between gap-1.5 py-2 px-1 rounded-lg border text-center transition-all cursor-pointer ${
                  isSelectedMonth
                    ? 'bg-white/[0.09] border-white/[0.18] text-[#F8FAFC]'
                    : hasEvents
                      ? 'bg-[#0C121D] border-white/[0.10] text-[#CBD5E1] hover:border-white/[0.20]'
                      : 'bg-[#090D16]/70 border-white/[0.05] text-[#64748B] hover:text-[#94A3B8] hover:border-white/[0.10]'
                }`}
              >
                <div className="leading-none">
                  <div className="text-[11px] font-medium">{month.shortLabel}</div>
                  <div className="text-[9px] font-mono tabular-nums opacity-60 mt-0.5">
                    {month.yearShort}
                  </div>
                </div>

                <div className="h-2 flex items-center justify-center gap-0.5">
                  {hasEvents ? (
                    month.milestones.slice(0, 3).map((m) => (
                      <span
                        key={m.id}
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: getStatusVisual(m.status).dotColor }}
                      />
                    ))
                  ) : (
                    <span aria-hidden="true" className="w-1 h-1 rounded-full bg-white/[0.10]" />
                  )}
                </div>

                <span className="sr-only">
                  {month.shortLabel} {month.year}: {month.milestones.length} planlı işlem
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split View: Visual Monthly Calendar + Chronological Timeline */}
      {visibleMilestones.length === 0 ? (
        <div className="py-10 text-center space-y-3">
          <CalendarDays className="w-6 h-6 text-[#475569] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#F8FAFC]">
              Bu kategoride planlı tarih bulunmuyor
            </p>
            <p className="text-xs text-[#94A3B8]">
              Araç profilinden muayene ve sigorta bitiş tarihlerini ekleyerek zaman çizelgesini
              tamamlayabilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={onEditDates}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cockpit-btn-primary text-xs font-semibold cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Tarihleri Ekle
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Monthly Calendar */}
          <div
            data-testid="timeline-month-calendar"
            className="lg:col-span-5 bg-[#0A0E17] border border-white/[0.10] rounded-xl p-3.5 sm:p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div
                data-testid="calendar-active-month-label"
                className="text-sm font-semibold text-[#F8FAFC] tracking-tight"
              >
                {monthGrid.monthLabel}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="px-2 py-1 rounded-md text-[11px] font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  Bugün
                </button>
                <button
                  type="button"
                  data-testid="calendar-prev-month"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Önceki ay"
                  className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-testid="calendar-next-month"
                  onClick={() => shiftMonth(1)}
                  aria-label="Sonraki ay"
                  className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_TR.map((dayName) => (
                <div key={dayName} className="text-[10px] font-medium text-[#64748B] py-1 select-none">
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthGrid.cells.map((cell) => {
                const hasEvents = cell.milestones.length > 0;
                const highestStatus = hasEvents ? pickHighestStatus(cell.milestones) : null;
                const accent = highestStatus ? getStatusVisual(highestStatus) : null;
                const isSelectedDay =
                  selectedMilestone !== null && cell.isoDate === selectedMilestone.dueDateIso;

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    disabled={!hasEvents && !cell.inCurrentMonth}
                    data-testid={hasEvents ? `calendar-event-day-${cell.isoDate}` : undefined}
                    onClick={() => {
                      if (hasEvents) setSelectedMilestoneId(cell.milestones[0].id);
                    }}
                    title={
                      hasEvents
                        ? cell.milestones.map((m) => `${m.title} (${m.countdownLabel})`).join(' · ')
                        : cell.isoDate
                    }
                    className={`relative min-h-[40px] sm:h-9 rounded-lg border flex flex-col items-center justify-center gap-0.5 text-xs font-mono tabular-nums transition-all ${
                      hasEvents
                        ? `cursor-pointer ${accent?.cellStyle ?? ''} ${
                            isSelectedDay ? 'ring-1 ring-[#F5B038]/80 border-[#F5B038]/70' : ''
                          }`
                        : cell.inCurrentMonth
                          ? cell.isToday
                            ? 'border-white/[0.24] bg-white/[0.05] text-[#F8FAFC] font-semibold cursor-default'
                            : 'border-transparent text-[#94A3B8] cursor-default'
                          : 'border-transparent text-[#334155] cursor-default'
                    }`}
                  >
                    <span className="leading-none">{cell.dayOfMonth}</span>
                    {hasEvents && (
                      <span className="flex items-center gap-0.5" aria-hidden="true">
                        {cell.milestones.slice(0, 3).map((m) => (
                          <span
                            key={m.id}
                            className="w-1 h-1 rounded-full"
                            style={{ backgroundColor: getStatusVisual(m.status).dotColor }}
                          />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-white/[0.07] space-y-2.5">
              {selectedMilestone && (
                <div
                  data-testid="calendar-selected-detail"
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#F8FAFC] truncate">
                      {selectedMilestone.title}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                      {selectedMilestone.isEstimated ? '~' : ''}
                      {selectedMilestone.fullDateLabel} · {selectedMilestone.countdownLabel}
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-medium shrink-0 ${
                      getStatusVisual(selectedMilestone.status).textColor
                    }`}
                  >
                    {selectedMilestone.statusLabel}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" aria-hidden="true" />
                    Gecikti
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F5B038]" aria-hidden="true" />
                    Yaklaşıyor
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                    Planlı
                  </span>
                </div>
                <span className="font-mono tabular-nums">~ Tahmini tarih</span>
              </div>
            </div>
          </div>

          {/* Vertical Chronological Timeline */}
          <ol className="lg:col-span-7 relative space-y-0" data-testid="calendar-timeline-list">
            {visibleMilestones.map((item, idx) => {
              const accent = getStatusVisual(item.status);
              const isLast = idx === visibleMilestones.length - 1;
              const isFocused = selectedMilestoneId === item.id;
              const StatusIcon =
                item.status === 'GECIKTI'
                  ? AlertTriangle
                  : item.status === 'YAKLASIYOR'
                    ? Clock
                    : CheckCircle2;

              return (
                <li
                  key={item.id}
                  data-testid={`timeline-item-${item.id}`}
                  data-selected={isFocused ? 'true' : 'false'}
                  onClick={() => jumpToMilestone(item)}
                  className={`relative grid grid-cols-[64px_20px_1fr] sm:grid-cols-[88px_26px_1fr] gap-x-2.5 sm:gap-x-3 items-stretch rounded-lg px-1.5 sm:px-2 transition-colors cursor-pointer ${
                    isFocused ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="py-3.5 text-right pr-1">
                    <div className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                      {item.isEstimated ? '~' : ''}
                      {item.dayNumber} {item.monthShort}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-[#64748B] mt-0.5">
                      {item.yearNumber}
                    </div>
                  </div>

                  <div className="relative flex flex-col items-center">
                    <div
                      aria-hidden="true"
                      className={`w-px h-4.5 ${idx === 0 ? 'bg-transparent' : 'bg-white/[0.12]'}`}
                    />
                    <div
                      aria-hidden="true"
                      className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 z-10 ${accent.nodeRing}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${accent.nodeCore}`} />
                    </div>
                    {!isLast && (
                      <div aria-hidden="true" className="w-px flex-1 bg-white/[0.12] min-h-7" />
                    )}
                  </div>

                  <div
                    className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 ${
                      isLast ? '' : 'border-b border-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-[#F8FAFC]">{item.title}</span>
                        <span aria-hidden="true" className="text-[#475569] text-xs">
                          ·
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${accent.textColor}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          {item.statusLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#CBD5E1]">
                        <span
                          className={`font-mono tabular-nums font-semibold shrink-0 ${accent.countdownText}`}
                        >
                          {item.countdownLabel}
                        </span>
                        <span className="font-mono tabular-nums text-[#94A3B8]">
                          {item.subtitle}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#64748B] leading-relaxed">
                        {item.secondaryDetail}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-2 shrink-0 self-start sm:self-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleExportSingleMilestone(item)}
                        aria-label={`${item.title} tarihini takvime indir`}
                        title="Bu tarihi takvime indir (.ics)"
                        className="p-2 rounded-lg cockpit-btn-secondary text-[#94A3B8] hover:border-[#F59E0B]/50 hover:text-[#F5B038] cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={
                          item.actionType === 'add-maintenance' ? onAddMaintenance : onEditDates
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          item.status === 'GECIKTI'
                            ? 'bg-[#EF4444]/15 border border-[#EF4444]/45 text-[#FCA5A5] hover:bg-[#EF4444]/25'
                            : item.status === 'YAKLASIYOR'
                              ? 'cockpit-btn-primary font-semibold'
                              : 'cockpit-btn-secondary text-[#CBD5E1] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {item.actionType === 'add-maintenance' ? (
                          <PlusCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Edit3 className="w-3.5 h-3.5" />
                        )}
                        {item.actionLabel}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {timeline.missingLabels.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07] text-xs text-[#94A3B8]">
          <span>
            Eksik tarihler:{' '}
            <strong className="text-[#CBD5E1] font-medium">
              {timeline.missingLabels.join(', ')}
            </strong>
          </span>
          <button
            type="button"
            onClick={onEditDates}
            className="text-xs font-medium text-[#F5B038] hover:text-[#FCD34D] whitespace-nowrap cursor-pointer"
          >
            Araç Profilinden Ekle
          </button>
        </div>
      )}
    </section>
  );
}
