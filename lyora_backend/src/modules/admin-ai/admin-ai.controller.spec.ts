import { UserRole } from '../../common/enums/role.enum';
import { AdminAiController } from './admin-ai.controller';
import type { AdminAiService } from './admin-ai.service';

describe('AdminAiController', () => {
  const adminUser = {
    id: 'admin-1',
    email: 'admin@lyora.vn',
    role: UserRole.ADMIN,
  };

  function createController() {
    const mocks = {
      getOverview: jest.fn().mockResolvedValue({ range: '7d' }),
      getAnalytics: jest.fn().mockResolvedValue({ range: '7d' }),
      getSettings: jest.fn().mockResolvedValue({ runtime: {} }),
      updateSettings: jest.fn().mockResolvedValue({ runtime: {} }),
      runHealthCheck: jest.fn().mockResolvedValue({ ok: true }),
      runTaggingNow: jest.fn().mockResolvedValue({ processed: 5 }),
      retryFailedTagging: jest.fn().mockResolvedValue({ resetCount: 2 }),
      getLogs: jest.fn().mockResolvedValue({ items: [], meta: {} }),
      getReportSummary: jest.fn().mockResolvedValue({ rows: [] }),
      exportReportCsv: jest.fn().mockResolvedValue({ filename: 'test.csv' }),
    };

    const service = mocks as unknown as AdminAiService;
    return { controller: new AdminAiController(service), mocks };
  }

  it('delegates all admin AI endpoints cleanly to AdminAiService', async () => {
    const { controller, mocks } = createController();

    await controller.getOverview({ range: '30d' });
    expect(mocks.getOverview).toHaveBeenCalledWith({ range: '30d' });

    await controller.getAnalytics({ range: '7d', feature: 'ALL' });
    expect(mocks.getAnalytics).toHaveBeenCalledWith({
      range: '7d',
      feature: 'ALL',
    });

    await controller.getSettings();
    expect(mocks.getSettings).toHaveBeenCalled();

    await controller.updateSettings(adminUser, { postModerationEnabled: true });
    expect(mocks.updateSettings).toHaveBeenCalledWith(
      { postModerationEnabled: true },
      adminUser,
    );

    await controller.runHealthCheck(adminUser);
    expect(mocks.runHealthCheck).toHaveBeenCalledWith(adminUser);

    await controller.runTaggingNow(adminUser);
    expect(mocks.runTaggingNow).toHaveBeenCalledWith(adminUser);

    await controller.retryFailedTagging();
    expect(mocks.retryFailedTagging).toHaveBeenCalled();

    await controller.getLogs({ page: 1, limit: 20 });
    expect(mocks.getLogs).toHaveBeenCalledWith({ page: 1, limit: 20 });

    await controller.getReportSummary({ range: '7d' });
    expect(mocks.getReportSummary).toHaveBeenCalledWith({ range: '7d' });

    await controller.exportReport({ range: '7d', type: 'summary' });
    expect(mocks.exportReportCsv).toHaveBeenCalledWith({
      range: '7d',
      type: 'summary',
    });
  });
});
