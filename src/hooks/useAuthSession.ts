import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { toast } from 'sonner';
import { DEMO_USER_ID } from '../data/demoVehicleData';
import { auth, isFirebaseConfigured, translateFirebaseAuthError } from '../services/firebase';

const RESEND_COOLDOWN_SECONDS = 60;
const AUTO_RELOAD_MIN_INTERVAL_MS = 5_000;

function shouldAutostartDemo(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export interface AuthSessionState {
  firebaseUser: User | null;
  isDemoMode: boolean;
  isInWorkspace: boolean;
  activeUserId: string;
  isEmailVerified: boolean;
  needsEmailVerification: boolean;
  resendingVerification: boolean;
  checkingVerification: boolean;
  resendCooldownSeconds: number;
  enterDemo: () => void;
  signOutSession: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: (silent?: boolean) => Promise<boolean>;
}

/**
 * Encapsulates Firebase Auth subscription, email-verification token refresh,
 * and local Demo Mode session transitions.
 */
export function useAuthSession(): AuthSessionState {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => shouldAutostartDemo());
  const [resendingVerification, setResendingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  const lastAutoCheckRef = useRef<number>(0);

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) return;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      if (user) {
        setIsDemoMode(false);
      } else {
        setResendCooldownSeconds(0);
      }
    });

    return () => unsubscribe();
  }, []);

  // Cleanly tick down resend cooldown timer without leaking intervals
  useEffect(() => {
    if (resendCooldownSeconds <= 0) return;
    const timerId = window.setInterval(() => {
      setResendCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [resendCooldownSeconds]);

  const needsEmailVerification = Boolean(firebaseUser) && !emailVerified;

  const refreshVerificationStatus = useCallback(
    async (silent = false): Promise<boolean> => {
      const currentUser = auth?.currentUser ?? firebaseUser;
      if (!currentUser) return false;

      setCheckingVerification(true);
      try {
        await reload(currentUser);
        const verified = Boolean(currentUser.emailVerified);
        if (verified) {
          // Force JWT refresh so Firestore & Storage Security Rules immediately observe email_verified == true
          await currentUser.getIdToken(true);
          setEmailVerified(true);
          toast.success('E-posta adresiniz doğrulandı! Artık araç ve bakım kaydı ekleyebilirsiniz.');
          return true;
        }
        setEmailVerified(false);
        if (!silent) {
          toast.info(
            'E-posta doğrulaması henüz tamamlanmamış görünüyor. Gelen kutunuzu ve spam klasörünü kontrol edin.',
          );
        }
        return false;
      } catch (err) {
        if (!silent) {
          toast.error(translateFirebaseAuthError(err));
        }
        return false;
      } finally {
        setCheckingVerification(false);
      }
    },
    [firebaseUser],
  );

  // Auto-check verification when returning from inbox tab while unverified
  useEffect(() => {
    if (!needsEmailVerification) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastAutoCheckRef.current < AUTO_RELOAD_MIN_INTERVAL_MS) return;
      lastAutoCheckRef.current = now;
      void refreshVerificationStatus(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [needsEmailVerification, refreshVerificationStatus]);

  const resendVerificationEmail = useCallback(async () => {
    const currentUser = auth?.currentUser ?? firebaseUser;
    if (!currentUser || resendingVerification || resendCooldownSeconds > 0) return;

    setResendingVerification(true);
    try {
      await sendEmailVerification(currentUser);
      setResendCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      toast.success('Doğrulama bağlantısı e-posta adresinize tekrar gönderildi.');
    } catch (err) {
      toast.error(translateFirebaseAuthError(err));
    } finally {
      setResendingVerification(false);
    }
  }, [firebaseUser, resendingVerification, resendCooldownSeconds]);

  const enterDemo = useCallback(() => {
    setIsDemoMode(true);
    toast.success('Demo Modu başlatıldı. Tüm veriler yerel tarayıcınızda güvenle saklanır.');
  }, []);

  const signOutSession = useCallback(async () => {
    if (firebaseUser && auth) {
      try {
        await signOut(auth);
        setEmailVerified(false);
        setResendCooldownSeconds(0);
        toast.success('Hesabınızdan güvenle çıkış yapıldı.');
      } catch {
        toast.error('Çıkış yapılırken bir hata oluştu.');
      }
      return;
    }

    if (isDemoMode) {
      setIsDemoMode(false);
      toast.info('Demo Modundan çıkıldı.');
    }
  }, [firebaseUser, isDemoMode]);

  return {
    firebaseUser,
    isDemoMode,
    isInWorkspace: Boolean(firebaseUser) || isDemoMode,
    activeUserId: firebaseUser?.uid ?? DEMO_USER_ID,
    isEmailVerified: isDemoMode || emailVerified,
    needsEmailVerification,
    resendingVerification,
    checkingVerification,
    resendCooldownSeconds,
    enterDemo,
    signOutSession,
    resendVerificationEmail,
    refreshVerificationStatus,
  };
}
