import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { toast } from 'sonner';
import { DEMO_USER_ID } from '../data/demoVehicleData';
import { auth, isFirebaseConfigured } from '../services/firebase';

function shouldAutostartDemo(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export interface AuthSessionState {
  firebaseUser: User | null;
  isDemoMode: boolean;
  isInWorkspace: boolean;
  activeUserId: string;
  enterDemo: () => void;
  signOutSession: () => Promise<void>;
}

/**
 * Encapsulates Firebase Auth subscription and local Demo Mode session transitions.
 */
export function useAuthSession(): AuthSessionState {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => shouldAutostartDemo());

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) return;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsDemoMode(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const enterDemo = useCallback(() => {
    setIsDemoMode(true);
    toast.success('Demo Modu başlatıldı. Tüm veriler yerel tarayıcınızda güvenle saklanır.');
  }, []);

  const signOutSession = useCallback(async () => {
    if (firebaseUser && auth) {
      try {
        await signOut(auth);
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
    enterDemo,
    signOutSession,
  };
}
