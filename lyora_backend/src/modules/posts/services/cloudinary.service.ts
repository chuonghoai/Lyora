import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import * as streamifier from 'streamifier';
import { CloudinaryResponse } from '../interfaces/post-media.interface';

@Injectable()
export class CloudinaryService {
  private readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    const cloudName = this.configService.get<string>('cloudinary.cloudName');
    const apiKey = this.configService.get<string>('cloudinary.apiKey');
    const apiSecret = this.configService.get<string>('cloudinary.apiSecret');

    this.configured = Boolean(cloudName && apiKey && apiSecret);
    if (this.configured) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
    }
  }

  get isConfigured(): boolean {
    return this.configured;
  }

  /** Gọi Admin API `ping` để xác nhận kết nối và thông tin xác thực. */
  async ping(): Promise<void> {
    try {
      await cloudinary.api.ping();
    } catch (error) {
      // SDK trả lỗi dạng { error: { message, http_code } } thay vì Error.
      const detail = (
        error as { error?: { message?: string; http_code?: number } } | null
      )?.error;
      throw Object.assign(new Error(detail?.message ?? 'Cloudinary lỗi'), {
        http_code: detail?.http_code,
      });
    }
  }

  // Stream buffer lên Cloudinary; âm thanh dùng resource_type 'video', tài liệu dùng 'raw'
  uploadStream(
    file: Express.Multer.File,
    folder: string = 'lyora/posts',
  ): Promise<CloudinaryResponse> {
    const resourceType: 'image' | 'video' | 'raw' = file.mimetype.startsWith(
      'image/',
    )
      ? 'image'
      : file.mimetype.startsWith('video/') || file.mimetype.startsWith('audio/')
        ? 'video'
        : 'raw';

    const uploadOptions: {
      folder: string;
      resource_type: 'image' | 'video' | 'raw';
      public_id?: string;
    } = { folder, resource_type: resourceType };

    if (resourceType === 'raw' && file.originalname) {
      const safeName = file.originalname
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 80);
      uploadOptions.public_id = `${Date.now()}_${safeName}`;
    }

    return new Promise<CloudinaryResponse>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, result?: UploadApiResponse) => {
          if (error || !result) {
            reject(
              new BadGatewayException(
                'Không thể tải tệp lên dịch vụ lưu trữ. Vui lòng thử lại sau',
              ),
            );
            return;
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            duration:
              typeof result.duration === 'number' ? result.duration : undefined,
            format: result.format,
            size: result.bytes,
          });
        },
      );
      streamifier.createReadStream(file.buffer).pipe(uploadStream);
    });
  }
}
