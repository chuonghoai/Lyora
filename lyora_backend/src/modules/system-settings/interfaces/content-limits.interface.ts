/** Bộ giới hạn đang áp dụng; `null` nghĩa là không giới hạn. */
export interface ContentLimits {
  postMaxFiles: number | null;
  postMaxFileSizeMb: number | null;
  messageMaxFiles: number | null;
  messageMaxFileSizeMb: number | null;
  profileImageMaxSizeMb: number | null;
  groupImageMaxSizeMb: number | null;
  postMaxCharacters: number | null;
  commentMaxCharacters: number | null;
  messageMaxCharacters: number | null;
}

export type ContentLimitKey = keyof ContentLimits;

/** Các giá trị admin đã nhập, giữ nguyên cả khi đang bật chế độ không giới hạn. */
export type ContentLimitValues = Record<ContentLimitKey, number>;

export interface ContentLimitSettingsResponse {
  isUnlimited: boolean;
  values: ContentLimitValues;
  effective: ContentLimits;
  defaults: ContentLimitValues;
  updatedAt: string | null;
  updatedByName: string | null;
}
