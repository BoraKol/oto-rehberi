import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText,
  Gauge,
  History,
  LogIn,
  LogOut,
  PlusCircle,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { BrandMark } from './components/ui/BrandMark';
import { ThemeSwitcher } from './components/ui/ThemeSwitcher';
import { useAuthSession } from './hooks/useAuthSession';
import { useGarageData } from './hooks/useGarageData';
import { usePushReminders } from './hooks/usePushReminders';
import { useTheme } from './hooks/useTheme';
import type { AppTab, MaintenanceLog, MaintenanceLogInput, Vehicle } from './types/vehicle';

// Route & modal-level code splitting for faster initial load and smaller vendor chunks
const LandingPage = lazy(() =>
  import('./components/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const Dashboard = lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard })),
);
const AddMaintenance = lazy(() =>
  import('./components/AddMaintenance').then((m) => ({ default: m.AddMaintenance })),
);
const MaintenanceHistory = lazy(() =>
  import('./components/MaintenanceHistory').then((m) => ({ default: m.MaintenanceHistory })),
);
const ResaleReportA4 = lazy(() =>
  import('./components/ResaleReportA4').then((m) => ({ default: m.ResaleReportA4 })),
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal })),
);
const VehicleModal = lazy(() =>
  import('./components/VehicleModal').then((m) => ({ default: m.VehicleModal })),
);
const PushReminderModal = lazy(() =>
  import('./components/PushReminderModal').then((m) => ({ default: m.PushReminderModal })),
);
const EmailVerificationBanner = lazy(() =>
  import('./components/EmailVerificationBanner').then((m) => ({
    default: m.EmailVerificationBanner,
  })),
);

const NAV_ITEMS: ReadonlyArray<{
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: typeof Gauge;
}> = [
  { id: 'dashboard', label: 'Garaj', mobileLabel: 'Garaj', icon: Gauge },
  { id: 'add', label: 'Bakım Ekle', mobileLabel: 'Ekle', icon: PlusCircle },
  { id: 'history', label: 'Kayıtlar', mobileLabel: 'Kayıtlar', icon: History },
  { id: 'report', label: 'A4 PDF Rapor', mobileLabel: 'Rapor', icon: FileText },
];

function WorkspaceFallback() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 py-8" aria-busy="true">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="h-32 rounded-xl cockpit-panel animate-pulse" />
      ))}
    </div>
  );
}

export default function App() {
  const { themeDef } = useTheme();
  const session = useAuthSession();
  const garage = useGarageData({
    firebaseUserId: session.firebaseUser?.uid ?? null,
    isDemoMode: session.isDemoMode,
    isEmailVerified: session.isEmailVerified,
  });

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editingLog, setEditingLog] = useState<MaintenanceLog | null>(null);
  const [focusReceiptOnAdd, setFocusReceiptOnAdd] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);

  const openReminderModal = useCallback(() => setReminderModalOpen(true), []);

  const reminders = usePushReminders({
    userId: session.activeUserId,
    isInWorkspace: session.isInWorkspace,
    vehicles: garage.vehicles,
    logs: garage.logs,
    onOpenReminderModal: openReminderModal,
  });

  // One-time non-intrusive toast alert when entering workspace or switching to a vehicle with critical deadlines
  const notifiedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!session.isInWorkspace || !garage.activeVehicle) {
      notifiedKeyRef.current = '';
      return;
    }
    const alerts = garage.garageCritical.alertsByVehicleId[garage.activeVehicle.id] ?? [];
    if (alerts.length === 0) return;

    const topAlert = alerts[0];
    const notifyKey = `${garage.activeVehicle.id}:${topAlert.id}:${topAlert.severity}`;
    if (notifiedKeyRef.current === notifyKey) return;
    notifiedKeyRef.current = notifyKey;

    const vehicleName = `${garage.activeVehicle.year} ${garage.activeVehicle.brand} ${garage.activeVehicle.model}`;
    if (topAlert.severity === 'GECIKTI') {
      toast.error(`${topAlert.title} — ${topAlert.summary}`, {
        description: `${vehicleName} için ${alerts.length} öncelikli işlem bekliyor.`,
        action: {
          label: 'Kayıtları Gör',
          onClick: () => setActiveTab('history'),
        },
      });
    } else {
      toast.warning(`${topAlert.title} — ${topAlert.summary}`, {
        description: `${vehicleName} için ${alerts.length} yaklaşan işlem var.`,
        action: {
          label: 'İncele',
          onClick: () => setActiveTab('dashboard'),
        },
      });
    }
  }, [session.isInWorkspace, garage.activeVehicle, garage.garageCritical.alertsByVehicleId]);

  const handleOpenAuth = useCallback((tab: 'login' | 'register') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const handleEnterDemo = useCallback(() => {
    session.enterDemo();
    setActiveTab('dashboard');
  }, [session]);

  const handleSignOut = useCallback(async () => {
    await session.signOutSession();
    setActiveTab('dashboard');
    setEditingLog(null);
  }, [session]);

  const handleSelectTab = useCallback((tab: AppTab) => {
    if (tab !== 'add') {
      setEditingLog(null);
      setFocusReceiptOnAdd(false);
    }
    setActiveTab(tab);
  }, []);

  const handleSaveLog = useCallback(
    async (input: MaintenanceLogInput, editingLogId?: string) => {
      await garage.saveLog(input, editingLogId);
      setEditingLog(null);
      setActiveTab('history');
    },
    [garage],
  );

  const handleOpenAddVehicle = useCallback(() => {
    setEditingVehicle(null);
    setVehicleModalOpen(true);
  }, []);

  const handleOpenEditVehicle = useCallback((vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setVehicleModalOpen(true);
  }, []);

  const handleQuickAddReceipt = useCallback(() => {
    setEditingLog(null);
    setFocusReceiptOnAdd(true);
    setActiveTab('add');
  }, []);

  return (
    <>
      <Toaster
        position="bottom-right"
        theme={themeDef.colorScheme}
        closeButton
        visibleToasts={3}
        offset={20}
        gap={10}
        toastOptions={{
          duration: 4200,
          classNames: {
            toast: 'otokarne-toast rounded-xl font-sans text-xs',
            title: 'text-[#F8FAFC] font-semibold text-xs',
            description: 'text-[#94A3B8] text-[11px] leading-relaxed',
            actionButton:
              '!bg-white/[0.1] !text-[#F8FAFC] hover:!bg-white/[0.16] !border !border-white/[0.12] !rounded-md !text-[11px] !font-medium !px-2.5 !py-1',
            closeButton:
              '!bg-[#0E131D] !border-white/[0.14] !text-[#94A3B8] hover:!text-[#F8FAFC]',
          },
        }}
      />

      {!session.isInWorkspace ? (
        <Suspense
          fallback={
            <div className="min-h-dvh cockpit-canvas flex items-center justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-[#F5B038]/30 border-t-[#F5B038] animate-spin" />
            </div>
          }
        >
          <LandingPage onOpenAuth={handleOpenAuth} onEnterDemo={handleEnterDemo} />
        </Suspense>
      ) : (
        <div className="min-h-dvh cockpit-canvas text-[#F8FAFC] flex flex-col">
          {/* Top Navigation Bar */}
          <header className="no-print sticky top-0 z-30 cockpit-topbar safe-top">
            <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-3 sm:gap-6">
              <button
                type="button"
                onClick={() => handleSelectTab('dashboard')}
                className="cursor-pointer group"
                aria-label="Garaj ana sayfasına dön"
              >
                <BrandMark size="sm" />
              </button>

              {/* Desktop Workspace Tabs */}
              <nav
                aria-label="Uygulama sekmeleri"
                className="hidden md:flex items-center gap-1 cockpit-well p-1 rounded-lg"
              >
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer border ${
                        active
                          ? 'bg-white/[0.09] border-white/[0.12] text-[#F8FAFC] shadow-xs'
                          : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-white/[0.03]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F5B038]' : ''}`} />
                      <span>{item.label}</span>
                      {item.id === 'dashboard' && garage.garageCritical.allAlerts.length > 0 && (
                        <span
                          aria-label={`${garage.garageCritical.allAlerts.length} kritik uyarı`}
                          className={`ml-0.5 font-mono tabular-nums text-[10px] font-semibold ${
                            garage.garageCritical.overdueCount > 0
                              ? 'text-[#F87171]'
                              : 'text-[#F5B038]'
                          }`}
                        >
                          · {garage.garageCritical.allAlerts.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Session & Theme Controls */}
              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                <ThemeSwitcher />
                {session.isDemoMode ? (
                  <>
                    <span className="hidden sm:inline text-xs font-mono text-[#FBBF24] whitespace-nowrap">
                      Demo Modu
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenAuth('login')}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B]/50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Giriş Yap
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      aria-label="Demo modundan çık"
                      className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline text-xs text-[#94A3B8] max-w-[180px] truncate">
                      {session.firebaseUser?.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Çıkış Yap
                    </button>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Main Workspace Viewport (extra bottom clearance on mobile for fixed bottom nav) */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 pb-24 md:py-6">
            {session.needsEmailVerification && (
              <Suspense fallback={null}>
                <EmailVerificationBanner
                  email={session.firebaseUser?.email}
                  checking={session.checkingVerification}
                  resending={session.resendingVerification}
                  cooldownSeconds={session.resendCooldownSeconds}
                  onRefresh={session.refreshVerificationStatus}
                  onResend={session.resendVerificationEmail}
                />
              </Suspense>
            )}
            {garage.dataLoading ? (
              <WorkspaceFallback />
            ) : (
              <Suspense fallback={<WorkspaceFallback />}>
                <div key={activeTab} className="otokarne-fade-in">
                  {activeTab === 'dashboard' && (
                    <Dashboard
                      vehicles={garage.vehicles}
                      activeVehicle={garage.activeVehicle}
                      logs={garage.logs}
                      garageCritical={garage.garageCritical}
                      isDemoMode={session.isDemoMode}
                      remindersEnabled={reminders.remindersEnabled}
                      notifPermission={reminders.notifPermission}
                      requestingNotif={reminders.requestingNotif}
                      scheduledReminders={reminders.scheduledReminders}
                      onToggleReminders={reminders.toggleReminders}
                      onOpenReminderModal={openReminderModal}
                      onQuickAddReceipt={handleQuickAddReceipt}
                      onSelectVehicle={garage.setActiveVehicleId}
                      onUpdateOdometer={garage.updateOdometer}
                      onOpenAddVehicle={handleOpenAddVehicle}
                      onOpenEditVehicle={handleOpenEditVehicle}
                      onLoadSampleData={garage.loadSampleData}
                      onNavigate={handleSelectTab}
                    />
                  )}

                  {activeTab === 'add' && (
                    <AddMaintenance
                      activeVehicle={garage.activeVehicle}
                      editingLog={editingLog}
                      userId={session.activeUserId}
                      isDemoMode={session.isDemoMode}
                      autoFocusReceipt={focusReceiptOnAdd}
                      onReceiptFocusHandled={() => setFocusReceiptOnAdd(false)}
                      onSaveLog={handleSaveLog}
                      onCancelEdit={() => {
                        setEditingLog(null);
                        setFocusReceiptOnAdd(false);
                        setActiveTab('history');
                      }}
                    />
                  )}

                  {activeTab === 'history' && (
                    <MaintenanceHistory
                      activeVehicle={garage.activeVehicle}
                      logs={garage.logs}
                      onEditLog={(log) => {
                        setEditingLog(log);
                        setActiveTab('add');
                      }}
                      onDeleteLog={garage.deleteLog}
                      onNavigateAdd={() => {
                        setEditingLog(null);
                        setActiveTab('add');
                      }}
                      onEditVehicle={handleOpenEditVehicle}
                    />
                  )}

                  {activeTab === 'report' && (
                    <ResaleReportA4 activeVehicle={garage.activeVehicle} logs={garage.logs} />
                  )}
                </div>
              </Suspense>
            )}
          </main>

          {/* Mobile Native-Style Bottom Navigation Dock */}
          <nav
            aria-label="Mobil uygulama sekmeleri"
            className="no-print md:hidden fixed inset-x-0 bottom-0 z-30 cockpit-bottombar safe-bottom px-2 pt-1.5"
          >
            <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const showAlertBadge =
                  item.id === 'dashboard' && garage.garageCritical.allAlerts.length > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F5B038]/14 text-[#F5B038]'
                        : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    <span className="relative">
                      <Icon className="w-4.5 h-4.5" />
                      {showAlertBadge && (
                        <span
                          aria-label={`${garage.garageCritical.allAlerts.length} kritik uyarı`}
                          className={`absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center text-[#090C12] ${
                            garage.garageCritical.overdueCount > 0
                              ? 'bg-[#F87171]'
                              : 'bg-[#F5B038]'
                          }`}
                        >
                          {garage.garageCritical.allAlerts.length}
                        </span>
                      )}
                    </span>
                    <span className="leading-none truncate max-w-full">{item.mobileLabel}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Lazy-loaded Modals — only mounted when opened */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            initialTab={authModalTab}
            onClose={() => setAuthModalOpen(false)}
            onEnterDemo={handleEnterDemo}
            onAuthSuccess={() => setActiveTab('dashboard')}
          />
        </Suspense>
      )}

      {vehicleModalOpen && (
        <Suspense fallback={null}>
          <VehicleModal
            isOpen={vehicleModalOpen}
            editingVehicle={editingVehicle}
            onClose={() => {
              setVehicleModalOpen(false);
              setEditingVehicle(null);
            }}
            onSave={garage.saveVehicle}
            onDelete={garage.deleteVehicle}
          />
        </Suspense>
      )}

      {reminderModalOpen && (
        <Suspense fallback={null}>
          <PushReminderModal
            isOpen={reminderModalOpen}
            remindersEnabled={reminders.remindersEnabled}
            permission={reminders.notifPermission}
            requestingPermission={reminders.requestingNotif}
            reminders={reminders.scheduledReminders}
            sentCount={reminders.sentCount}
            onClose={() => setReminderModalOpen(false)}
            onToggleReminders={reminders.toggleReminders}
            onSendTestNotification={reminders.sendTestReminder}
            onResetSentHistory={reminders.resetSentHistory}
          />
        </Suspense>
      )}
    </>
  );
}
