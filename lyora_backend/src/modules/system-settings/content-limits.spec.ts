import {
  Controller,
  type INestApplication,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import request from 'supertest';
import type { Repository } from 'typeorm';
import type { RedisService } from '../../redis/redis.service';
import { CreatePostDto } from '../posts/dto/create-post.dto';
import { UpdateContentLimitsDto } from './dto/update-content-limits.dto';
import type { ContentLimitSetting } from './entities/content-limit-setting.entity';
import { LimitedUploadInterceptor } from './interceptors/limited-upload.interceptor';
import { ContentLimitsService } from './services/content-limits.service';
import {
  BYTES_PER_MB,
  getContentLimits,
  getDefaultContentLimitValues,
  setContentLimits,
  toEffectiveContentLimits,
} from './utils/content-limits.util';

const defaults = getDefaultContentLimitValues();

@Controller('upload')
class UploadTestController {
  @Post()
  @UseInterceptors(
    LimitedUploadInterceptor({
      field: 'files',
      sizeLimitKey: 'postMaxFileSizeMb',
      countLimitKey: 'postMaxFiles',
      fileFilter: (_req, _file, callback) => callback(null, true),
    }),
  )
  upload(@UploadedFiles() files: Express.Multer.File[]) {
    return { count: files.length };
  }
}

describe('Giới hạn nội dung', () => {
  afterEach(() => setContentLimits(defaults));

  describe('interceptor tải tệp', () => {
    let app: INestApplication;

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [UploadTestController],
      }).compile();
      app = moduleRef.createNestApplication();
      await app.init();
    });
    afterAll(() => app.close());

    const send = (count: number, bytes = 10) => {
      const req = request(app.getHttpServer() as never).post('/upload');
      for (let i = 0; i < count; i += 1) {
        req.attach('files', Buffer.alloc(bytes), `${i}.png`);
      }
      return req;
    };

    it('áp dụng ngay số tệp và dung lượng mới mà không cần khởi động lại', async () => {
      setContentLimits({ ...defaults, postMaxFiles: 2, postMaxFileSizeMb: 1 });

      expect((await send(2)).body).toEqual({ count: 2 });

      const tooMany = await send(3);
      expect(tooMany.status).toBe(400);
      expect(tooMany.body).toMatchObject({
        message: 'Mỗi lần chỉ được tải lên tối đa 2 tệp',
      });

      const tooLarge = await send(1, BYTES_PER_MB + 1);
      expect(tooLarge.status).toBe(413);
      expect(tooLarge.body).toMatchObject({
        message: 'Dung lượng mỗi tệp tối đa là 1MB',
      });
    });

    it('nhận tệp vượt mức cũ khi bật không giới hạn', async () => {
      setContentLimits(toEffectiveContentLimits(defaults, true));

      expect((await send(12)).body).toEqual({ count: 12 });
      expect((await send(1, 26 * BYTES_PER_MB)).body).toEqual({ count: 1 });
    });
  });

  it('DTO bài viết kiểm tra theo giới hạn hiện hành', async () => {
    const check = async (length: number) =>
      (
        await validate(
          plainToInstance(CreatePostDto, { content: 'a'.repeat(length) }),
        )
      ).flatMap((error) => Object.values(error.constraints ?? {}));

    expect(await check(5001)).toEqual(['Nội dung bài viết tối đa 5.000 ký tự']);
    setContentLimits({ ...defaults, postMaxCharacters: 6000 });
    expect(await check(5001)).toEqual([]);
    setContentLimits(toEffectiveContentLimits(defaults, true));
    expect(await check(90000)).toEqual([]);
  });

  it('DTO cập nhật từ chối giá trị ngoài khoảng cho phép', async () => {
    const errors = await validate(
      plainToInstance(UpdateContentLimitsDto, { postMaxFiles: 0 }),
    );
    expect(Object.values(errors[0].constraints ?? {})).toEqual([
      'Số tệp mỗi bài viết tối thiểu là 1',
    ]);
  });

  it('bật không giới hạn vẫn giữ giá trị cũ để khôi phục khi tắt', async () => {
    let stored: ContentLimitSetting | null = null;
    const repository = {
      findOne: jest.fn(() => Promise.resolve(stored)),
      create: jest.fn((value: ContentLimitSetting) => value),
      save: jest.fn((value: ContentLimitSetting) => {
        stored = value;
        return Promise.resolve(value);
      }),
    } as unknown as Repository<ContentLimitSetting>;
    const redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;
    const service = new ContentLimitsService(repository, redis);

    await service.updateSettings({ postMaxFiles: 12 }, 'admin-1');
    const unlimited = await service.updateSettings(
      { isUnlimited: true },
      'admin-1',
    );
    expect(unlimited.effective.postMaxFiles).toBeNull();
    expect(unlimited.values.postMaxFiles).toBe(12);
    expect(getContentLimits().messageMaxFiles).toBeNull();

    await service.updateSettings({ isUnlimited: false }, 'admin-1');
    expect(getContentLimits().postMaxFiles).toBe(12);
  });
});
