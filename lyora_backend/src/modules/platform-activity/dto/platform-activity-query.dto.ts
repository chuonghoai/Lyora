import { IsOptional, Matches } from 'class-validator';

export class PlatformActivityQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày thống kê phải có định dạng YYYY-MM-DD',
  })
  date?: string;
}
