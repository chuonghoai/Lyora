import { localStorageService, sessionStorageService } from './storageService';
import type { UserProfile, UserRole } from '../types';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  USER_PROFILE: 'user_profile',
} as const;

const VALID_ROLES = new Set<UserRole>(['CLIENT', 'ADMIN', 'SUPER_ADMIN']);

export function isValidUserRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_ROLES.has(role as UserRole);
}

export function isValidUserProfile(value: unknown): value is UserProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    isValidUserRole(candidate.role)
  );
}

function normalizeToken(raw: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return null;
  return raw;
}

export class TokenStorage {
  private static listeners: Array<(event: 'login' | 'logout' | 'token_updated') => void> = [];
  private static isListeningToStorage = false;

  private static getActiveStorage() {
    if (normalizeToken(localStorageService.getRawItem(STORAGE_KEYS.ACCESS_TOKEN))) {
      return localStorageService;
    }
    if (normalizeToken(sessionStorageService.getRawItem(STORAGE_KEYS.ACCESS_TOKEN))) {
      return sessionStorageService;
    }
    if (normalizeToken(localStorageService.getRawItem(STORAGE_KEYS.REFRESH_TOKEN))) {
      return localStorageService;
    }
    if (normalizeToken(sessionStorageService.getRawItem(STORAGE_KEYS.REFRESH_TOKEN))) {
      return sessionStorageService;
    }
    return localStorageService;
  }

  private static resolveRememberMePreference(rememberMe?: boolean): boolean {
    if (typeof rememberMe === 'boolean') return rememberMe;
    return this.getActiveStorage() !== sessionStorageService;
  }

  private static ensureStorageListener(): void {
    if (this.isListeningToStorage || typeof window === 'undefined') return;
    this.isListeningToStorage = true;

    window.addEventListener('storage', (event) => {
      if (event.key === null) {
        if (!this.hasToken()) {
          this.notifyListeners('logout');
        }
        return;
      }

      if (event.key.includes(STORAGE_KEYS.ACCESS_TOKEN)) {
        if (!event.newValue) {
          this.notifyListeners('logout');
        } else {
          this.notifyListeners('token_updated');
        }
      }
    });
  }

  private static notifyListeners(event: 'login' | 'logout' | 'token_updated'): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error('[TokenStorage] Error in storage listener:', err);
      }
    }
  }

  static onAuthChange(callback: (event: 'login' | 'logout' | 'token_updated') => void): () => void {
    this.ensureStorageListener();
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  static getAccessToken(): string | null {
    return (
      normalizeToken(localStorageService.getRawItem(STORAGE_KEYS.ACCESS_TOKEN)) ??
      normalizeToken(sessionStorageService.getRawItem(STORAGE_KEYS.ACCESS_TOKEN))
    );
  }

  static setAccessToken(token: string, rememberMe?: boolean): void {
    if (typeof token !== 'string' || !token.trim()) return;
    if (rememberMe === false) {
      localStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      sessionStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, token);
      return;
    }
    if (rememberMe === true) {
      sessionStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, token);
      return;
    }
    this.getActiveStorage().setItem(STORAGE_KEYS.ACCESS_TOKEN, token);
  }

  static removeAccessToken(): void {
    localStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    sessionStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  }

  static getRefreshToken(): string | null {
    return (
      normalizeToken(localStorageService.getRawItem(STORAGE_KEYS.REFRESH_TOKEN)) ??
      normalizeToken(sessionStorageService.getRawItem(STORAGE_KEYS.REFRESH_TOKEN))
    );
  }

  static setRefreshToken(token: string, rememberMe?: boolean): void {
    if (typeof token !== 'string' || !token.trim()) return;
    if (rememberMe === false) {
      localStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
      sessionStorageService.setItem(STORAGE_KEYS.REFRESH_TOKEN, token);
      return;
    }
    if (rememberMe === true) {
      sessionStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
      localStorageService.setItem(STORAGE_KEYS.REFRESH_TOKEN, token);
      return;
    }
    this.getActiveStorage().setItem(STORAGE_KEYS.REFRESH_TOKEN, token);
  }

  static removeRefreshToken(): void {
    localStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    sessionStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  }

  static getUser(): UserProfile | null {
    const localCandidate = localStorageService.getItem<unknown>(STORAGE_KEYS.USER_PROFILE);
    if (isValidUserProfile(localCandidate)) {
      return localCandidate;
    }
    const sessionCandidate = sessionStorageService.getItem<unknown>(STORAGE_KEYS.USER_PROFILE);
    if (isValidUserProfile(sessionCandidate)) {
      return sessionCandidate;
    }
    return null;
  }

  static setUser(user: UserProfile, rememberMe?: boolean): void {
    if (!isValidUserProfile(user)) return;
    if (rememberMe === false) {
      localStorageService.removeItem(STORAGE_KEYS.USER_PROFILE);
      sessionStorageService.setItem(STORAGE_KEYS.USER_PROFILE, user);
      return;
    }
    if (rememberMe === true) {
      sessionStorageService.removeItem(STORAGE_KEYS.USER_PROFILE);
      localStorageService.setItem(STORAGE_KEYS.USER_PROFILE, user);
      return;
    }
    this.getActiveStorage().setItem(STORAGE_KEYS.USER_PROFILE, user);
  }

  static removeUser(): void {
    localStorageService.removeItem(STORAGE_KEYS.USER_PROFILE);
    sessionStorageService.removeItem(STORAGE_KEYS.USER_PROFILE);
  }

  static updateTokens(
    accessToken: string,
    refreshToken?: string | null,
    user?: UserProfile | null,
    options?: { rememberMe?: boolean },
  ): void {
    const rememberMe = this.resolveRememberMePreference(options?.rememberMe);
    this.setAccessToken(accessToken, rememberMe);
    if (typeof refreshToken === 'string' && refreshToken.trim().length > 0) {
      this.setRefreshToken(refreshToken, rememberMe);
    }
    if (user && isValidUserProfile(user)) {
      this.setUser(user, rememberMe);
    }
    this.notifyListeners('token_updated');
  }

  static saveAuthSession(
    accessToken: string,
    refreshToken: string,
    user: UserProfile,
    options?: { rememberMe?: boolean },
  ): void {
    const rememberMe = this.resolveRememberMePreference(options?.rememberMe);
    this.setAccessToken(accessToken, rememberMe);
    this.setRefreshToken(refreshToken, rememberMe);
    this.setUser(user, rememberMe);
    this.notifyListeners('login');
  }

  static clearAuth(): void {
    this.removeAccessToken();
    this.removeRefreshToken();
    this.removeUser();
    this.notifyListeners('logout');
  }

  static hasToken(): boolean {
    const token = this.getAccessToken();
    return typeof token === 'string' && token.trim().length > 0;
  }
}
