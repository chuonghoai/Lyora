import React from 'react';
import { Button } from '@/core';
import {
  NEARBY_RADIUS_OPTIONS,
  type FriendSuggestionsViewerContext,
  type NearbyRadiusOption,
} from '@/features/friends';
import { MapPinIcon, RefreshIcon } from '../home/ClientIcons';

export interface NearbyLocationBarProps {
  viewerContext: FriendSuggestionsViewerContext;
  radiusKm: NearbyRadiusOption;
  isUpdatingLocation: boolean;
  isClearingLocation: boolean;
  locationNotice: string | null;
  onChangeRadius: (radius: NearbyRadiusOption) => void;
  onEnableNearbyLocation: () => void;
  onDisableNearbyLocation: () => void;
  onOpenMyProfile: () => void;
}

export const NearbyLocationBar: React.FC<NearbyLocationBarProps> = ({
  viewerContext,
  radiusKm,
  isUpdatingLocation,
  isClearingLocation,
  locationNotice,
  onChangeRadius,
  onEnableNearbyLocation,
  onDisableNearbyLocation,
  onOpenMyProfile,
}) => {
  const isEnabled =
    viewerContext.isNearbyDiscoverable && viewerContext.hasNearbyLocation;

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              isEnabled
                ? 'border-secondary-strong bg-secondary text-primary'
                : 'border-border bg-background text-muted'
            }`}
          >
            <MapPinIcon className="h-4 w-4" />
          </span>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">
                {isEnabled
                  ? 'Đang bật định vị gần đúng (~1 km)'
                  : 'Tìm thành viên Lyora quanh khu vực của bạn'}
              </p>
              {isEnabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  Đang bật
                </span>
              )}
            </div>

            <p className="text-xs text-muted leading-relaxed">
              {isEnabled
                ? 'Lyora chỉ dùng tọa độ đã làm tròn ~1 km để tính khoảng cách tương đối và không bao giờ hiển thị vị trí chính xác của bạn.'
                : viewerContext.locationLabel
                  ? `Hiện đang lọc theo khu vực hồ sơ "${viewerContext.locationLabel}". Bật vị trí gần đúng (~1 km) để thấy khoảng cách cụ thể hơn.`
                  : 'Hệ thống làm tròn vị trí ~1 km để bảo vệ quyền riêng tư, hoặc bạn có thể cập nhật Khu vực hiện tại trong hồ sơ.'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isEnabled ? (
            <>
              <Button
                type="button"
                variant="outline"
                isLoading={isUpdatingLocation}
                disabled={isClearingLocation}
                onClick={onEnableNearbyLocation}
                className="h-8 px-3 py-1 text-xs gap-1.5"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                <span>Cập nhật vị trí</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                isLoading={isClearingLocation}
                disabled={isUpdatingLocation}
                onClick={onDisableNearbyLocation}
                className="h-8 px-2.5 py-1 text-xs text-error hover:bg-error/10 hover:text-error"
              >
                Tắt vị trí
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="primary"
                isLoading={isUpdatingLocation}
                onClick={onEnableNearbyLocation}
                className="h-8 px-3 py-1 text-xs gap-1.5"
              >
                <MapPinIcon className="h-3.5 w-3.5" />
                <span>Bật tìm quanh đây</span>
              </Button>
              {!viewerContext.locationLabel && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onOpenMyProfile}
                  className="h-8 px-3 py-1 text-xs"
                >
                  Cập nhật khu vực
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {isEnabled && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
          <span className="text-xs font-medium text-muted">Bán kính tìm kiếm:</span>
          <div
            role="radiogroup"
            aria-label="Chọn bán kính tìm bạn quanh đây"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-background p-0.5"
          >
            {NEARBY_RADIUS_OPTIONS.map((option) => {
              const isSelected = option === radiusKm;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChangeRadius(option)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isSelected
                      ? 'bg-card text-primary shadow-sm'
                      : 'text-foreground hover:text-primary'
                  }`}
                >
                  {option} km
                </button>
              );
            })}
          </div>
        </div>
      )}

      {locationNotice && (
        <p
          role="status"
          className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-foreground"
        >
          {locationNotice}
        </p>
      )}
    </div>
  );
};
