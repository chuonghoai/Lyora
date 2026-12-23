import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { PostOwnerWarning } from '@/features/posts';
import { ROUTES } from '@/routes/paths';

const FlagMiniIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 21V4m0 0h11l-1.5 4L15 12H4" />
  </svg>
);

export interface OwnerWarningBadgeProps {
  warning: PostOwnerWarning;
  className?: string;
}

/**
 * Cờ "Bị cảnh cáo" trên bài viết của chính mình (backend chỉ trả ownerWarning cho tác giả).
 * Bấm để mở màn hình "Cảnh cáo vi phạm" và xem lý do chi tiết.
 */
export const OwnerWarningBadge: React.FC<OwnerWarningBadgeProps> = ({ warning, className = '' }) => {
  const navigate = useNavigate();
  const label = warning.action === 'HIDE_POST' ? 'Bị ẩn do vi phạm' : 'Bị cảnh cáo';
  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        navigate(`${ROUTES.CLIENT.WARNINGS}?id=${encodeURIComponent(warning.id)}`);
      }}
      title={`Chỉ bạn nhìn thấy nhãn này. Lý do: ${warning.note}`}
      aria-label={`${label}. Chỉ bạn nhìn thấy. Nhấn để xem chi tiết cảnh cáo`}
      className={`relative inline-flex items-center gap-1 rounded-full border border-warning/50 bg-warning/10 px-2.5 py-0.5 text-xs font-semibold text-warning cursor-pointer transition-colors hover:bg-warning hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning/40 ${className}`}
    >
      <FlagMiniIcon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
      {!warning.isRead && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-error ring-2 ring-card"
        />
      )}
    </button>
  );
};
