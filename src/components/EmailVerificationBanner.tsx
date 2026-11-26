import { MailCheck, RefreshCw, Send } from 'lucide-react';

interface EmailVerificationBannerProps {
  email: string | null | undefined;
  checking: boolean;
  resending: boolean;
  cooldownSeconds: number;
  onRefresh: () => Promise<boolean>;
  onResend: () => Promise<void>;
}

/**
 * In-workspace guard banner shown to email/password users until email_verified == true.
 * Matches Firestore & Storage Security Rules that require verified identity for cloud writes.
 */
export function EmailVerificationBanner({
  email,
  checking,
  resending,
  cooldownSeconds,
  onRefresh,
  onResend,
}: EmailVerificationBannerProps) {
  return (
    <section
      role="status"
      aria-live="polite"
      className="no-print mb-5 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/[0.08] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#FBBF24] shrink-0 mt-0.5">
          <MailCheck className="w-4.5 h-4.5" />
        </div>
        <div className="space-y-1 min-w-0">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            E-posta Doğrulaması Bekleniyor
          </h2>
          <p className="text-xs text-[#CBD5E1] leading-relaxed">
            <span className="font-medium text-[#FDE68A] break-all">
              {email ?? 'Hesabınız'}
            </span>{' '}
            adresine gönderilen doğrulama bağlantısını onaylayın. Güvenliğiniz için buluta araç,
            bakım kaydı ve fatura yükleme işlemleri doğrulama sonrası açılır.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={checking}
          onClick={() => void onRefresh()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg cockpit-btn-primary text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Kontrol Ediliyor...' : 'Doğruladım, Yenile'}
        </button>

        <button
          type="button"
          disabled={resending || cooldownSeconds > 0}
          onClick={() => void onResend()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#E2E8F0] hover:text-[#F8FAFC] whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <Send className="w-3.5 h-3.5 text-[#F5B038]" />
          {resending
            ? 'Gönderiliyor...'
            : cooldownSeconds > 0
              ? `Tekrar Gönder (${cooldownSeconds}sn)`
              : 'Bağlantıyı Tekrar Gönder'}
        </button>
      </div>
    </section>
  );
}
