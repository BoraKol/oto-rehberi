import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Database,
  Edit3,
  Gauge,
  Loader2,
  Plus,
  Share2,
  Shield,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTr, formatKm, formatTry, sortLogsDescending } from '../domain/formatters';
import {
  buildMaintenanceRadar,
  type GarageCriticalSummary,
} from '../engine/maintenanceEngine';
import type { AppTab, DeadlineItem, MaintenanceLog, Vehicle } from '../types/vehicle';
import type {
  NotificationPermissionState,
  ScheduledPushReminder,
} from '../utils/browserNotifications';
import { downloadGarageShareCardPng } from '../utils/garageShareCard';
import { calculateSmartMaintenanceForecast } from '../utils/maintenanceForecast';
import { buildUpcomingCalendarTimeline } from '../utils/upcomingTimeline';
import { CriticalStatusBadge, CriticalStatusBanner } from './CriticalStatusBanner';
import { MaintenanceAnalyticsCard } from './MaintenanceAnalyticsCard';
import { MonthlyOdometerChart } from './MonthlyOdometerChart';
import { QuickActionsBar } from './QuickActionsBar';
import { SmartForecastCard } from './SmartForecastCard';
import { UpcomingCalendarTimelineCard } from './UpcomingCalendarTimelineCard';
import { ModalShell } from './ui/ModalShell';
import { getStatusVisual } from './ui/statusVisuals';

interface DashboardProps {
  vehicles: Vehicle[];
  activeVehicle: Vehicle | null;
  logs: MaintenanceLog[];
  garageCritical: GarageCriticalSummary;
  isDemoMode: boolean;
  remindersEnabled: boolean;
  notifPermission: NotificationPermissionState;
  requestingNotif: boolean;
  scheduledReminders: ScheduledPushReminder[];
  onToggleReminders: () => Promise<void>;
  onOpenReminderModal: () => void;
  onQuickAddReceipt: () => void;
  onSelectVehicle: (vehicleId: string) => void;
  onUpdateOdometer: (vehicleId: string, newKm: number) => Promise<void>;
  onOpenAddVehicle: () => void;
  onOpenEditVehicle: (vehicle: Vehicle) => void;
  onLoadSampleData: () => Promise<void>;
  onNavigate: (tab: AppTab) => void;
}

const CountdownCard = memo(function CountdownCard({ item }: { item: DeadlineItem }) {
  const vis = getStatusVisual(item.status);

  return (
    <div
      className={`rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${vis.cardSurface}`}
    >
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F8FAFC] leading-snug">{item.title}</h3>
          <span className={`text-xs font-medium shrink-0 whitespace-nowrap ${vis.textColor}`}>
            {vis.label}
          </span>
        </div>
        <p className="text-xs text-[#94A3B8] truncate">{item.subtitle}</p>
      </div>

      <div className="space-y-2.5">
        <div className="font-mono tabular-nums text-base font-semibold text-[#F8FAFC] leading-snug">
          {item.detailText}
        </div>
        <div className="h-1.5 w-full cockpit-track rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${vis.barColor}`}
            style={{ width: `${Math.max(4, Math.min(100, item.progressPercent))}%` }}
          />
        </div>
      </div>
    </div>
  );
});

export function Dashboard({
  vehicles,
  activeVehicle,
  logs,
  garageCritical,
  isDemoMode,
  remindersEnabled,
  notifPermission,
  requestingNotif,
  scheduledReminders,
  onToggleReminders,
  onOpenReminderModal,
  onQuickAddReceipt,
  onSelectVehicle,
  onUpdateOdometer,
  onOpenAddVehicle,
  onOpenEditVehicle,
  onLoadSampleData,
  onNavigate,
}: DashboardProps) {
  const [odoModalOpen, setOdoModalOpen] = useState(false);
  const [odoInput, setOdoInput] = useState('');
  const [updatingOdo, setUpdatingOdo] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);

  const vehicleLogs = useMemo(() => {
    if (!activeVehicle) return [];
    return sortLogsDescending(logs.filter((l) => l.vehicleId === activeVehicle.id));
  }, [activeVehicle, logs]);

  const radar = useMemo(() => {
    if (!activeVehicle) return null;
    return buildMaintenanceRadar(activeVehicle, vehicleLogs);
  }, [activeVehicle, vehicleLogs]);

  const smartForecast = useMemo(() => {
    if (!activeVehicle) return null;
    return calculateSmartMaintenanceForecast(activeVehicle, vehicleLogs);
  }, [activeVehicle, vehicleLogs]);

  const timeline = useMemo(() => {
    if (!activeVehicle || !radar || !smartForecast) return null;
    return buildUpcomingCalendarTimeline(activeVehicle, vehicleLogs, new Date(), {
      radar,
      forecast: smartForecast,
    });
  }, [activeVehicle, vehicleLogs, radar, smartForecast]);

  const activeAlerts = activeVehicle
    ? garageCritical.alertsByVehicleId[activeVehicle.id] ?? []
    : [];

  const otherVehicleAlerts = useMemo(
    () =>
      activeVehicle
        ? garageCritical.allAlerts.filter((a) => a.vehicleId !== activeVehicle.id)
        : [],
    [garageCritical.allAlerts, activeVehicle],
  );

  const dueWithinThreeDaysCount = useMemo(
    () =>
      scheduledReminders.filter(
        (r) => r.triggerState === 'due-now' || r.triggerState === 'overdue',
      ).length,
    [scheduledReminders],
  );

  const nextCalendarSummary = timeline?.nextMilestone
    ? `Sıradaki: ${timeline.nextMilestone.countdownLabel}`
    : 'Tarih eklenmedi';

  const handleJumpToCalendar = useCallback(() => {
    document
      .getElementById('dashboard-bakim-takvimi')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const openOdoEditor = useCallback(() => {
    if (!activeVehicle) return;
    setOdoInput(String(activeVehicle.currentOdometerKm));
    setOdoModalOpen(true);
  }, [activeVehicle]);

  const handleNavigateAdd = useCallback(() => onNavigate('add'), [onNavigate]);
  const handleNavigateReport = useCallback(() => onNavigate('report'), [onNavigate]);

  const handleOdoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle) return;
    const parsed = Number(odoInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 2_000_000) {
      toast.error('Lütfen 0 ile 2.000.000 arasında geçerli bir kilometre değeri girin.');
      return;
    }

    setUpdatingOdo(true);
    try {
      await onUpdateOdometer(activeVehicle.id, parsed);
      setOdoModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Kilometre güncellenemedi.');
    } finally {
      setUpdatingOdo(false);
    }
  };

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      await onLoadSampleData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Örnek veri yüklenemedi.');
    } finally {
      setSeeding(false);
    }
  };

  const handleShareGarageCard = async () => {
    if (!activeVehicle || sharingCard) return;
    setSharingCard(true);
    try {
      const result = await downloadGarageShareCardPng(activeVehicle, vehicleLogs);
      toast.success('Garaj özet kartı (PNG) indirildi.', {
        description: result.filename,
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Garaj özet kartı oluşturulurken bir hata oluştu.',
      );
    } finally {
      setSharingCard(false);
    }
  };

  if (!activeVehicle || !radar) {
    return (
      <div className="max-w-3xl mx-auto py-10 sm:py-12">
        <div className="cockpit-panel rounded-xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl cockpit-well flex items-center justify-center mx-auto text-[#FBBF24]">
            <Gauge className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#F8FAFC]">
              {isDemoMode ? 'Demo Garajınız Boş' : 'Kişisel Garajınız Hazır'}
            </h2>
            <p className="text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">
              {isDemoMode
                ? 'Kendi aracınızı ekleyebilir veya tüm özellikleri keşfetmek için örnek demo veri setini yeniden yükleyebilirsiniz.'
                : 'Araç ve bakım verileriniz yalnızca kendi hesabınıza özel olarak güvenle saklanır. İlk aracınızı ekleyerek sayaçları ve akıllı öngörüleri başlatın.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenAddVehicle}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg cockpit-btn-primary text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              İlk Aracını Ekle
            </button>
            {isDemoMode && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleLoadDemo()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg cockpit-btn-secondary text-[#F8FAFC] text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                <Database className="w-4 h-4 text-[#F59E0B]" />
                {seeding ? 'Yükleniyor...' : 'Örnek Veri Yükle'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Vehicle Switcher & Quick Controls Header */}
      <section className="cockpit-panel rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <label htmlFor="active-vehicle-select" className="sr-only">
              Aktif araç seçimi
            </label>
            <select
              id="active-vehicle-select"
              value={activeVehicle.id}
              onChange={(e) => onSelectVehicle(e.target.value)}
              className="cockpit-input rounded-lg px-3 py-2 text-sm font-semibold text-[#F8FAFC] cursor-pointer w-full sm:w-auto sm:max-w-[300px] xl:max-w-[330px] min-w-0 truncate"
            >
              {vehicles.map((v) => {
                const alertCount = garageCritical.alertsByVehicleId[v.id]?.length ?? 0;
                return (
                  <option key={v.id} value={v.id} className="bg-[#0B101A] text-[#F8FAFC]">
                    {alertCount > 0 ? '[!] ' : ''}
                    {v.year} {v.brand} {v.model} {v.nickname ? `(${v.nickname})` : ''}
                  </option>
                );
              })}
            </select>

            <CriticalStatusBadge alerts={activeAlerts} />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenEditVehicle(activeVehicle)}
                aria-label="Aktif aracı düzenle"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Düzenle
              </button>

              <button
                type="button"
                onClick={onOpenAddVehicle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Araç Ekle
              </button>

              <button
                type="button"
                data-testid="share-garage-btn"
                disabled={sharingCard}
                onClick={() => void handleShareGarageCard()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#F8FAFC] hover:border-[#F59E0B]/45 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {sharingCard ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#F5B038] animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 text-[#F5B038]" />
                )}
                {sharingCard ? 'Hazırlanıyor...' : 'Garajı Paylaş'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
            <span>{activeVehicle.fuelType}</span>
            <span aria-hidden="true">·</span>
            <span>{activeVehicle.transmission}</span>
            <span aria-hidden="true">·</span>
            <span>{activeVehicle.tireType} Lastiği</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#CBD5E1]">
              Bakım Aralığı: {formatKm(activeVehicle.oilIntervalKm)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="px-3.5 sm:px-4 py-2 rounded-lg cockpit-well flex-1 sm:flex-none">
            <div className="text-[11px] text-[#64748B]">Güncel Kilometre</div>
            <div
              data-testid="active-odometer-value"
              className="font-mono tabular-nums text-base sm:text-lg font-semibold text-[#F8FAFC]"
            >
              {formatKm(activeVehicle.currentOdometerKm)}
            </div>
          </div>

          <button
            type="button"
            onClick={openOdoEditor}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg cockpit-btn-primary text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-none"
          >
            <Gauge className="w-4 h-4" />
            + Kilometre Güncelle
          </button>

          {isDemoMode && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleLoadDemo()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer w-full sm:w-auto"
            >
              <Database className="w-3.5 h-3.5 text-[#F59E0B]" />
              Örnek Veri Yükle
            </button>
          )}
        </div>
      </section>

      {/* Quick Actions Bar */}
      <QuickActionsBar
        currentOdometerKm={activeVehicle.currentOdometerKm}
        nextMilestoneSummary={nextCalendarSummary}
        totalLogCount={vehicleLogs.length}
        onQuickOdometer={openOdoEditor}
        onQuickReceipt={onQuickAddReceipt}
        onJumpToCalendar={handleJumpToCalendar}
        onOpenReport={handleNavigateReport}
      />

      {/* Critical Status Alert Center */}
      <CriticalStatusBanner
        activeVehicleAlerts={activeAlerts}
        otherVehicleAlerts={otherVehicleAlerts}
        variant="dashboard"
        onAddMaintenance={handleNavigateAdd}
        onEditDates={() => onOpenEditVehicle(activeVehicle)}
        onSelectVehicle={onSelectVehicle}
      />

      {/* Deterministic Countdown Radar Grid */}
      <section aria-label="Bakım ve yasal süre sayaçları" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Bakım &amp; Muayene Radarı</h2>
            <span className="text-xs font-mono text-[#94A3B8]">
              {radar.overallStatus === 'GECIKTI' ? (
                <span className="inline-flex items-center gap-1.5 text-[#EF4444]">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Geciken işlem var
                </span>
              ) : radar.overallStatus === 'YAKLASIYOR' ? (
                <span className="inline-flex items-center gap-1.5 text-[#F59E0B]">
                  <Calendar className="w-3.5 h-3.5" />
                  Yaklaşan tarih / bakım var
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tüm sayaçlar normal
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="open-reminder-center"
              onClick={onOpenReminderModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5 text-[#F5B038]" />
              <span>Bildirim Planı</span>
              {scheduledReminders.length > 0 && (
                <span
                  className={`font-mono tabular-nums text-[11px] font-semibold ${
                    dueWithinThreeDaysCount > 0 ? 'text-[#F5B038]' : 'text-[#94A3B8]'
                  }`}
                >
                  · {scheduledReminders.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={remindersEnabled}
              aria-label="3 Gün Önce Hatırlat — Bakım ve muayene tarihlerinden 3 gün önce tarayıcı bildirimi"
              disabled={requestingNotif}
              onClick={() => void onToggleReminders()}
              className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                remindersEnabled
                  ? 'cockpit-panel-amber text-[#F8FAFC]'
                  : notifPermission === 'denied'
                    ? 'cockpit-panel border-[#EF4444]/35 text-[#94A3B8] hover:border-[#EF4444]/55'
                    : 'cockpit-btn-secondary text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              {remindersEnabled ? (
                <BellRing className="w-3.5 h-3.5 text-[#F5B038] shrink-0" />
              ) : notifPermission === 'denied' ? (
                <BellOff className="w-3.5 h-3.5 text-[#F87171] shrink-0" />
              ) : (
                <Bell className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              )}

              <span>3 Gün Önce Hatırlat</span>

              {remindersEnabled && (
                <span className="text-[10px] font-mono font-semibold text-[#34D399]">Aktif</span>
              )}
              {!remindersEnabled && notifPermission === 'denied' && (
                <span className="text-[10px] font-mono text-[#FCA5A5]">Engelli</span>
              )}

              <span
                aria-hidden="true"
                className={`relative inline-flex h-4.5 w-8 items-center rounded-full transition-colors ${
                  remindersEnabled
                    ? 'bg-gradient-to-r from-[#D97706] to-[#F5B038]'
                    : 'cockpit-switch-off'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                    remindersEnabled ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <CountdownCard item={radar.oil} />
          <CountdownCard item={radar.tuvturk} />
          <CountdownCard item={radar.trafficInsurance} />
          <CountdownCard item={radar.seasonalTire} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4">
            <CountdownCard item={radar.kasko} />
          </div>

          <div className="lg:col-span-8 cockpit-panel rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#FBBF24]" />
                <h3 className="text-sm font-semibold text-[#F8FAFC]">Kritik Parça Ömürleri</h3>
              </div>
              <span className="text-xs text-[#94A3B8]">Son değişim kilometresine göre</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {radar.criticalParts.map((part) => {
                const vis = getStatusVisual(part.status);
                return (
                  <div key={part.id} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#E2E8F0]">{part.name}</span>
                      <span className={`font-mono ${vis.textColor}`}>{vis.label}</span>
                    </div>
                    <div className="h-1.5 w-full cockpit-track rounded-full overflow-hidden">
                      <div
                        className={`h-full ${vis.barColor}`}
                        style={{ width: `${Math.max(4, Math.min(100, part.usedPercent))}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                      {part.lastReplacedKm !== null
                        ? `Son: ${formatKm(part.lastReplacedKm)} · Kalan: ${
                            part.remainingKm !== null && part.remainingKm > 0
                              ? formatKm(part.remainingKm)
                              : 'Kontrol edin'
                          }`
                        : `Kayıt yok (Ömür: ${formatKm(part.intervalKm)})`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Periodic Maintenance, Inspection & Insurance Timeline */}
      <UpcomingCalendarTimelineCard
        vehicle={activeVehicle}
        logs={vehicleLogs}
        precomputedTimeline={timeline ?? undefined}
        onAddMaintenance={handleNavigateAdd}
        onEditDates={() => onOpenEditVehicle(activeVehicle)}
      />

      {/* Smart Periodic Maintenance Forecast */}
      {smartForecast && (
        <SmartForecastCard
          forecast={smartForecast}
          onPlanMaintenance={handleNavigateAdd}
          onUpdateOdometer={openOdoEditor}
        />
      )}

      {/* Monthly Odometer Increase Line Chart */}
      <MonthlyOdometerChart
        vehicle={activeVehicle}
        logs={vehicleLogs}
        onAddMaintenance={handleNavigateAdd}
      />

      {/* Bottom Split: Bakım Analitiği + Recent Maintenance Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <MaintenanceAnalyticsCard
            vehicle={activeVehicle}
            logs={vehicleLogs}
            onAddMaintenance={handleNavigateAdd}
          />
        </div>

        <div className="lg:col-span-5 cockpit-panel rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Son Bakım Kayıtları</h3>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#FBBF24] hover:text-[#FCD34D] cursor-pointer"
            >
              Tümünü Gör
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {vehicleLogs.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <Wrench className="w-6 h-6 text-[#475569] mx-auto" />
              <p className="text-xs text-[#94A3B8]">
                Bu araç için henüz bakım kaydı bulunmuyor.
              </p>
              <button
                type="button"
                onClick={handleNavigateAdd}
                className="px-4 py-2 rounded-lg cockpit-btn-primary text-xs font-semibold cursor-pointer"
              >
                İlk Bakımı Ekle
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {vehicleLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-medium text-[#F8FAFC] truncate">
                      {log.category}
                      {log.fluidSpec ? ` · ${log.fluidSpec}` : ''}
                    </div>
                    <div className="text-xs text-[#94A3B8] truncate">
                      {log.partsReplaced.length > 0
                        ? log.partsReplaced.slice(0, 3).join(', ')
                        : log.notes || 'Detay notu yok'}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#64748B]">
                      <span>{formatDateTr(log.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatKm(log.odometerKm)}</span>
                      {log.receiptUrl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#34D399]">Fiş ✓</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-xs font-semibold text-[#F8FAFC] shrink-0">
                    {log.totalCostTry !== null ? formatTry(log.totalCostTry) : '—'}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleNavigateAdd}
            className="w-full py-2.5 px-4 rounded-lg cockpit-btn-secondary text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B]/60 hover:text-[#FBBF24] cursor-pointer"
          >
            + AI ile Yeni Bakım Kaydı Ekle
          </button>
        </div>
      </section>

      {/* Quick Odometer Update Modal */}
      <ModalShell
        isOpen={odoModalOpen}
        onClose={() => setOdoModalOpen(false)}
        labelledBy="odo-modal-title"
        maxWidthClass="max-w-sm"
      >
        <div className="p-5 sm:p-6 space-y-5">
          <div>
            <h3 id="odo-modal-title" className="text-base font-bold text-[#F8FAFC]">
              Kilometre Güncelle
            </h3>
            <p className="text-xs text-[#94A3B8] mt-1">
              {activeVehicle.year} {activeVehicle.brand} {activeVehicle.model} için güncel sayaç
              değerini girin.
            </p>
          </div>

          <form onSubmit={handleOdoSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="quick-odo-input"
                className="block text-xs font-medium text-[#94A3B8] mb-1.5"
              >
                Yeni Kilometre (km)
              </label>
              <input
                id="quick-odo-input"
                type="number"
                inputMode="numeric"
                required
                min={0}
                max={2_000_000}
                value={odoInput}
                onChange={(e) => setOdoInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg cockpit-input font-mono tabular-nums text-base text-[#F8FAFC]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOdoModalOpen(false)}
                className="px-4 py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] cursor-pointer"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={updatingOdo}
                className="px-4 py-2 rounded-lg cockpit-btn-primary text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {updatingOdo ? 'Güncelleniyor...' : 'Güncelle'}
              </button>
            </div>
          </form>
        </div>
      </ModalShell>
    </div>
  );
}
