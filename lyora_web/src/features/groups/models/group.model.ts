import { z } from 'zod';

const groupJoinQuestionSchema = z.object({
  id: z.string().optional(),
  question: z
    .string()
    .trim()
    .min(3, 'Câu hỏi xét duyệt tối thiểu 3 ký tự')
    .max(240, 'Câu hỏi xét duyệt tối đa 240 ký tự'),
  required: z.boolean().optional(),
});

const groupRuleSchema = z.object({
  id: z.string().optional(),
  title: z
    .string()
    .trim()
    .min(2, 'Tiêu đề nội quy tối thiểu 2 ký tự')
    .max(120, 'Tiêu đề nội quy tối đa 120 ký tự'),
  description: z.string().trim().max(400, 'Mô tả nội quy tối đa 400 ký tự').optional(),
});

const baseGroupObjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Tên hội nhóm tối thiểu 3 ký tự')
    .max(120, 'Tên hội nhóm tối đa 120 ký tự'),
  description: z
    .string()
    .trim()
    .max(1000, 'Mô tả hội nhóm tối đa 1.000 ký tự')
    .optional(),
  avatarUrl: z.string().nullable().optional(),
  coverUrl: z.string().nullable().optional(),
  privacy: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  joinPolicy: z
    .enum(['OPEN', 'APPROVAL_REQUIRED', 'QUESTIONS_REQUIRED'])
    .default('OPEN'),
  requirePostApproval: z.boolean().default(false),
  joinQuestions: z
    .array(groupJoinQuestionSchema)
    .max(3, 'Tối đa 3 câu hỏi xét duyệt')
    .optional(),
  rules: z
    .array(groupRuleSchema)
    .max(5, 'Tối đa 5 mục nội quy nhóm')
    .optional(),
});

export const createGroupSchema = baseGroupObjectSchema.superRefine((data, ctx) => {
  if (
    data.joinPolicy === 'QUESTIONS_REQUIRED' &&
    (!data.joinQuestions || data.joinQuestions.length === 0)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Vui lòng thêm ít nhất 1 câu hỏi khi bật chế độ trả lời câu hỏi',
      path: ['joinQuestions'],
    });
  }
});

export const updateGroupSchema = baseGroupObjectSchema
  .partial()
  .superRefine((data, ctx) => {
    if (
      data.joinPolicy === 'QUESTIONS_REQUIRED' &&
      data.joinQuestions !== undefined &&
      data.joinQuestions.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Vui lòng thêm ít nhất 1 câu hỏi khi bật chế độ trả lời câu hỏi',
        path: ['joinQuestions'],
      });
    }
  });

export const rejectGroupReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Vui lòng nhập lý do từ chối tối thiểu 5 ký tự')
    .max(500, 'Lý do từ chối tối đa 500 ký tự'),
});

export const adminGroupReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Vui lòng nhập lý do tối thiểu 5 ký tự')
    .max(500, 'Lý do tối đa 500 ký tự'),
});
