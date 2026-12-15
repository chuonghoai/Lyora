import { z } from 'zod';

export const moderateHashtagSchema = z
  .object({
    status: z.enum(['ACTIVE', 'MUTED', 'BLOCKED'], {
      message: 'Trạng thái kiểm duyệt không hợp lệ',
    }),
    reason: z
      .string()
      .trim()
      .max(500, 'Lý do kiểm duyệt tối đa 500 ký tự')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'BLOCKED' && (!data.reason || data.reason.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Vui lòng nhập lý do tối thiểu 5 ký tự khi cấm hashtag',
      });
    }
  });
