import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { AlertTriangle, Lock, Mail, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  translateFirebaseAuthError,
} from '../services/firebase';
import { ModalShell } from './ui/ModalShell';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'register';
  onClose: () => void;
  onEnterDemo: () => void;
  onAuthSuccess: () => void;
}

export function AuthModal({
  isOpen,
  initialTab = 'login',
  onClose,
  onEnterDemo,
  onAuthSuccess,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setFormError(null);
  }, [initialTab, isOpen]);

  const cloudAuthUnavailable = !auth || !isFirebaseConfigured;

  const handleGoogleLogin = async () => {
    if (cloudAuthUnavailable || !auth || !googleProvider) {
      const msg =
        'Bulut kimlik doğrulama servisi bu dağıtımda yapılandırılmamış. Yalnızca yerel Demo Modu kullanılabilir.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    setFormError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success('Google hesabınızla başarıyla giriş yapıldı.');
      onAuthSuccess();
      onClose();
    } catch (err) {
      const msg = translateFirebaseAuthError(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = 'Lütfen geçerli bir e-posta adresi girin.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (password.length < 6) {
      const msg = 'Şifreniz en az 6 karakter uzunluğunda olmalıdır.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (tab === 'register' && password !== confirmPassword) {
      const msg = 'Girilen şifreler birbiriyle eşleşmiyor.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (cloudAuthUnavailable || !auth) {
      const msg =
        'Bulut kimlik doğrulama servisi bu dağıtımda yapılandırılmamış. Gerçek hesap oluşturmak için Firebase ortam değişkenleri eklenmelidir.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      if (tab === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-fatal if rate-limited
        }
        toast.success('Hesabınız oluşturuldu! E-posta doğrulama bağlantısını kontrol edin.');
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        toast.success('OtoKarne hesabınıza giriş yapıldı.');
      }
      onAuthSuccess();
      onClose();
    } catch (err) {
      const msg = translateFirebaseAuthError(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} labelledBy="auth-modal-title" maxWidthClass="max-w-md">
      <div className="overflow-y-auto p-5 sm:p-6 space-y-5 sm:space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-lg sm:text-xl font-bold text-[#F8FAFC] tracking-tight">
              {tab === 'login' ? 'OtoKarne Giriş' : 'Ücretsiz Hesap Oluştur'}
            </h2>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
              Tüm bakım geçmişiniz ve servis fişleriniz cihazlarınız arasında güvenle eşlenir.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Giriş penceresini kapat"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="cockpit-well grid grid-cols-2 gap-1 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setFormError(null);
            }}
            className={`py-2 text-sm font-medium rounded-md transition-all cursor-pointer ${
              tab === 'login'
                ? 'bg-gradient-to-b from-[#1E293B] to-[#141D2D] text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setFormError(null);
            }}
            className={`py-2 text-sm font-medium rounded-md transition-all cursor-pointer ${
              tab === 'register'
                ? 'bg-gradient-to-b from-[#1E293B] to-[#141D2D] text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Kayıt Ol
          </button>
        </div>

        {cloudAuthUnavailable && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#FDE68A] leading-relaxed"
          >
            <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
            <span>
              Bulut hesap servisi (Firebase) bu dağıtımda yapılandırılmamış. Gerçek kullanıcı girişi
              devre dışı; aşağıdan yerel tarayıcıda çalışan Demo Modu&apos;nu inceleyebilirsiniz.
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={isLoading || cloudAuthUnavailable}
          onClick={() => void handleGoogleLogin()}
          className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg bg-gradient-to-b from-[#FFFFFF] to-[#E2E8F0] border border-[#CBD5E1]/70 text-[#090C12] text-sm font-semibold shadow-[0_8px_20px_-10px_rgba(15,23,42,0.28)] hover:brightness-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
            />
            <path
              fill="#EA4335"
              d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
            />
          </svg>
          Google ile Devam Et
        </button>

        <div className="flex items-center gap-3 text-xs text-[#64748B]">
          <div className="h-px flex-1 bg-white/[0.08]" />
          <span>veya e-posta ile</span>
          <div className="h-px flex-1 bg-white/[0.08]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#94A3B8]">
              E-posta Adresi
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
                className="cockpit-input w-full pl-9 pr-3 py-2.5 rounded-lg text-sm text-[#F8FAFC] placeholder-[#475569]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#94A3B8]">
              Şifre
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-password"
                type="password"
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="En az 6 karakter"
                className="cockpit-input w-full pl-9 pr-3 py-2.5 rounded-lg text-sm text-[#F8FAFC] placeholder-[#475569]"
              />
            </div>
          </div>

          {tab === 'register' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-password-confirm"
                className="block text-xs font-medium text-[#94A3B8]"
              >
                Şifre Tekrar
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Şifrenizi tekrar girin"
                  className="cockpit-input w-full pl-9 pr-3 py-2.5 rounded-lg text-sm text-[#F8FAFC] placeholder-[#475569]"
                />
              </div>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="text-xs text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg px-3 py-2"
            >
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || cloudAuthUnavailable}
            className="cockpit-btn-primary w-full py-2.5 px-4 rounded-lg text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isLoading
              ? 'İşleniyor...'
              : tab === 'login'
                ? 'E-posta ile Giriş Yap'
                : 'Hesabı Oluştur'}
          </button>
        </form>

        <div className="pt-4 border-t border-white/[0.08] flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              onEnterDemo();
              onClose();
            }}
            className="cockpit-btn-secondary w-full py-2.5 px-3 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
          >
            Hesap Açmadan Demoyu İncele
          </button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B] text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            Bakım geçmişiniz, hatırlatıcılarınız ve A4 satış karneniz her zaman yanınızda.
          </p>
        </div>
      </div>
    </ModalShell>
  );
}
