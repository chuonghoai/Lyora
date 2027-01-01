import React from 'react';
import {
  useAdminSettingsController,
  type AdminSettingsTab,
} from './admin-settings.controller';
import { AiActivityTab } from './AiActivityTab';
import { ContentLimitsTab } from './ContentLimitsTab';
import { SystemHealthTab } from './SystemHealthTab';

const TABS: Array<{ id: AdminSettingsTab; label: string }> = [
  { id: 'ai-activity', label: 'Nhật ký hoạt động AI' },
  { id: 'limits', label: 'Giới hạn nội dung' },
  { id: 'health', label: 'Tình trạng hệ thống' },
];

export const AdminSettingsView: React.FC = () => {
  const controller = useAdminSettingsController();

  return (
    <div className="space-y-5">
      <header className="border-b border-border px-0 md:px-5 pb-5 space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Cài đặt hệ thống
        </h1>
        <p className="text-sm text-muted">
          Xem AI đã làm gì, đặt giới hạn nội dung và theo dõi các dịch vụ của Lyora.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Nhóm cài đặt hệ thống"
        className="mx-0 md:mx-5 flex gap-1 overflow-x-auto border-b border-border"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`settings-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={controller.activeTab === tab.id}
            aria-controls="settings-panel"
            onClick={() => controller.handleSelectTab(tab.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              controller.activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={`settings-tab-${controller.activeTab}`}
        className="px-0 md:px-5"
      >
        {controller.activeTab === 'ai-activity' && (
          <AiActivityTab controller={controller} />
        )}
        {controller.activeTab === 'limits' && (
          <ContentLimitsTab controller={controller} />
        )}
        {controller.activeTab === 'health' && (
          <SystemHealthTab controller={controller} />
        )}
      </div>
    </div>
  );
};

export default AdminSettingsView;
