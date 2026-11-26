import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  labelledBy: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  panelClassName?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Accessible, mobile-responsive Portal modal shell.
 * Handles Escape key, backdrop clicks, safe dynamic viewport heights (90dvh), and body scroll locking.
 */
export function ModalShell({
  isOpen,
  onClose,
  labelledBy,
  maxWidthClass = 'max-w-md',
  zIndexClass = 'z-50',
  panelClassName = '',
  testId,
  children,
}: ModalShellProps) {
  useModalAccessibility(isOpen, onClose);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className={`no-print otokarne-modal-backdrop fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-[#04070D]/80 backdrop-blur-sm p-2 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid={testId}
        className={`otokarne-modal-panel cockpit-modal w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-xl overflow-hidden flex flex-col ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
