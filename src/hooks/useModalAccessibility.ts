import { useEffect, useRef } from 'react';

let activeModalLockCount = 0;
let savedBodyOverflow = '';

/**
 * Provides Escape-key dismissal, reference-counted body scroll locking (safe for stacked modals),
 * and automatic focus restoration to the triggering element when the modal closes.
 */
export function useModalAccessibility(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    if (activeModalLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeModalLockCount += 1;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      activeModalLockCount = Math.max(0, activeModalLockCount - 1);
      if (activeModalLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);
}
