import { create } from 'zustand';
import {
  clearClientSessionArtifacts,
  isValidUserProfile,
  TokenStorage,
} from '@/core/storage';
import type { UserProfile } from '../types';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (
    tokens: { accessToken: string; refreshToken: string },
    user: UserProfile,
    options?: { rememberMe?: boolean },
  ) => void;
  updateUser: (user: UserProfile) => void;
  logout: () => void;
  initAuth: () => void;
}

function readAuthSnapshot(cleanupCorrupt: boolean = false) {
  const token = TokenStorage.getAccessToken();
  const refreshToken = TokenStorage.getRefreshToken();
  const user = TokenStorage.getUser();
  const hasValidSession = Boolean(token && isValidUserProfile(user));

  if (cleanupCorrupt && token && !isValidUserProfile(user)) {
    clearClientSessionArtifacts();
    TokenStorage.clearAuth();
    return {
      token: null,
      refreshToken: null,
      user: null,
      isAuthenticated: false,
    };
  }

  return {
    token: hasValidSession ? token : null,
    refreshToken: hasValidSession ? refreshToken : null,
    user: hasValidSession ? user : null,
    isAuthenticated: hasValidSession,
  };
}

export const useAuthStore = create<AuthState>((set) => {
  // Listen to auth storage changes (in-tab & cross-tab; TokenStorage guards window access)
  TokenStorage.onAuthChange((event) => {
    if (event === 'logout') {
      clearClientSessionArtifacts();
      set({
        token: null,
        refreshToken: null,
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    } else if (event === 'login' || event === 'token_updated') {
      const snapshot = readAuthSnapshot(false);
      set(snapshot);
    }
  });

  const initial = readAuthSnapshot(true);

  return {
    token: initial.token,
    refreshToken: initial.refreshToken,
    user: initial.user,
    isAuthenticated: initial.isAuthenticated,
    isLoading: false,

    setAuth: (tokens, user, options) => {
      if (!isValidUserProfile(user)) {
        clearClientSessionArtifacts();
        TokenStorage.clearAuth();
        set({
          token: null,
          refreshToken: null,
          user: null,
          isAuthenticated: false,
          isLoading: false,
        });
        return;
      }
      TokenStorage.saveAuthSession(tokens.accessToken, tokens.refreshToken, user, options);
      set({
        token: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user,
        isAuthenticated: true,
        isLoading: false,
      });
    },

    updateUser: (user) => {
      if (!isValidUserProfile(user)) return;
      TokenStorage.setUser(user);
      set({ user });
    },

    logout: () => {
      clearClientSessionArtifacts();
      TokenStorage.clearAuth();
      set({
        token: null,
        refreshToken: null,
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    },

    initAuth: () => {
      const snapshot = readAuthSnapshot(true);
      set(snapshot);
    },
  };
});
