import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AI_PROVIDER } from './ai.constants';
import { AiService } from './ai.service';
import { AiFeatureSetting } from './entities/ai-feature-setting.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import type { IAiProvider } from './interfaces/ai-provider.interface';
import { GeminiProvider } from './providers/gemini.provider';
import { AiMediaFetcherService } from './services/ai-media-fetcher.service';
import { AiRuntimeConfigService } from './services/ai-runtime-config.service';
import { AiUsageRecorderService } from './services/ai-usage-recorder.service';

@Module({
  imports: [TypeOrmModule.forFeature([AiFeatureSetting, AiUsageLog])],
  providers: [
    GeminiProvider,
    {
      provide: AI_PROVIDER,
      inject: [ConfigService, GeminiProvider],
      useFactory: (
        configService: ConfigService,
        geminiProvider: GeminiProvider,
      ): IAiProvider => {
        const provider = (
          configService.get<string>('ai.provider', 'gemini') ?? 'gemini'
        )
          .trim()
          .toLowerCase();

        switch (provider) {
          case 'gemini':
            return geminiProvider;
          default:
            throw new Error(
              `Nhà cung cấp AI không được hỗ trợ (AI_PROVIDER=${provider})`,
            );
        }
      },
    },
    AiService,
    AiMediaFetcherService,
    AiRuntimeConfigService,
    AiUsageRecorderService,
  ],
  exports: [
    AiService,
    AiMediaFetcherService,
    AiRuntimeConfigService,
    AiUsageRecorderService,
  ],
})
export class AiModule {}
