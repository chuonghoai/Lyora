import React from 'react';
import { LoadingSpinner } from '@/core';

export interface AdminTableTransitionOverlayProps {
  label: string;
}

const POST_SKELETON_ROWS = [
  { titleWidth: 'w-56', subWidth: 'w-40', authorWidth: 'w-28', emailWidth: 'w-36' },
  { titleWidth: 'w-64', subWidth: 'w-48', authorWidth: 'w-32', emailWidth: 'w-40' },
  { titleWidth: 'w-48', subWidth: 'w-36', authorWidth: 'w-24', emailWidth: 'w-32' },
  { titleWidth: 'w-60', subWidth: 'w-44', authorWidth: 'w-28', emailWidth: 'w-36' },
  { titleWidth: 'w-52', subWidth: 'w-40', authorWidth: 'w-32', emailWidth: 'w-36' },
  { titleWidth: 'w-64', subWidth: 'w-44', authorWidth: 'w-24', emailWidth: 'w-40' },
] as const;

const HASHTAG_SKELETON_ROWS = [
  { tagWidth: 'w-28', featured: true, noteWidth: 'w-48', noteSubWidth: 'w-28' },
  { tagWidth: 'w-36', featured: false, noteWidth: 'w-32', noteSubWidth: '' },
  { tagWidth: 'w-24', featured: true, noteWidth: 'w-52', noteSubWidth: 'w-32' },
  { tagWidth: 'w-32', featured: false, noteWidth: 'w-10', noteSubWidth: '' },
  { tagWidth: 'w-40', featured: false, noteWidth: 'w-44', noteSubWidth: 'w-24' },
  { tagWidth: 'w-28', featured: true, noteWidth: 'w-36', noteSubWidth: '' },
] as const;

export const AdminTableTransitionOverlay: React.FC<
  AdminTableTransitionOverlayProps
> = ({ label }) => {
  return (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 z-20 h-0.5 bg-secondary overflow-hidden"
      >
        <div className="h-full w-1/3 rounded-full bg-primary animate-indeterminate-bar" />
      </div>
      <div
        role="status"
        aria-live="polite"
        className="absolute inset-x-0 top-14 z-20 flex justify-center pointer-events-none px-4"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-sm">
          <LoadingSpinner size="sm" />
          <span>{label}</span>
        </div>
      </div>
    </>
  );
};

export const AdminPostsStatsSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      aria-label="Đang tải thống kê bài viết"
      className="relative overflow-hidden rounded-xl border border-border bg-card"
    >
      <div
        aria-hidden="true"
        className="h-0.5 w-full bg-secondary overflow-hidden"
      >
        <div className="h-full w-1/3 rounded-full bg-primary animate-indeterminate-bar" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
        {/* KPI 1 */}
        <div className="p-5 space-y-2.5 animate-pulse">
          <div className="h-3.5 w-24 rounded bg-secondary/50" />
          <div className="h-8 w-20 rounded bg-secondary/60" />
          <div className="h-1.5 w-full rounded-full bg-border/80" />
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <div className="h-3 w-16 rounded bg-border/70" />
            <div className="h-3 w-14 rounded bg-border/70" />
            <div className="h-3 w-14 rounded bg-border/70" />
          </div>
        </div>

        {/* KPI 2 */}
        <div className="p-5 space-y-2.5 animate-pulse">
          <div className="h-3.5 w-28 rounded bg-secondary/50" />
          <div className="flex items-baseline gap-2">
            <div className="h-8 w-20 rounded bg-secondary/60" />
            <div className="h-5 w-11 rounded-md bg-secondary/50" />
          </div>
          <div className="h-3 w-40 rounded bg-border/70" />
        </div>

        {/* KPI 3 */}
        <div className="p-5 space-y-2.5 sm:border-t xl:border-t-0 border-border animate-pulse">
          <div className="h-3.5 w-16 rounded bg-secondary/50" />
          <div className="h-8 w-16 rounded bg-secondary/60" />
          <div className="h-3 w-36 rounded bg-border/70" />
        </div>

        {/* KPI 4 */}
        <div className="p-5 space-y-2.5 sm:border-t xl:border-t-0 border-border animate-pulse">
          <div className="h-3.5 w-32 rounded bg-secondary/50" />
          <div className="h-8 w-20 rounded bg-secondary/60" />
          <div className="h-3 w-44 rounded bg-border/70" />
        </div>
      </div>

      <span className="sr-only">Đang tải thống kê bài viết...</span>
    </div>
  );
};

export const AdminPostsTableSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      aria-label="Đang tải danh sách bài viết"
      className="flex flex-col"
    >
      <div
        aria-hidden="true"
        className="h-0.5 w-full bg-secondary overflow-hidden"
      >
        <div className="h-full w-1/3 rounded-full bg-primary animate-indeterminate-bar" />
      </div>

      <div className="px-5 py-3 border-b border-border bg-background/60 flex items-center gap-2 text-xs font-medium text-muted">
        <LoadingSpinner size="sm" />
        <span>Đang tải danh sách bài viết...</span>
      </div>

      {/* Desktop Skeleton Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead className="bg-background/60">
            <tr>
              <th
                scope="col"
                className="border-b border-border py-3 px-4 text-xs font-medium text-muted min-w-[260px]"
              >
                Bài viết
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted min-w-[170px]"
              >
                Tác giả
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted whitespace-nowrap"
              >
                Phạm vi
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted whitespace-nowrap"
              >
                Trạng thái
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted text-right whitespace-nowrap"
              >
                Tương tác
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted text-right whitespace-nowrap"
              >
                Thời gian đăng
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-4 text-xs font-medium text-muted text-right whitespace-nowrap"
              >
                Thao tác
              </th>
            </tr>
          </thead>

          <tbody>
            {POST_SKELETON_ROWS.map((row, idx) => (
              <tr key={idx} className="animate-pulse">
                <td className="border-b border-border py-3.5 px-4 align-top">
                  <div className="flex items-start gap-3">
                    <div className="h-11 w-11 shrink-0 rounded-lg bg-secondary/50" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div
                        className={`h-3.5 max-w-full rounded bg-secondary/60 ${row.titleWidth}`}
                      />
                      <div
                        className={`h-3 max-w-full rounded bg-border/80 ${row.subWidth}`}
                      />
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <div className="h-4 w-16 rounded bg-border/70" />
                        <div className="h-4 w-14 rounded bg-border/70" />
                      </div>
                    </div>
                  </div>
                </td>

                <td className="border-b border-border py-3.5 px-3 align-top">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 shrink-0 rounded-full bg-secondary/50" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div
                        className={`h-3.5 rounded bg-secondary/60 ${row.authorWidth}`}
                      />
                      <div
                        className={`h-3 rounded bg-border/70 ${row.emailWidth}`}
                      />
                    </div>
                  </div>
                </td>

                <td className="border-b border-border py-3.5 px-3 align-top">
                  <div className="h-5 w-20 rounded-full bg-border/70" />
                </td>

                <td className="border-b border-border py-3.5 px-3 align-top">
                  <div className="h-5 w-24 rounded-full bg-secondary/50" />
                </td>

                <td className="border-b border-border py-3.5 px-3 align-top">
                  <div className="space-y-1.5">
                    <div className="ml-auto h-3.5 w-16 rounded bg-border/80" />
                    <div className="ml-auto h-3 w-20 rounded bg-border/70" />
                  </div>
                </td>

                <td className="border-b border-border py-3.5 px-3 align-top">
                  <div className="ml-auto h-3.5 w-24 rounded bg-border/70" />
                </td>

                <td className="border-b border-border py-3.5 px-4 align-top">
                  <div className="flex items-center justify-end gap-1.5">
                    <div className="h-8 w-16 rounded-lg bg-border/70" />
                    <div className="h-8 w-14 rounded-lg bg-border/70" />
                    <div className="h-8 w-8 rounded-lg bg-border/70" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Skeleton Cards */}
      <div className="md:hidden divide-y divide-border">
        {POST_SKELETON_ROWS.slice(0, 4).map((_, idx) => (
          <div key={idx} className="p-4 space-y-3 animate-pulse">
            <div className="flex items-start gap-3 pb-3 border-b border-dashed border-border">
              <div className="h-11 w-11 shrink-0 rounded-lg bg-secondary/50" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-4/5 rounded bg-secondary/60" />
                <div className="h-3 w-3/5 rounded bg-border/80" />
                <div className="flex items-center gap-1.5">
                  <div className="h-4 w-16 rounded bg-border/70" />
                  <div className="h-4 w-14 rounded bg-border/70" />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="h-3 w-14 rounded bg-border/70" />
                <div className="h-3.5 w-32 rounded bg-secondary/50" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="h-3 w-14 rounded bg-border/70" />
                <div className="h-5 w-20 rounded-full bg-border/70" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="h-3 w-16 rounded bg-border/70" />
                <div className="h-5 w-24 rounded-full bg-secondary/50" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="h-3 w-16 rounded bg-border/70" />
                <div className="h-3.5 w-28 rounded bg-border/80" />
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-border">
              <div className="h-9 w-20 rounded-lg bg-border/70" />
              <div className="h-9 w-16 rounded-lg bg-border/70" />
              <div className="h-9 w-9 rounded-lg bg-border/70" />
            </div>
          </div>
        ))}
      </div>

      {/* Pagination Footer Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border px-5 py-3.5 bg-card animate-pulse">
        <div className="h-3.5 w-48 rounded bg-border/80" />
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 rounded-lg bg-border/70" />
          <div className="h-3.5 w-16 rounded bg-border/70" />
          <div className="h-8 w-24 rounded-lg bg-border/70" />
        </div>
      </div>

      <span className="sr-only">Đang tải danh sách bài viết...</span>
    </div>
  );
};

export const AdminHashtagsTableSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      aria-label="Đang tải danh sách hashtag"
      className="flex flex-col"
    >
      <div
        aria-hidden="true"
        className="h-0.5 w-full bg-secondary overflow-hidden"
      >
        <div className="h-full w-1/3 rounded-full bg-primary animate-indeterminate-bar" />
      </div>

      <div className="px-5 py-3 border-b border-border bg-background/60 flex items-center gap-2 text-xs font-medium text-muted">
        <LoadingSpinner size="sm" />
        <span>Đang tải danh sách hashtag...</span>
      </div>

      {/* Desktop Skeleton Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-background/60">
            <tr>
              <th
                scope="col"
                className="border-b border-border py-3 px-4 text-xs font-medium text-muted whitespace-nowrap"
              >
                Hashtag
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted whitespace-nowrap"
              >
                Trạng thái
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted text-right whitespace-nowrap"
              >
                Số bài viết
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-3 text-xs font-medium text-muted whitespace-nowrap"
              >
                Ghi chú kiểm duyệt
              </th>
              <th
                scope="col"
                className="border-b border-border py-3 px-4 text-xs font-medium text-muted text-right whitespace-nowrap"
              >
                Thao tác
              </th>
            </tr>
          </thead>

          <tbody>
            {HASHTAG_SKELETON_ROWS.map((row, idx) => (
              <tr key={idx} className="animate-pulse">
                <td className="border-b border-border py-3.5 px-4 align-middle">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div
                        className={`h-4 rounded bg-secondary/60 ${row.tagWidth}`}
                      />
                      {row.featured && (
                        <div className="h-4 w-14 rounded-full bg-secondary/50" />
                      )}
                    </div>
                    <div className="h-3 w-24 rounded bg-border/70" />
                  </div>
                </td>

                <td className="border-b border-border py-3.5 px-3 align-middle">
                  <div className="h-5 w-28 rounded-full bg-secondary/50" />
                </td>

                <td className="border-b border-border py-3.5 px-3 align-middle text-right">
                  <div className="space-y-1.5">
                    <div className="ml-auto h-4 w-12 rounded bg-secondary/60" />
                    <div className="ml-auto h-3 w-32 rounded bg-border/70" />
                  </div>
                </td>

                <td className="border-b border-border py-3.5 px-3 align-middle">
                  <div className="space-y-1.5">
                    <div
                      className={`h-3.5 rounded bg-border/80 ${row.noteWidth}`}
                    />
                    {row.noteSubWidth && (
                      <div
                        className={`h-3 rounded bg-border/70 ${row.noteSubWidth}`}
                      />
                    )}
                  </div>
                </td>

                <td className="border-b border-border py-3.5 px-4 align-middle text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <div className="h-8 w-24 rounded-lg bg-border/70" />
                    <div className="h-8 w-16 rounded-lg bg-secondary/50" />
                    <div className="h-8 w-20 rounded-lg bg-border/70" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Skeleton Cards */}
      <div className="md:hidden divide-y divide-border">
        {HASHTAG_SKELETON_ROWS.slice(0, 4).map((_, idx) => (
          <div key={idx} className="p-4 space-y-3 animate-pulse">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-4 w-32 rounded bg-secondary/60" />
                <div className="h-3 w-24 rounded bg-border/70" />
              </div>
              <div className="h-5 w-24 rounded-full bg-secondary/50" />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="h-3.5 w-20 rounded bg-border/80" />
              <div className="h-3 w-36 rounded bg-border/70" />
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-border">
              <div className="h-8 w-24 rounded-lg bg-border/70" />
              <div className="h-8 w-16 rounded-lg bg-secondary/50" />
              <div className="h-8 w-20 rounded-lg bg-border/70" />
            </div>
          </div>
        ))}
      </div>

      {/* Pagination Footer Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border px-5 py-3.5 bg-card animate-pulse">
        <div className="h-3.5 w-44 rounded bg-border/80" />
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 rounded-lg bg-border/70" />
          <div className="h-3.5 w-16 rounded bg-border/70" />
          <div className="h-8 w-24 rounded-lg bg-border/70" />
        </div>
      </div>

      <span className="sr-only">Đang tải danh sách hashtag...</span>
    </div>
  );
};
