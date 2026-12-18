import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChangePasswordForm } from './ChangePasswordForm';
import { SessionManagementPanel } from './SessionManagementPanel';

export type AccountSecurityTab = 'password' | 'sessions';

export interface AccountSecurityModalProps {
  isOpen: boolean;
  initialTab?: AccountSecurityTab;
  onClose: () => void;
}

const TABS: Array<{ id: AccountSecurityTab; label: string }> = [
  { id: 'password', label: 'Đổi mật khẩu' },
  { id: 'sessions', label: 'Phiên đăng nhập' },
];

export const AccountSecurityModal: React.FC<AccountSecurityModalProps> = ({
  isOpen,
  initialTab = 'password',
  onClose,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<AccountSecurityTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const openDialogs = document.querySelectorAll('[role="dialog"]');
      if (openDialogs.length > 0 && openDialogs[openDialogs.length - 1] !== dialogRef.current) {
        return;
      }
      onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-3 sm:p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-border bg-card shadow-md flex flex-col overflow-hidden"
      >
        <header className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-foreground">
              Bảo mật tài khoản
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Quản lý mật khẩu và kiểm soát các thiết bị đang đăng nhập.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ bảo mật tài khoản"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-muted hover:text-foreground hover:bg-border/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div
          role="tablist"
          aria-label="Tùy chọn bảo mật tài khoản"
          className="shrink-0 flex items-center gap-1 px-5 pt-3 border-b border-border bg-card"
        >
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-t-lg ${
                  isSelected
                    ? 'text-primary font-semibold'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                {tab.label}
                {isSelected && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {activeTab === 'password' ? (
            <ChangePasswordForm />
          ) : (
            <SessionManagementPanel enabled={isOpen && activeTab === 'sessions'} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
