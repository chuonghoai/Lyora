import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { ApiError, ApiResponse, UserProfile } from '../types/api.types';
import { isApiError } from '../types/api.types';
import { CORE_CONSTANTS } from '../constants';
import { TokenStorage } from '../storage';
import { toast } from '../toast';
import { logger } from '../utils/logger';

interface ExtendedAxiosRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface QueuedPromise {
  resolve: (value: string) => void;
  reject: (reason: ApiError) => void;
}

export interface SharedRefreshResult {
  accessToken: string;
  refreshToken: string;
  user?: UserProfile;
}

/**
 * Giữ nguyên cấu hình Base URL từ môi trường, tuyệt đối không tự ý ghép thêm prefix `/api`.
 */
export function resolveApiBaseUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  return rawUrl.trim().replace(/\/+$/, '');
}

const PUBLIC_ENDPOINTS: readonly string[] = [
  CORE_CONSTANTS.API_ENDPOINTS.HEALTH,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_LOGIN,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_REGISTER,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_REGISTER_SEND_OTP,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_FORGOT_PASSWORD_SEND_OTP,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_FORGOT_PASSWORD_VERIFY_OTP,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_FORGOT_PASSWORD_RESET,
  CORE_CONSTANTS.API_ENDPOINTS.AUTH_REFRESH,
];

function normalizeRequestPath(url: string): string {
  const withoutQuery = url.split('?')[0].split('#')[0];
  if (withoutQuery.startsWith('http://') || withoutQuery.startsWith('https://')) {
    try {
      return new URL(withoutQuery).pathname.replace(/\/+$/, '') || '/';
    } catch {
      return withoutQuery;
    }
  }
  const normalized = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  return normalized.replace(/\/+$/, '') || '/';
}

export function isPublicEndpoint(url?: string): boolean {
  if (!url) return false;
  const path = normalizeRequestPath(url);
  return PUBLIC_ENDPOINTS.includes(path);
}

// Single shared refresh mutex across both apiClient 401 interceptor and AuthService.refreshSession
let sharedRefreshInFlight: Promise<SharedRefreshResult | null> | null = null;
let sharedAuthEpoch = 0;
let isSharedListenerAttached = false;
const sharedEpochListeners = new Set<(event: 'login' | 'logout') => void>();

function ensureSharedAuthListener(): void {
  if (isSharedListenerAttached) return;
  isSharedListenerAttached = true;
  TokenStorage.onAuthChange((event) => {
    if (event === 'logout' || event === 'login') {
      sharedAuthEpoch += 1;
      sharedRefreshInFlight = null;
      sharedEpochListeners.forEach((listener) => listener(event));
    }
  });
}

export function getSharedAuthEpoch(): number {
  ensureSharedAuthListener();
  return sharedAuthEpoch;
}

class InvalidRefreshPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRefreshPayloadError';
  }
}

async function withCrossTabRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.locks &&
    typeof navigator.locks.request === 'function'
  ) {
    return navigator.locks.request('lyora-auth-refresh', fn);
  }
  return fn();
}

export function executeSharedTokenRefresh(
  executor: (refreshToken: string, epoch: number) => Promise<SharedRefreshResult | null>,
): Promise<SharedRefreshResult | null> {
  ensureSharedAuthListener();
  if (sharedRefreshInFlight) {
    return sharedRefreshInFlight;
  }

  const currentRefreshToken = TokenStorage.getRefreshToken();
  if (!currentRefreshToken) {
    return Promise.resolve(null);
  }

  const epoch = sharedAuthEpoch;
  const refreshRef: { promise: Promise<SharedRefreshResult | null> | null } = {
    promise: null,
  };
  const refreshPromise = (async () => {
    try {
      return await withCrossTabRefreshLock(async () => {
        if (epoch !== sharedAuthEpoch) {
          return null;
        }
        const latestRefreshToken = TokenStorage.getRefreshToken();
        if (!latestRefreshToken) {
          return null;
        }
        // Tab khác đã xoay vòng refresh token trong lúc chờ lock
        if (latestRefreshToken !== currentRefreshToken) {
          const latestAccessToken = TokenStorage.getAccessToken();
          const latestUser = TokenStorage.getUser();
          if (latestAccessToken) {
            return {
              accessToken: latestAccessToken,
              refreshToken: latestRefreshToken,
              ...(latestUser ? { user: latestUser } : {}),
            };
          }
          return null;
        }

        const result = await executor(latestRefreshToken, epoch);
        if (epoch !== sharedAuthEpoch) {
          return null;
        }
        if (!result) {
          return null;
        }
        if (typeof result.accessToken !== 'string' || !result.accessToken.trim()) {
          throw new InvalidRefreshPayloadError('Phản hồi làm mới phiên từ máy chủ không hợp lệ.');
        }
        const nextRefresh =
          typeof result.refreshToken === 'string' && result.refreshToken.trim()
            ? result.refreshToken
            : latestRefreshToken;
        TokenStorage.updateTokens(result.accessToken, nextRefresh, result.user);
        return {
          accessToken: result.accessToken,
          refreshToken: nextRefresh,
          ...(result.user ? { user: result.user } : {}),
        };
      });
    } finally {
      if (sharedRefreshInFlight === refreshRef.promise) {
        sharedRefreshInFlight = null;
      }
    }
  })();

  refreshRef.promise = refreshPromise;
  sharedRefreshInFlight = refreshPromise;
  return refreshPromise;
}

function normalizeQueueError(err: unknown, fallback: ApiError): ApiError {
  if (isApiError(err)) {
    return err;
  }
  if (axios.isAxiosError(err)) {
    return buildApiError(
      err as AxiosError<{
        message?: string | string[];
        error?: string;
        code?: string;
        details?: Record<string, unknown>;
        timestamp?: string;
      }>,
    );
  }
  if (err instanceof Error && err.message.trim()) {
    return {
      ...fallback,
      message: err.message,
    };
  }
  return fallback;
}

export function createApiClient(customBaseURL?: string): AxiosInstance {
  ensureSharedAuthListener();

  const baseURL = resolveApiBaseUrl(
    customBaseURL || import.meta.env.VITE_API_BASE_URL,
  );
  const timeout = Number(import.meta.env.VITE_API_TIMEOUT) || 45000;

  const client = axios.create({
    baseURL,
    timeout,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    withCredentials: true,
  });

  let isRefreshing = false;
  let failedQueue: QueuedPromise[] = [];
  let refreshCount = 0;
  let lastRefreshTime = Date.now();

  const processQueue = (error: ApiError | null, token: string | null = null) => {
    const queued = failedQueue;
    failedQueue = [];
    queued.forEach((prom) => {
      if (error || !token) {
        prom.reject(
          error ?? {
            statusCode: 401,
            message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
            error: 'Unauthorized',
            timestamp: new Date().toISOString(),
            isNetworkError: false,
          },
        );
      } else {
        prom.resolve(token);
      }
    });
  };

  sharedEpochListeners.add((event) => {
    refreshCount = 0;
    if (event === 'logout' && failedQueue.length > 0) {
      processQueue(
        {
          statusCode: 401,
          message: 'Phiên đăng nhập đã kết thúc.',
          error: 'Unauthorized',
          timestamp: new Date().toISOString(),
          isNetworkError: false,
        },
        null,
      );
    }
  });

  // 1. Request Interceptor: Attach Bearer Token
  client.interceptors.request.use(
    (config) => {
      const path = config.url || '';
      const existingAuth =
        config.headers?.Authorization ??
        (typeof config.headers?.get === 'function'
          ? config.headers.get('Authorization')
          : undefined);

      if (!isPublicEndpoint(path) && !existingAuth) {
        const token = TokenStorage.getAccessToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
      return config;
    },
    (error) => Promise.reject(error),
  );

  // 2. Response & Error Interceptors
  client.interceptors.response.use(
    (response) => {
      return response.data;
    },
    async (
      error: AxiosError<{
        message?: string | string[];
        error?: string;
        code?: string;
        details?: Record<string, unknown>;
        timestamp?: string;
      }>,
    ) => {
      const originalRequest = error.config as ExtendedAxiosRequestConfig | undefined;
      const status = error.response?.status;
      const url = originalRequest?.url || '';
      const normalizedOriginalError = buildApiError(error);

      // Handle 401 Unauthorized with shared token refresh mutex
      if (
        status === 401 &&
        originalRequest &&
        !originalRequest._retry &&
        !url.includes('/auth/login') &&
        !url.includes('/auth/refresh') &&
        !url.includes('/auth/logout')
      ) {
        // Khách chưa đăng nhập (không có token nào): không thử refresh hay kích hoạt logout/toast
        if (!TokenStorage.getAccessToken() && !TokenStorage.getRefreshToken()) {
          return Promise.reject(normalizedOriginalError);
        }

        if (isRefreshing) {
          originalRequest._retry = true;
          return new Promise<string>((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((newToken) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
              }
              return client(originalRequest);
            })
            .catch((err) => Promise.reject(normalizeQueueError(err, normalizedOriginalError)));
        }

        const now = Date.now();
        if (now - lastRefreshTime <= 3000) {
          refreshCount++;
        } else {
          refreshCount = 1;
          lastRefreshTime = now;
        }

        if (refreshCount > 5) {
          logger.error('ApiClient', 'Detected runaway token refresh loop. Clearing auth session.');
          TokenStorage.clearAuth();
          toast.error('Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.');
          return Promise.reject(normalizedOriginalError);
        }

        originalRequest._retry = true;
        isRefreshing = true;

        const currentRefreshToken = TokenStorage.getRefreshToken();
        if (!currentRefreshToken) {
          isRefreshing = false;
          TokenStorage.clearAuth();
          return Promise.reject(normalizedOriginalError);
        }

        const refreshEpoch = getSharedAuthEpoch();
        try {
          const refreshed = await executeSharedTokenRefresh(async (rt, epoch) => {
            const refreshResponse = await axios.post<
              ApiResponse<{ accessToken: string; refreshToken: string; user?: UserProfile }>
            >(
              `${baseURL}${CORE_CONSTANTS.API_ENDPOINTS.AUTH_REFRESH}`,
              { refreshToken: rt },
              { headers: { 'Content-Type': 'application/json' }, withCredentials: true },
            );

            if (epoch !== getSharedAuthEpoch()) {
              return null;
            }

            const payload = refreshResponse.data?.data;
            if (!payload || typeof payload.accessToken !== 'string' || !payload.accessToken.trim()) {
              throw new InvalidRefreshPayloadError('Phản hồi làm mới phiên từ máy chủ không hợp lệ.');
            }

            return {
              accessToken: payload.accessToken,
              refreshToken:
                typeof payload.refreshToken === 'string' && payload.refreshToken.trim()
                  ? payload.refreshToken
                  : rt,
              ...(payload.user ? { user: payload.user } : {}),
            };
          });

          if (refreshEpoch !== getSharedAuthEpoch() || !refreshed) {
            const changedError: ApiError = {
              ...normalizedOriginalError,
              message: 'Phiên đăng nhập đã thay đổi.',
            };
            processQueue(changedError, null);
            return Promise.reject(changedError);
          }

          processQueue(null, refreshed.accessToken);

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
          }
          return client(originalRequest);
        } catch (refreshErr) {
          const refreshStatusCode = isApiError(refreshErr)
            ? refreshErr.statusCode
            : axios.isAxiosError(refreshErr)
              ? (refreshErr.response?.status ?? 0)
              : 0;
          const shouldClearAuth =
            refreshStatusCode === 401 ||
            refreshStatusCode === 403 ||
            refreshErr instanceof InvalidRefreshPayloadError;
          const normalizedRefreshError = normalizeQueueError(refreshErr, normalizedOriginalError);
          processQueue(normalizedRefreshError, null);
          if (
            refreshEpoch === getSharedAuthEpoch() &&
            shouldClearAuth &&
            TokenStorage.getRefreshToken() === currentRefreshToken
          ) {
            TokenStorage.clearAuth();
            if (!url.includes('/auth/logout')) {
              toast.error('Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.');
            }
          }
          return Promise.reject(normalizedRefreshError);
        } finally {
          isRefreshing = false;
        }
      }

      return Promise.reject(normalizedOriginalError);
    },
  );

  return client;
}

export function buildApiError(
  error: AxiosError<{
    message?: string | string[];
    error?: string;
    code?: string;
    details?: Record<string, unknown>;
    timestamp?: string;
  }>,
): ApiError {
  const statusCode = error.response?.status || 0;
  const data = error.response?.data;
  let message = 'Đã có lỗi xảy ra. Vui lòng thử lại!';

  if (data?.message) {
    if (Array.isArray(data.message) && data.message.length > 0) {
      const firstStringMessage = data.message.find(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
      if (firstStringMessage) {
        message = firstStringMessage;
      }
    } else if (typeof data.message === 'string' && data.message.trim().length > 0) {
      message = data.message;
    }
  } else if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
    message = 'Hết thời gian kết nối đến máy chủ. Vui lòng thử lại!';
  } else if (!error.response && error.request) {
    message = 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.';
  } else if (statusCode === 401) {
    message = 'Email hoặc mật khẩu không chính xác hoặc phiên đã hết hạn.';
  } else if (statusCode === 403) {
    message = 'Bạn không có quyền thực hiện thao tác này.';
  } else if (statusCode === 404) {
    message = 'Không tìm thấy dữ liệu yêu cầu.';
  } else if (statusCode === 409) {
    message = 'Dữ liệu đã tồn tại hoặc xảy ra xung đột.';
  } else if (statusCode >= 500) {
    message = 'Hệ thống máy chủ gặp sự cố. Vui lòng thử lại sau.';
  }

  return {
    statusCode,
    message,
    error: data?.error || error.name,
    ...(typeof data?.code === 'string' && data.code ? { code: data.code } : {}),
    ...(data?.details && typeof data.details === 'object' ? { details: data.details } : {}),
    timestamp: data?.timestamp || new Date().toISOString(),
    path: error.config?.url,
    isNetworkError: !error.response,
  };
}

export const apiClient = createApiClient();
