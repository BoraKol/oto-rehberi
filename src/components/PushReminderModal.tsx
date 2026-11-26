import {
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCircle2,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  DEFAULT_REMINDER_LEAD_DAYS,
  type NotificationPermissionState,
  type ScheduledPushReminder,
} from '../utils/browserNotifications';
import { ModalShell } from './ui/ModalShell';

interface PushReminderModalProps {
  isOpen: boolean;
  remindersEnabled: boolean;
  permission: NotificationPermissionState;
  requestingPermission: boolean;
  reminders: ScheduledPushReminder[];
  sentCount: number;
  onClose: () => void;
  onToggleReminders: () => void;
  onSendTestNotification: () => void;
  onResetSentHistory: () => void;
}

function getPermissionLabel(
  permission: NotificationPermissionState,
  enabled: boolean,
): { text: string; toneClass: string } {
  if (enabled && permission === 'granted') {
    return { text: 'Tarayıcı Bildirimleri Aktif', toneClass: 'text-[#34D399]' };
  }
  if (permission === 'granted') {
    return { text: 'İzin Verildi · Hatırlatıcı Kapalı', toneClass: 'text-[#CBD5E1]' };
  }
  if (permission === 'denied') {
    return { text: 'Tarayıcı Ayarlarından Engelli', toneClass: 'text-[#FCA5A5]' };
  }
  if (permission === 'unsupported') {
    return { text: 'Bu Tarayıcı Desteklemiyor', toneClass: 'text-[#94A3B8]' };
  }
  return { text: 'Tarayıcı İzni Bekleniyor', toneClass: 'text-[#F5B038]' };
}

function getReminderRowVisual(item: ScheduledPushReminder): {
  barClass: string;
  statusText: string;
  statusClass: string;
} {
  if (item.alreadySent) {
    return {
      barClass: 'bg-[#34D399]',
      statusText: 'Bildirim gönderildi',
      statusClass: 'text-[#34D399]',
    };
  }
  if (item.triggerState === 'overdue') {
    return {
      barClass: 'bg-[#EF4444]',
      statusText: `${Math.abs(item.remainingDays)} gün gecikti · Anında bildirilir`,
      statusClass: 'text-[#FCA5A5]',
    };
  }
  if (item.triggerState === 'due-now') {
    const label =
      item.remainingDays === 0
        ? 'Son gün bugün · Bildirim hazır'
        : item.remainingDays === 1
          ? 'Yarın · 3 gün penceresinde'
          : `${item.remainingDays} gün kaldı · 3 gün penceresinde`;
    return {
      barClass: 'bg-[#F5B038]',
      statusText: label,
      statusClass: 'text-[#F5B038]',
    };
  }
  return {
    barClass: 'bg-white/[0.16]',
    statusText: `${item.daysUntilNotify} gün sonra gönderilecek`,
    statusClass: 'text-[#94A3B8]',
  };
}

export function PushReminderModal({
  isOpen,
  remindersEnabled,
  permission,
  requestingPermission,
  reminders,
  sentCount,
  onClose,
  onToggleReminders,
  onSendTestNotification,
  onResetSentHistory,
}: PushReminderModalProps) {
  const permStatus = getPermissionLabel(permission, remindersEnabled);
  const dueOrOverdueCount = reminders.filter(
    (r) => r.triggerState === 'due-now' || r.triggerState === 'overdue',
  ).length;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="push-reminder-modal-title"
      maxWidthClass="max-w-2xl"
      testId="push-reminder-modal"
    >
      {/* Header */}
      <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-white/[0.08] flex items-start justify-between gap-4 shrink-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#F5B038]" />
            <h3 id="push-reminder-modal-title" className="text-base font-bold text-[#F8FAFC]">
              {DEFAULT_REMINDER_LEAD_DAYS} Gün Önce Bildirim Planı
            </h3>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Yaklaşan periyodik bakım, TÜVTÜRK muayene ve mevsimsel lastik tarihlerinden tam{' '}
            <span className="font-mono font-semibold text-[#E2E8F0]">3 gün önce</span> tarayıcı
            bildirimi gönderilir.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Bildirim penceresini kapat"
          className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Control Strip */}
      <div className="px-5 sm:px-6 py-4 bg-[#0A0E17] border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0">
            {remindersEnabled ? (
              <BellRing className="w-4 h-4 text-[#F5B038]" />
            ) : permission === 'denied' ? (
              <BellOff className="w-4 h-4 text-[#F87171]" />
            ) : (
              <Bell className="w-4 h-4 text-[#94A3B8]" />
            )}
          </div>
          <div>
            <div className={`text-xs font-semibold ${permStatus.toneClass}`}>
              {permStatus.text}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5 font-mono tabular-nums">
              {reminders.length} planlı kayıt
              {dueOrOverdueCount > 0 ? ` · ${dueOrOverdueCount} acil / 3 gün içinde` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="send-3day-test-notification"
            onClick={onSendTestNotification}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#E2E8F0] hover:text-[#F5B038] whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Test Bildirimi Gönder
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={remindersEnabled}
            aria-label="3 gün önce tarayıcı bildirimlerini aç veya kapat"
            disabled={requestingPermission}
            onClick={onToggleReminders}
            className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer disabled:opacity-60 ${
              remindersEnabled
                ? 'cockpit-panel-amber text-[#F8FAFC]'
                : permission === 'denied' || permission === 'unsupported'
                  ? 'cockpit-btn-secondary text-[#CBD5E1] hover:text-[#F8FAFC]'
                  : 'cockpit-btn-primary'
            }`}
          >
            <span>
              {remindersEnabled
                ? 'Bildirimler Açık'
                : permission === 'denied'
                  ? 'İzni Tekrar Dene'
                  : 'Bildirimleri Aç'}
            </span>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                remindersEnabled
                  ? 'bg-[#F5B038]'
                  : permission === 'denied' || permission === 'unsupported'
                    ? 'bg-[#1E293B]'
                    : 'bg-[#090C14]/35'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-[#F8FAFC] transition-transform ${
                  remindersEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {permission === 'denied' && (
        <div className="px-5 sm:px-6 py-3 bg-[#EF4444]/[0.06] border-b border-[#EF4444]/20 text-xs text-[#FCA5A5] leading-relaxed shrink-0">
          Tarayıcı ayarlarında bildirim izni engellenmiş görünüyor. Adres çubuğundaki site izinleri
          simgesinden <strong className="font-semibold text-[#F8FAFC]">Bildirimler: İzin Ver</strong>{' '}
          seçeneğini etkinleştirdikten sonra tekrar açabilirsiniz.
        </div>
      )}

      {/* Queue */}
      <div className="px-5 sm:px-6 py-4 overflow-y-auto flex-1 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Garaj Bildirim Kuyruğu
          </h4>
          {sentCount > 0 && (
            <button
              type="button"
              onClick={onResetSentHistory}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Gönderim geçmişini sıfırla ({sentCount})
            </button>
          )}
        </div>

        {reminders.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-white/[0.07] rounded-lg bg-[#0A0E17] px-4">
            <CheckCircle2 className="w-5 h-5 text-[#475569] mx-auto" />
            <p className="text-xs text-[#94A3B8]">
              Planlanmış bakım veya muayene tarihi bulunmuyor. Araç profilinden TÜVTÜRK veya bakım
              bilgisi eklediğinizde burada otomatik listelenir.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07] border border-white/[0.08] rounded-lg bg-[#0A0E17] overflow-hidden">
            {reminders.map((item) => {
              const vis = getReminderRowVisual(item);
              return (
                <div
                  key={item.id}
                  data-testid={`scheduled-reminder-${item.eventKey}`}
                  className="relative px-4 py-3.5 pl-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-3 bottom-3 w-[2.5px] rounded-r ${vis.barClass}`}
                  />

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-[#64748B]">·</span>
                      <span className="text-xs text-[#94A3B8] truncate">{item.vehicleLabel}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`font-medium ${vis.statusClass}`}>{vis.statusText}</span>
                      <span className="text-[#475569]">·</span>
                      <span className="text-[#64748B] truncate">{item.subtitle}</span>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1 font-mono tabular-nums">
                    <div className="text-xs text-[#F5B038] font-semibold">
                      Bildirim: {item.notifyDateLabel}
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">İşlem: {item.dueDateLabel}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.08] flex items-center justify-between gap-4 bg-[#0A0E17]/70 shrink-0">
        <p className="text-[11px] text-[#64748B] leading-relaxed">
          OtoKarne açıkken veya uygulamayı tekrar açtığınızda tarihler otomatik taranır; her işlem
          için aynı tarihte yalnızca bir kez bildirim gönderilir.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] shrink-0 cursor-pointer"
        >
          Kapat
        </button>
      </div>
    </ModalShell>
  );
}
