# UI Crash & Runtime Error Audit Report — `lyora_web`

> **Audit Mode:** READ-ONLY (No source, test, dependency, or configuration files were modified.)  
> **Target Repository:** `d:\study\ute\4 - HK1\CongNghePhanMemMoi\Project\Lyora`  
> **Frontend Workspace:** `lyora_web/` (React `^19.3.1`, React Router `^7.5.2`, Vite `^8.3.8`, TypeScript `^5.9.3`, Zod `^4.6.7`, Zustand `^5.0.3`, TanStack Query `^5.67.2`, Socket.IO Client `^4.8.4`)  
> **Git State:** branch `main` (HEAD `f10107a`), working tree clean  
> **Audit Date:** 2027-01-01  

---

## 1. Executive Summary

A full-codebase, read-only UI crash and runtime error audit was performed across the entire `lyora_web` frontend, including cross-verification of API response shapes, interceptors, DTOs, enums, and WebSocket events against `lyora_backend`.

### Coverage Metrics

| Metric | Count | Details |
| :--- | ---: | :--- |
| **Total frontend files inspected** | **507** | `497` files in `lyora_web/src/**` (`451` non-test `.ts`/`.tsx`, `37` test files, `9` assets/CSS) + `10` root/config/public files (`package.json`, `index.html`, `vite.config.ts`, `eslint.config.js`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `.env` key names only, `public/favicon.svg`, `public/web_icon_symbol.svg`) |
| **Backend cross-checks** | **18+ modules** | All 18 corresponding NestJS controllers, key DTOs/services, `TransformResponseInterceptor`, `ApiResponseDto`, and `realtime.gateway.ts` |
| **Total React components inspected** | **459** | `278` UI/page/layout/modal/primitive components + `181` SVG icon components across `218` `.tsx` source files |
| **Total custom hooks / controllers inspected** | **60** | Core, auth, client, shared, and admin controller/query/realtime hooks |
| **Total routes inspected** | **36** | Declared in `lyora_web/src/routes/AppRoutes.tsx` (3 auth, 10 public/semi-public client, 7 auth-required client, 14 admin + 1 admin wildcard, 1 global wildcard) |
| **Total issues identified** | **62** | `UI-CRASH-001` through `UI-CRASH-062` (deduplicated by root cause) |
| **Confirmed issues** | **48** | Verified via exact source code trace, Zod v4/backend cross-check, or deterministic execution path |
| **Potential issues** | **14** | Identified via static inspection; require corrupted storage, malformed payloads, schema drift, or specific browser conditions |
| **Unverified issues** | **0** | Note: live Chrome runtime verification was blocked (`DevToolsActivePort` missing; see Section 5) |

### Issues by Severity

| Severity | Confirmed | Potential | Unverified | Total |
| :--- | ---: | ---: | ---: | ---: |
| **CRITICAL** | 2 | 0 | 0 | **2** |
| **HIGH** | 20 | 1 | 0 | **21** |
| **MEDIUM** | 22 | 8 | 0 | **30** |
| **LOW** | 4 | 5 | 0 | **9** |
| **TOTAL** | **48** | **14** | **0** | **62** |

### Automated & Runtime Verification Summary

| Check | Command / Method | Result | Notes |
| :--- | :--- | :--- | :--- |
| **TypeScript** | `npx tsc --noEmit` | **PASS** | 0 errors |
| **ESLint** | `npm run lint` | **PASS** | 0 errors, 0 warnings (*gap:* `eslint-plugin-react-hooks` is **not** installed/configured) |
| **Production Build** | `npm run build` (`tsc -b && vite build`) | **PASS** | 707 modules, built in `506ms`; 1 chunk-size warning (`index-BsS6tGHi.js`: `536.34 kB > 500 kB`) |
| **Unit Tests** | `npm run test` (`vitest run`) | **PASS** | 37 test files, 311 tests passed (*gap:* 0 DOM/component render tests; pure Node tests) |
| **Integration Tests** | `src/tests/liveApi.test.ts` | **PARTIAL / SKIPPED** | Silently skips live assertions when `localhost:3000` is offline; no React rendering integration suite |
| **E2E Tests** | N/A | **NOT CONFIGURED** | No Playwright / Cypress / E2E test suite in repository |
| **Browser Runtime Checks** | `vite preview` + Chrome DevTools MCP | **BLOCKED** | Chrome remote debugging unavailable (`ENOENT: DevToolsActivePort`); preview server started and cleanly stopped |

---

## 2. Detailed Issue List

Every finding includes all 12 required fields: `Issue ID`, `Severity`, `Verification`, `File`, `Line`, `Component`, `Error`, `Root Cause`, `Trigger Condition`, `Impact`, `Evidence`, and `Suggested Fix`.

### CRITICAL (2 Issues)

#### UI-CRASH-001
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-001` |
| **Severity** | Critical |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/core/store/authStore.ts`, `lyora_web/src/core/guards/RoleRoute.tsx`, `lyora_web/src/core/guards/GuestRoute.tsx`, `lyora_web/src/core/storage/storageService.ts` |
| **Line** | `authStore.ts:36-53`; `RoleRoute.tsx:24-47, 79-89`; `GuestRoute.tsx:12-26`; `storageService.ts:79-83` |
| **Component** | `useAuthStore`, `resolveRoleAccess`, `RoleRoute`, `GuestRoute` |
| **Error** | `Error: Maximum update depth exceeded` / browser `history.replaceState` throttling (`SecurityError` / unrecoverable tab freeze) |
| **Root Cause** | 1) `authStore` sets `isAuthenticated: Boolean(initialToken)` without validating that `user` is a valid object with a valid `role`. 2) `storageService.getItem` catches `JSON.parse` failure and returns the raw corrupted string cast as `UserProfile` (so `user?.role` is `undefined`). 3) On `requireAuth={true}` routes (e.g., `/messages`), `RoleRoute` sees `!userRole` and redirects to `/login` with `state={{ from: location }}`; `GuestRoute` checks only `if (isAuthenticated)` (`true`) and immediately redirects back to `from` (`/messages`) causing an infinite `/messages <-> /login` ping-pong loop. 4) If `user.role` is a corrupted unknown value, visiting `/` triggers `resolveRoleAccess` redirecting to `'/'` while already on `'/'` (infinite self-redirect). |
| **Trigger Condition** | `lyora:access_token` exists in `localStorage`/`sessionStorage`, while `lyora:user_profile` is missing, malformed JSON, or contains an invalid `role`, and user visits `/messages`, `/friends`, `/me`, `/admin`, or `/`. |
| **Impact** | Application-wide unrecoverable crash/freeze; user cannot even access `/login` to re-authenticate because `GuestRoute` blocks it. |
| **Evidence** | `authStore.ts:53`: `isAuthenticated: Boolean(initialToken),` / `RoleRoute.tsx:24`: `if (requireAuth && (!isAuthenticated \|\| !userRole))` / `GuestRoute.tsx:12`: `if (isAuthenticated) { ... return <Navigate to={target} replace />; }` |
| **Suggested Fix** | Validate `user` shape in `TokenStorage.getUser()` (non-null plain object with string `id` and `role` in `['CLIENT','ADMIN','SUPER_ADMIN']`; otherwise return `null`). Compute `isAuthenticated: Boolean(token && user?.id && user?.role)` in `authStore.ts` (clearing corrupt storage on init). Check `if (isAuthenticated && user?.role)` in `GuestRoute`, and guard `RoleRoute` against redirecting to the current pathname. |

#### UI-CRASH-002
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-002` |
| **Severity** | Critical |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/core/api/apiClient.ts`, `lyora_web/src/features/auth/services/auth.service.ts`, `lyora_web/src/core/storage/tokenStorage.ts`, *(backend)* `lyora_backend/src/modules/auth/auth.service.ts` |
| **Line** | `apiClient.ts:69-73, 171-208`; `auth.service.ts:47-50, 134-182`; `tokenStorage.ts:70-110`; *(backend)* `auth.service.ts:328` |
| **Component** | `createApiClient` (response error interceptor), `AuthService.refreshSession`, `TokenStorage.setAccessToken`/`setRefreshToken` |
| **Error** | Forced unexpected logout (`401 Unauthorized: Phiên đăng nhập đã bị thu hồi hoặc hết hạn`) -> immediate `TokenStorage.clearAuth()` + cache/WebSocket wipe |
| **Root Cause** | The backend rotates refresh tokens on every `POST /auth/refresh` (rejecting reuse of the prior refresh token with `401`). The frontend maintains **two independent refresh mutexes**: `apiClient.ts` (`isRefreshing` using raw `axios.post`) and `AuthService.refreshSession` (`refreshInFlight`, invoked automatically on `ClientLayout` mount via `useRefreshSessionMutation`). When both fire concurrently with the same refresh token `RT1`, if `apiClient` wins first it calls `TokenStorage.setAccessToken()` / `setRefreshToken()` without notifying listeners or incrementing `authService.sessionEpoch` (and leaves `useAuthStore.token` stale). Milliseconds later, `authService.refreshSession()` receives `401` for rotated `RT1`, sees `epoch === this.sessionEpoch`, and calls `clearClientSessionArtifacts(); TokenStorage.clearAuth();`, wiping out the valid new session. |
| **Trigger Condition** | Reloading the app or resuming a tab after the access token expires while `ClientLayout` mounts and triggers both `useRefreshSessionMutation` and authenticated queries simultaneously. |
| **Impact** | Logged-in users across the entire app are randomly kicked out to `/login` with all caches/state wiped. |
| **Evidence** | `apiClient.ts:171-187`: `const refreshResponse = await axios.post(..., AUTH_REFRESH, { refreshToken: currentRefreshToken }); TokenStorage.setAccessToken(accessToken);` / `auth.service.ts:147-171`: `if (isApiError(err) && (err.statusCode === 401 \|\| err.statusCode === 403)) { clearClientSessionArtifacts(); TokenStorage.clearAuth(); }` |
| **Suggested Fix** | Consolidate token refresh into a **single shared refresh coordinator/mutex** used by both `apiClient`'s 401 interceptor and `AuthService.refreshSession()`. Emit `'token_updated'` when tokens rotate so `useAuthStore` stays synchronized. |

---

### HIGH (21 Issues)

#### UI-CRASH-003
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-003` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/routes/AppRoutes.tsx` |
| **Line** | `114-425` |
| **Component** | `router`, `AppRoutes` |
| **Error** | Unstyled React Router v7 default English error screen (`Unexpected Application Error! ... Hey developer 👋 You can provide a way better UX...`) |
| **Root Cause** | `AppProviders` wraps `<AppRoutes />` in `<ErrorBoundary>`, but `AppRoutes` uses `createBrowserRouter` (`RouterProvider`) with **no `errorElement` / `ErrorBoundary`** configured on any route. React Router's internal `DefaultErrorComponent` intercepts all route render throws and `React.lazy()` chunk rejections before they can bubble up to `AppProviders`'s `<ErrorBoundary>`. |
| **Trigger Condition** | Any uncaught exception during render inside any route view, or a failed lazy chunk load (`TypeError: Failed to fetch dynamically imported module`) after deployment / network drop. |
| **Impact** | All 36 routes bypass the Vietnamese `ErrorBoundary` and show raw English developer debug UI with no reload/home recovery controls. |
| **Evidence** | `AppRoutes.tsx:114-125`: `export const router = createBrowserRouter([{ path: ROUTES.AUTH.LOGIN, element: <GuestRoute />, children: [...] }, ...]);` (zero `errorElement` declarations anywhere in file). |
| **Suggested Fix** | Wrap all routes under a root route with a custom Vietnamese `errorElement` using `useRouteError()`, offering reload and home navigation plus chunk-load recovery messaging. |

#### UI-CRASH-004
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-004` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/core/storage/storageService.ts`, `lyora_web/src/core/storage/tokenStorage.ts`, `lyora_web/src/core/utils/jwt.ts` |
| **Line** | `storageService.ts:9-13, 79-83, 90-94`; `tokenStorage.ts:64-68, 117-121, 162-165`; `jwt.ts:5-7` |
| **Component** | `WebStorageWrapper.getItem`, `WebStorageWrapper.setItem`, `TokenStorage.hasToken`, `getSessionIdFromToken` |
| **Error** | `TypeError: token.trim is not a function`, `TypeError: token?.split is not a function`, `TypeError: Converting circular structure to JSON`, or literal `"undefined"` persisted in storage |
| **Root Cause** | 1) `WebStorageWrapper.getItem` unconditionally runs `JSON.parse(raw)` even for string values (like tokens), so `"12345"`, `"true"`, or `"{}"` parse to non-strings cast as `string`. 2) Conversely, on malformed JSON for object keys (`UserProfile`), it returns the raw string cast as `T`. 3) In `WebStorageWrapper.setItem` (line 92), `JSON.stringify(value)` is **outside** `try/catch` (unlike `MemoryStorageService`), throwing on circular objects and coercing `undefined` to the string `"undefined"`. |
| **Trigger Condition** | Corrupted/tampered browser storage values (numeric/boolean token string or truncated JSON `user_profile`), or calling `setItem` with `undefined`/non-serializable objects. |
| **Impact** | Startup crashes, auth check crashes, session revocation failure, or logout failure across the app. |
| **Evidence** | `storageService.ts:82-83, 92`: `try { return JSON.parse(raw) as T; } catch { return raw as unknown as T; }` / `const serialized = typeof value === 'string' ? value : JSON.stringify(value);` / `tokenStorage.ts:164`: `return Boolean(token && token.trim().length > 0);` |
| **Suggested Fix** | Move `JSON.stringify` inside `try/catch` (ignoring/removing `undefined`), expose separate raw-string vs validated-JSON readers, add runtime checks in `TokenStorage`, and guard `typeof token === 'string'` in `getSessionIdFromToken`. |

#### UI-CRASH-005
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-005` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/client-layout.controller.ts`, `lyora_web/src/ui/client/ClientLayout.tsx` |
| **Line** | `client-layout.controller.ts:163-166, 482-492`; `ClientLayout.tsx:169` |
| **Component** | `useClientLayoutController`, `ClientLayout` |
| **Error** | `TypeError: controller.recentSearches.map is not a function` / `TypeError: previous.filter is not a function` |
| **Root Cause** | `localStorageService.getItem` returns raw `string` on `JSON.parse` failure and returns any valid non-array JSON (`{}`, `123`, `"foo"`). Unlike `loadAccessibilityPrefs()`, `recentSearches` does not validate `Array.isArray(...)` or element string types. |
| **Trigger Condition** | Corrupted or non-array value stored under `lyora:lyora_search_history` in `localStorage`, then focusing the header search input or submitting a search. |
| **Impact** | Uncaught render exception crashes the entire `ClientLayout` shell across every client page. Combined with `UI-CRASH-003`, displays React Router's `Unexpected Application Error!`. |
| **Evidence** | `client-layout.controller.ts:163-166`: `const [recentSearches, setRecentSearches] = useState<string[]>(() => localStorageService.getItem<string[]>(SEARCH_HISTORY_STORAGE_KEY) ?? []);` / `ClientLayout.tsx:169`: `controller.recentSearches.map((query) => ( ... ))` |
| **Suggested Fix** | Validate: `const raw = localStorageService.getItem<unknown>(SEARCH_HISTORY_STORAGE_KEY); return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];`. |

#### UI-CRASH-006
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-006` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/post-feed.controller.ts` |
| **Line** | `186-188, 827, 839-850` |
| **Component** | `usePostFeedController` (`hasSavedDraft`, `handleRestoreDraft`) |
| **Error** | `TypeError: Cannot read properties of undefined (reading 'trim')` or `TypeError: (...).trim is not a function` |
| **Root Cause** | `storageService.getItem` returns a raw `string` on malformed JSON. In `handleRestoreDraft`, `draft` is truthy (string), `draft.content` is `undefined`, and `setComposerContent(undefined)` crashes on the next render/`useEffect` (`composerContent.trim()`). If stored JSON has non-string `content`, line 187 throws immediately on mount. |
| **Trigger Condition** | Corrupted JSON or invalid schema under `lyora:post-composer-draft` (or group draft key), then visiting Home/Group/Hashtag feed or clicking "Khôi phục". |
| **Impact** | Crashes `HomeView`, `GroupDetailView`, `HashtagFeedView`, or `SearchResultsView`. |
| **Evidence** | `post-feed.controller.ts:186-188`: `const [hasSavedDraft, setHasSavedDraft] = useState(() => (localStorageService.getItem<ComposerDraft>(draftStorageKey)?.content ?? '').trim().length > 0);` / `844`: `setComposerContent(draft.content);` |
| **Suggested Fix** | Add a `loadComposerDraft(key)` helper verifying `draft && typeof draft === 'object' && typeof draft.content === 'string'`, validating `visibility`, and checking `Array.isArray` for `taggedUsers`/`mentions`. |

#### UI-CRASH-007
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-007` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/core/api/apiClient.ts` |
| **Line** | `94, 151-161, 179, 183-204` |
| **Component** | `createApiClient` (response error interceptor) |
| **Error** | `TypeError: Cannot destructure property 'accessToken' of 'refreshResponse.data.data' as it is undefined.`; raw `AxiosError` escaping `isApiError()`; redundant refresh loop |
| **Root Cause** | 1) Line 183 destructures `refreshResponse.data.data` without checking `refreshResponse.data?.data?.accessToken`. 2) Queued requests in `if (isRefreshing)` (lines 151-160) never set `originalRequest._retry = true` before replaying, re-entering refresh up to 5 times if the new token still returns 401. 3) `processQueue(...)` rejects queued requests with raw `Error`/`AxiosError` instead of `buildApiError(...)`, breaking downstream `isApiError(err)` checks. |
| **Trigger Condition** | Concurrent API requests hit `401` simultaneously and token refresh fails or returns a non-JSON 200 (proxy/CDN error page). |
| **Impact** | Unhandled `TypeError` / `"undefined"` token persisted, refresh storms, and unlocalized English errors on concurrent requests. |
| **Evidence** | `apiClient.ts:151-160, 183, 198`: `return client(originalRequest); // missing _retry` / `const { accessToken, refreshToken: newRefreshToken } = refreshResponse.data.data;` / `processQueue(refreshErr, null);` |
| **Suggested Fix** | Set `originalRequest._retry = true` on queued requests, verify `typeof refreshResponse.data?.data?.accessToken === 'string'` before storing, and reject `failedQueue` with normalized `buildApiError(error)`. |

#### UI-CRASH-008
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-008` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/messages/components/NewGroupChatModal.tsx`, `lyora_web/src/ui/admin/posts/admin-posts.controller.ts` |
| **Line** | `NewGroupChatModal.tsx:60, 79, 101, 116`; `admin-posts.controller.ts:1445-1448` |
| **Component** | `NewGroupChatModal`, `useAdminPostsController.handlePickComposerMedia` (`AdminCreatePostModal`) |
| **Error** | `TypeError: crypto.randomUUID is not a function` |
| **Root Cause** | Both locations call `crypto.randomUUID()` directly without feature detection. Browsers only expose `crypto.randomUUID()` in Secure Contexts (HTTPS or `localhost`), unlike `useRealtimeConversationChat.ts:107` and `useAiRealtimeChat.ts:62` which guard it safely. |
| **Trigger Condition** | Opening "Tạo nhóm chat" in `MessagesPage` (or picking media in "Đăng bài quản trị" on `/admin/posts`) over non-HTTPS non-localhost HTTP (e.g., LAN IP `http://192.168.x.x:5173`, HTTP staging, or WebView). |
| **Impact** | Uncaught exception crashes `MessagesPage` (`NewGroupChatModal`) or breaks admin official post media attachments. |
| **Evidence** | `NewGroupChatModal.tsx:60`: `setIdempotencyKey(crypto.randomUUID());` / `admin-posts.controller.ts:1446`: ``const localId = `admin-media-${crypto.randomUUID()}`;`` |
| **Suggested Fix** | Extract a shared `generateSafeId()` helper using `typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : \`${Date.now()}-${Math.random().toString(36).slice(2, 10)}\``. |

#### UI-CRASH-009
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-009` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/messages/components/ConversationWorkspace.tsx`, `lyora_web/src/ui/client/messages/messages.controller.ts`, `lyora_web/src/features/conversations/repositories/conversation.repository.ts` |
| **Line** | `ConversationWorkspace.tsx:43, 183, 229`; `messages.controller.ts:88, 476-502`; `conversation.repository.ts:111` |
| **Component** | `ConversationWorkspace`, `useMessagesController`, `conversationRepository.getConversationDetail` |
| **Error** | `TypeError: Cannot read properties of undefined (reading 'startsWith')` |
| **Root Cause** | `messages.controller.ts` forwards the raw `?conversationId=` query param to `useConversationDetailQuery` without format validation. `conversationRepository.getConversationDetail(id)` interpolates `${id}` unencoded into `/conversations/${id}`. Crafted values like `invitations%2Fpending` hit `@Get('invitations/pending')`, returning `200 OK` with `data: []` (truthy!), bypassing `if (isError \|\| !conversation)` and crashing on `conversation.id.startsWith('temp-')`. |
| **Trigger Condition** | Directly navigating to `/messages?conversationId=invitations%2Fpending` (or `..%2Fposts`). |
| **Impact** | Hard runtime crash of `MessagesPage` on load. |
| **Evidence** | `ConversationWorkspace.tsx:43, 183`: `if (isError \|\| !conversation) { ... }` / `{!conversation.id.startsWith('temp-') && (` |
| **Suggested Fix** | Guard `!conversation \|\| typeof conversation.id !== 'string'` in `ConversationWorkspace.tsx`, encode `encodeURIComponent(id)` in `conversationRepository.getConversationDetail` (and sibling `:id` calls), and validate UUID/`temp-` format before querying. |

#### UI-CRASH-010
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-010` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/messages/MessagesPage.tsx`, `lyora_web/src/ui/client/messages/messages.controller.ts` |
| **Line** | `MessagesPage.tsx:31-35, 110-121`; `messages.controller.ts:801-842` |
| **Component** | `MessagesPage`, `useMessagesController` |
| **Error** | Full-screen opaque `z-50` empty overlay locks mobile UI with no close button |
| **Root Cause** | `handleSelectConversation` and `handleSelectSupportConversation` do not reset `isInfoPanelOpen`. `MessagesPage` renders `<div className="fixed inset-y-0 right-0 z-50 w-full ... bg-card">` whenever `controller.isInfoPanelOpen && hasAnySelection`, even when `ConversationInfoPanel` / `SupportConversationInfoPanel` returns `null` (while loading or on 404/error). |
| **Trigger Condition** | Open the info panel in a conversation, then switch to another conversation (or Back/Forward) whose detail query is loading or fails. |
| **Impact** | On mobile/viewports `< 1024px`, the empty overlay completely traps the user until page reload. On desktop, renders an empty 360–400px blank column. |
| **Evidence** | `MessagesPage.tsx:110-121`: `{controller.isInfoPanelOpen && hasAnySelection && (<div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 lg:static ... bg-card"> ... <ConversationInfoPanel ... /></div>)}` |
| **Suggested Fix** | Gate overlay rendering on loaded conversation existence (`isAiChannelSelected \|\| Boolean(activeSupportConversation) \|\| Boolean(activeConversation)`) and call `setIsInfoPanelOpen(false)` when switching conversations. |

#### UI-CRASH-011
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-011` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/core/websocket/WebSocketService.ts` |
| **Line** | `39-61, 157-182` |
| **Component** | `WebSocketService.connect`, `WebSocketService.waitForConnection` |
| **Error** | `Error: Kết nối realtime quá thời gian chờ.` (8-second timeout rejection) and stale `'DISCONNECTED'` status |
| **Root Cause** | `connect()` only guards `this.socket?.connected`, not `this.status === 'CONNECTING'`. A concurrent `connect()`/`waitForConnection()` disconnects Socket #1 without `removeAllListeners()` and overwrites `this.socket` with Socket #2. Caller #1's `.once('connect')` listener stays bound to dead Socket #1 (timing out after 8s), and Socket #1's `'disconnect'` event can overwrite `this.status` to `'DISCONNECTED'` while Socket #2 is connecting/connected. |
| **Trigger Condition** | Two components or realtime actions call `connect()`, `request()`, or `emitWithAck()` concurrently while the socket handshake is still in progress. |
| **Impact** | Spurious 8-second realtime request failures, wasted handshakes, and desynced connection status indicators. |
| **Evidence** | `WebSocketService.ts:39-46`: `if (typeof window === 'undefined' \|\| this.socket?.connected) return; ... this.socket?.disconnect(); this.setStatus('CONNECTING'); this.socket = io(...);` |
| **Suggested Fix** | Return early in `connect()` if `this.socket && (this.socket.connected \|\| this.status === 'CONNECTING')`. Call `oldSocket.removeAllListeners(); oldSocket.disconnect();` before replacing a socket. |

#### UI-CRASH-012
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-012` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/shared/useRealtimeConversationChat.ts`, `lyora_web/src/ui/shared/ai-chat/useAiRealtimeChat.ts` |
| **Line** | `useRealtimeConversationChat.ts:742-867`; `useAiRealtimeChat.ts:555-680` |
| **Component** | `useRealtimeConversationChat.handleStartRecording`, `useAiRealtimeChat.handleStartRecording` |
| **Error** | Permanent live microphone leak, leaked `AudioContext` (`DOMException` limit), leaked `setInterval`/60fps `rAF` after unmount, unrevoked `blob:` URL, or UI stuck in "Đang thu âm" |
| **Root Cause** | 1) `isRecordingAudio` only becomes `true` *after* `await getUserMedia()` resolves, with no synchronous `isStartingRef`. 2) No mounted/session-token check after `await getUserMedia()`. 3) Neither hook attaches `recorder.onerror` or track `onended` listeners. |
| **Trigger Condition** | Double-clicking Mic while permission prompt is pending, switching conversation/navigating away before granting permission, or hardware mic disconnect mid-recording. |
| **Impact** | Active microphone indicator stuck on, runaway background timers/rAFs, `AudioContext` exhaustion, or frozen recording UI. |
| **Evidence** | `useRealtimeConversationChat.ts:742-757, 848-851`: `if (isLocked \|\| isRecordingAudio) return; ... const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); ... recorder.start(200); setIsRecordingAudio(true);` |
| **Suggested Fix** | Add `isStartingRecordingRef` + `recordingSessionRef` (bumped on switch/unmount); stop all `stream.getTracks()` if stale after `await getUserMedia`; attach `recorder.onerror` and `track.onended` cleanup handlers. |

#### UI-CRASH-013
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-013` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/posts/AdminPostAppealHistoryModal.tsx`, `lyora_web/src/ui/admin/posts/AdminPostsView.tsx`, `lyora_web/src/ui/admin/posts/admin-posts.controller.ts` *(cross-ref: `AdminDialog.tsx:83`, `ConfirmModal.tsx:39-43`)* |
| **Line** | `AdminPostAppealHistoryModal.tsx:107-113, 253-262`; `AdminPostsView.tsx:634-644`; `admin-posts.controller.ts:897-899` |
| **Component** | `AdminPostAppealHistoryModal`, `AdminPostsView`, `useAdminPostsController.handleRequestRestoreAppeal` |
| **Error** | Functional UI deadlock — clicking "Khôi phục bài viết" displays no visible confirmation dialog and leaves it unclickable |
| **Root Cause** | `AdminPostAppealHistoryModal` uses `<AdminDialog>` calling native `dialog.showModal()` (browser **Top Layer**, making the rest of the DOM `inert`). `handleRequestRestoreAppeal` sets `restoreAppealTarget` without closing `appealHistoryTarget`, while `<ConfirmModal>` renders a plain `<div className="fixed inset-0 z-50">` trapped behind the Top Layer. |
| **Trigger Condition** | Open `/admin/posts?tab=appeals` -> "Xem lịch sử khiếu nại (N)" -> click "Khôi phục bài viết" on a `PENDING` round. |
| **Impact** | Admins cannot restore appealed posts from appeal history; closing the history modal later reveals the hidden confirmation modal unexpectedly. |
| **Evidence** | `AdminPostAppealHistoryModal.tsx:107`: `<AdminDialog open={isOpen} ...>` / `AdminPostsView.tsx:634`: `<ConfirmModal isOpen={Boolean(controller.restoreAppealTarget)} ... />` |
| **Suggested Fix** | Either close `appealHistoryTarget` before setting `restoreAppealTarget`, or migrate `ConfirmModal` to native `<dialog>.showModal()` (or render confirmation inside `<AdminDialog>`). |

#### UI-CRASH-014
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-014` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/admin-layout.controller.ts`, `lyora_web/src/ui/admin/AdminLayout.tsx` |
| **Line** | `admin-layout.controller.ts:364-371`; `AdminLayout.tsx:45, 98` |
| **Component** | `useAdminLayoutController.handleMarkAllNotificationsRead`, `AdminLayout` |
| **Error** | Unhandled `Promise` rejection (`unhandledrejection`) with silent optimistic rollback and zero error feedback |
| **Root Cause** | `await markAllReadMutation.mutateAsync()` lacks `try/catch` (unlike `handleSelectNotification` right above it at lines 346-352). `AdminLayout.tsx` invokes it as `() => void ctrl.handleMarkAllNotificationsRead()`. |
| **Trigger Condition** | Click "Đánh dấu tất cả đã đọc" in admin header popover or `AdminNotificationsModal` when network fails or backend returns 401/500. |
| **Impact** | Unhandled rejection in runtime telemetry/console and silent failure confusing admins. |
| **Evidence** | `admin-layout.controller.ts:364-371`: `if (...) return; await markAllReadMutation.mutateAsync();` |
| **Suggested Fix** | Wrap `mutateAsync()` in `try/catch` and call `toast.error(...)` on failure. |

#### UI-CRASH-015
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-015` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/shared/ChatForwardMessageModal.tsx`, `lyora_web/src/ui/shared/useRealtimeConversationChat.ts` |
| **Line** | `ChatForwardMessageModal.tsx:130-141, 194-196`; `useRealtimeConversationChat.ts:1564-1595` |
| **Component** | `ChatForwardMessageModal.handleSend`, `useRealtimeConversationChat.handleForwardMessageToTarget` |
| **Error** | Unhandled `Promise` rejection (if caller rejects) **or** false disabled `"Đã gửi"` state after failure (when caller swallows error) |
| **Root Cause** | Contract mismatch: `ChatForwardMessageModal.handleSend` uses `try/finally` with no `catch` (assuming throw on failure), while `useRealtimeConversationChat.handleForwardMessageToTarget` catches & swallows exceptions, causing `await onForwardToTarget(...)` to resolve and execute `setSentKeys((prev) => ({ ...prev, [key]: true }))`. |
| **Trigger Condition** | Forwarding a message fails (network drop, locked conversation, permission denied). |
| **Impact** | Either unhandled rejection or button turns into disabled `"Đã gửi"` right after an error toast, preventing retry. |
| **Evidence** | `ChatForwardMessageModal.tsx:134-140`: `try { await onForwardToTarget(message, target); setSentKeys((prev) => ({ ...prev, [key]: true })); } finally { setSendingTargetKey(null); }` |
| **Suggested Fix** | Add `catch` in `ChatForwardMessageModal.handleSend`, and return `boolean` (or rethrow) from `handleForwardMessageToTarget` on failure. |

#### UI-CRASH-016
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-016` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/videos/VideoCompanionPanel.tsx`, `lyora_web/src/ui/client/videos/videos.controller.ts` |
| **Line** | `VideoCompanionPanel.tsx:163-196, 548-596`; `videos.controller.ts:397-419` |
| **Component** | `VideoCompanionPanel`, `useVideosController` (`reactionsModalTarget`) |
| **Error** | Silent UI failure — paginated comments never render; reactions modal fails to open for paginated comments |
| **Root Cause** | 1) `VideoCompanionPanel` computes `visibleComments = isCurrentActivePost ? controller.activePostComments : post.comments`, checks `visibleComments.length === 0`, but builds `rootComments` and `repliesByParentId` from **`post.comments`** instead of **`visibleComments`**. 2) `videos.controller.ts:400` searches `reactionsPopover.commentId` only inside `reactionsModalPost.comments` instead of `activePostComments`. |
| **Trigger Condition** | Viewing a video post with more comments than inline preview and clicking "Xem thêm bình luận", or opening reactions on a paginated comment. |
| **Impact** | Comment pagination and paginated comment reactions in `/videos` are completely broken. |
| **Evidence** | `VideoCompanionPanel.tsx:164, 179-184`: `const visibleComments = isCurrentActivePost ? controller.activePostComments : post.comments; ... for (const comment of post.comments) {` |
| **Suggested Fix** | Build `rootComments`/`repliesByParentId` from `visibleComments` (dependency `[visibleComments]`). In `videos.controller.ts:400`, search `activePostComments` when `reactionsModalPost.id === activePost?.id`. |

#### UI-CRASH-017
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-017` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/search/SearchResultsView.tsx` |
| **Line** | `156-164, 204-223` |
| **Component** | `SearchResultsView` |
| **Error** | Complete blank results area below search header (no results, no empty state, no error) |
| **Root Cause** | When `controller.isHashtagSearch` is `true` (e.g., `/search?q=%23lyora`), the tab bar still renders `'people'` and `'groups'` tabs. Selecting either sets all 4 visibility flags (`showPeople`, `showGroups`, `showHashtags`, `showPosts`) to `false` simultaneously. |
| **Trigger Condition** | Searching any `#hashtag` in `/search` and clicking "Mọi người" or "Hội nhóm" (or directly visiting `/search?q=%23lyora&tab=people`). |
| **Impact** | Completely blank search screen with zero guidance or empty state. |
| **Evidence** | `SearchResultsView.tsx:156-164`: `const showPeople = !controller.isHashtagSearch && ...; const showGroups = ... && !controller.isHashtagSearch && ...; const showHashtags = activeTab === 'all' \|\| activeTab === 'hashtags'; const showPosts = activeTab === 'all' \|\| activeTab === 'posts';` |
| **Suggested Fix** | Hide `'people'` and `'groups'` tabs when `controller.isHashtagSearch` is true, and coerce `activeTab` to `'all'` in `search.controller.ts` for invalid hashtag tab params. |

#### UI-CRASH-018
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-018` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/post-feed.controller.ts`, `lyora_web/src/ui/client/post-detail/post-detail.controller.ts`, `lyora_web/src/ui/client/videos/videos.controller.ts`, `lyora_web/src/ui/client/home/post-edit-modal.controller.ts` *(triggers: `PostCard.tsx:774`, `ClientPostDetailView.tsx:1185`, `VideoCompanionPanel.tsx:673`)* |
| **Line** | `post-feed.controller.ts:854, 1226-1260`; `post-detail.controller.ts:570-605`; `videos.controller.ts:947-985`; `post-edit-modal.controller.ts:502` |
| **Component** | `handleSubmitComment`, `handleSubmitPost`, `handleSubmitEdit` |
| **Error** | Duplicate posts/comments, duplicate media uploads, and revoked `blob:` URL sent to backend |
| **Root Cause** | Textareas submit via `e.currentTarget.form?.requestSubmit()` on `Enter`, which per HTML spec fires `onSubmit` even when `<button type="submit">` is `disabled`. None of the submit handlers check `isPending` at entry. A second submit after the first clears `commentPendingFileRef` sends the local `blob:` URL directly to `createCommentMutation`. |
| **Trigger Condition** | Pressing `Enter` twice quickly on any comment input (especially with image/video attached or slow network). |
| **Impact** | Duplicate comments/posts/uploads or persisted/rejected `blob:` media URLs. |
| **Evidence** | `post-detail.controller.ts:570-574`: `const handleSubmitComment = async (e: React.FormEvent) => { e.preventDefault(); if (!requireAuthForAction()) return; if (!post) return;` (no `isPending` guard). |
| **Suggested Fix** | Guard all submit handlers with a synchronous ref lock or `if (isSubmitting) return;` AND guard `requestSubmit()` in `onKeyDown` with `if (!controller.isSubmittingComment)`. |

#### UI-CRASH-019
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-019` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/features/groups/models/group.model.ts`, `lyora_web/src/features/groups/services/group.service.ts`, `lyora_web/src/ui/client/groups/group-detail.controller.ts`, *(backend)* `lyora_backend/src/modules/groups/groups.service.ts` |
| **Line** | `group.model.ts:36-40, 64-78`; `group.service.ts:89-97`; `group-detail.controller.ts:692-698`; *(backend)* `groups.service.ts:415-426` |
| **Component** | `updateGroupSchema`, `GroupService.updateGroup`, `useGroupDetailController.handleSaveGroupMedia` |
| **Error** | Silent data corruption & privacy/moderation bypass (verified live on `zod@4.6.7`) — `PRIVATE` groups silently flipped to `PUBLIC` and approval flags reset to `false`/`OPEN` |
| **Root Cause** | `baseGroupObjectSchema` defines `.default('PUBLIC')` (`privacy`), `.default('OPEN')` (`joinPolicy`), and `.default(false)` (`requirePostApproval`). In Zod, `.partial()` preserves `.default(...)` on omitted fields. Parsing `{ avatarUrl: url }` outputs `{ avatarUrl: url, privacy: 'PUBLIC', joinPolicy: 'OPEN', requirePostApproval: false }`, and the backend applies every defined field in `PATCH /groups/:id`. |
| **Trigger Condition** | Owner/admin of a `PRIVATE` group (or group with join/post approval enabled) updates only the group's avatar or cover image. |
| **Impact** | Exposes private group content publicly and silently disables member/post moderation. |
| **Evidence** | `group.model.ts:36-40, 64`: `privacy: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'), ... export const updateGroupSchema = baseGroupObjectSchema.partial()` / `group-detail.controller.ts:697`: `payload: mode === 'avatar' ? { avatarUrl: url } : { coverUrl: url }` |
| **Suggested Fix** | Remove `.default(...)` from `baseGroupObjectSchema` (keep defaults in form state or `createGroupSchema`) so `updateGroupSchema` leaves omitted keys `undefined`. |

#### UI-CRASH-020
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-020` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | *(backend)* `lyora_backend/src/modules/friends/friends.controller.ts`, `lyora_backend/src/common/interceptors/transform.interceptor.ts`; *(frontend)* `lyora_web/src/features/friends/services/friends.service.ts` |
| **Line** | *(backend)* `friends.controller.ts:74-82`, `transform.interceptor.ts:24-28, 55-62`; *(frontend)* `friends.service.ts:124-182` |
| **Component** | `FriendsController.getSuggestions` <-> `FriendsService.getSuggestions` / `FriendsView` / `NearbyLocationBar` |
| **Error** | API response shape mismatch — `viewerContext` stripped from every `GET /friends/suggestions` response |
| **Root Cause** | `FriendsController.getSuggestions` returns `FriendSuggestionsPageDto` (`{ items, meta, viewerContext }`) raw without wrapping in `new ApiResponseDto(...)`. `TransformResponseInterceptor` matches `'items' in val && 'meta' in val` and rewrites it to `new ApiResponseDto(true, msg, data.items, data.meta)`, silently dropping `viewerContext`. Frontend receives an array and substitutes `defaultViewerContext` (`hasNearbyLocation: false`, `isNearbyDiscoverable: false`, `locationLabel: null`). |
| **Trigger Condition** | Every `GET /friends/suggestions` request (initial load, mode switch, refresh, pagination). |
| **Impact** | `FriendsView.tsx:642` and `NearbyLocationBar.tsx:34,68,112` never reflect enabled nearby location/discoverability state even after `PUT /friends/suggestions/location` succeeds. |
| **Evidence** | `friends.controller.ts:74-82`: `return this.friendsService.getSuggestionsPage(currentUser.id, query);` / `transform.interceptor.ts:61`: `return new ApiResponseDto<T>(true, responseMessage, data.items, data.meta);` |
| **Suggested Fix** | Return `new ApiResponseDto(true, 'Lấy gợi ý kết bạn thành công', result, result.meta)` in `FriendsController.getSuggestions`. |

#### UI-CRASH-021
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-021` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/features/posts/hooks/use-admin-posts.query.ts`, `lyora_web/src/ui/admin/posts/admin-posts.controller.ts` |
| **Line** | `use-admin-posts.query.ts:315-333`; `admin-posts.controller.ts:298-311` |
| **Component** | `useAdminPostModerationReviewsQuery` |
| **Error** | `params.reviewId` silently dropped from API request and React Query cache key |
| **Root Cause** | `normalized` copies `page`, `limit`, `status`, `severity`, `actionType`, and `search`, omitting `reviewId`. |
| **Trigger Condition** | Admin follows a deep link or notification to `/admin/posts?tab=ai-reviews&reviewId=<uuid>`. |
| **Impact** | Backend returns unfiltered page 1 instead of the targeted AI moderation review. |
| **Evidence** | `use-admin-posts.query.ts:319-326`: `const normalized: AdminPostModerationReviewsQueryParams = { page: ..., limit: ..., status: ..., severity: ..., actionType: ..., search: ... };` (no `reviewId`). |
| **Suggested Fix** | Add `reviewId: params.reviewId?.trim() || undefined` to `normalized`. |

#### UI-CRASH-022
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-022` |
| **Severity** | High |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/shared/useRealtimeConversationChat.ts` |
| **Line** | `1138-1174, 1218-1236` |
| **Component** | `useRealtimeConversationChat` (`handleSendMessage`, `handleRetryFailedMessage`) |
| **Error** | Dead "Thử lại" (Retry) button on failed first message in draft conversation mode |
| **Root Cause** | When `draftStart.resolveRealConversationId()` rejects or returns `null`, `handleSendMessage` marks optimistic messages `deliveryStatus: 'FAILED'` (rendering the Retry button) and returns **without** inserting the jobs into `failedJobsRef`. Clicking Retry looks up `failedJobsRef.current.get(clientMsgId)` -> `undefined` -> silent no-op. |
| **Trigger Condition** | Network or server error when sending the first message in a draft conversation (`beginDraftConversation`). |
| **Impact** | Users cannot retry failed first messages in new conversations; must delete and re-type. |
| **Evidence** | `useRealtimeConversationChat.ts:1153`: `toast.error(msg); return; // failedJobsRef.current.set(...) never called` / `1221-1222`: `const job = failedJobsRef.current.get(clientMsgId); if (!job) return;` |
| **Suggested Fix** | Persist the failed draft job (including conversation-creation resolver) in `failedJobsRef` before returning, or hide Retry when no real conversation exists. |

#### UI-CRASH-023
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-023` |
| **Severity** | High |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/ChatMessageReactionBar.tsx`, `lyora_web/src/ui/shared/ChatMessageReactionsModal.tsx`, `lyora_web/src/ui/shared/useRealtimeConversationChat.ts`, `lyora_web/src/ui/shared/useGlobalMessageUnreadRealtime.ts` |
| **Line** | `ChatMessageReactionBar.tsx:84-96, 291`; `ChatMessageReactionsModal.tsx:72-97, 171, 210`; `useRealtimeConversationChat.ts:420-433`; `useGlobalMessageUnreadRealtime.ts:128-141` |
| **Component** | `ChatMessageReactionBar`, `ChatMessageReactionsModal`, `message.reaction.updated` WS handlers |
| **Error** | `TypeError: Cannot read properties of undefined/null (reading 'slice' \| 'charAt' \| 'localeCompare' \| 'LIKE'...)` |
| **Root Cause** | Both WS handlers check only `!payload.reactions` without verifying `Array.isArray(payload.reactions.reactors)` or `payload.reactions.breakdown`. Components directly call `reactions.reactors.slice(0, 3)`, `summary.breakdown[opt.type]`, `b.lastReactedAt.localeCompare(a.lastReactedAt)`, and `reactor.fullName.charAt(0)` without nullish guards. |
| **Trigger Condition** | A reactor user record has `fullName: null/undefined`, or a partial/malformed `message.reaction.updated` payload omits `reactors`, `breakdown`, or `lastReactedAt`. |
| **Impact** | Uncaught render error unmounts the conversation workspace or reactions modal. |
| **Evidence** | `ChatMessageReactionsModal.tsx:92-95, 210`: `.filter((r) => (r.breakdown[activeTab] ?? 0) > 0).sort((a, b) => ... \|\| b.lastReactedAt.localeCompare(a.lastReactedAt))` / `const initial = reactor.fullName.charAt(0).toUpperCase() \|\| 'L';` |
| **Suggested Fix** | Guard `Array.isArray(reactions?.reactors)`, optional-chain `breakdown?.[type]`, `(b.lastReactedAt ?? '').localeCompare(a.lastReactedAt ?? '')`, and `(reactor.fullName \|\| 'Người dùng Lyora').charAt(0)`. |

---
### MEDIUM (30 Issues)

#### UI-CRASH-024
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-024` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/vite.config.ts`, `lyora_web/src/routes/AppRoutes.tsx` |
| **Line** | `vite.config.ts:18-51`; `AppRoutes.tsx:218-221` |
| **Component** | `server.proxy` |
| **Error** | Browser renders raw NestJS JSON (`{"statusCode":401,...}` or 404 JSON) instead of the React SPA |
| **Root Cause** | Only `/friends` defines a `bypass` checking `request.headers.accept?.includes('text/html')`. `/posts` lacks `bypass`, even though `/posts/:postId` is a registered SPA route (`LegacyPostDetailRedirect`). Same collision exists for `/auth`, `/users`, `/notifications`, `/conversations`, `/health` on direct browser navigation. |
| **Trigger Condition** | Direct URL navigation or pressing F5 on `http://localhost:5173/posts/<id>` (or sibling proxied prefixes) in Vite dev server. |
| **Impact** | Breaks SPA navigation and page refresh during development. |
| **Evidence** | `vite.config.ts:31-34`: `'/posts': { target: 'http://localhost:3000', changeOrigin: true }` (no `bypass`). |
| **Suggested Fix** | Add `bypass: (req) => (req.headers.accept?.includes('text/html') ? '/index.html' : undefined)` to all proxied non-`/api` prefixes. |

#### UI-CRASH-025
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-025` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/routes/AppRoutes.tsx`, `lyora_web/src/ui/client/profile/profile.controller.ts`, `lyora_web/src/routes/paths.ts` |
| **Line** | `AppRoutes.tsx:277-284, 419-422`; `profile.controller.ts:313-325`; `paths.ts:96-112` |
| **Component** | `router`, `useProfileController`, `isClientProfilePathname` |
| **Error** | Spurious `400 Bad Request` / `404 Not Found` API calls (`GET /users/<unknown>/profile`, `GET /posts?authorId=<non-uuid>`) on unknown routes and blocked profiles |
| **Root Cause** | Top-level dynamic route `/:userId` has higher precedence than wildcard `*`, shadowing unknown single-segment paths (including bare `/post`, `/posts`, `/hashtag`). In `profile.controller.ts`, `resolvedTargetAuthorId` falls back to raw `userId` before `profileQuery` succeeds, firing `usePostFeedController` immediately even for non-UUID segments or blocked/404 profiles. |
| **Trigger Condition** | Direct navigation to `/post`, `/hashtag`, `/posts`, `/settings`, `/foo-bar`, or any non-existent/blocked profile URL. |
| **Impact** | Renders broken profile error states and triggers bogus backend requests instead of clean 404/redirect handling. |
| **Evidence** | `profile.controller.ts:313-325`: `const resolvedTargetAuthorId = isOwnProfile ? (profile?.id ?? currentUser?.id) : (profile?.id ?? (userId && userId !== "me" ? userId : undefined));` |
| **Suggested Fix** | Add explicit redirects for bare `/post`, `/posts`, `/hashtag`; gate `postFeed` with `enabled: Boolean(profile?.id) && !isBlockedByMe && canFetchProfile` (using `profile?.id`). |

#### UI-CRASH-026
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-026` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/features/auth/services/auth.service.ts`, `lyora_web/src/ui/auth/login/login.controller.ts`, `lyora_web/src/features/auth/hooks/use-login.query.ts` |
| **Line** | `auth.service.ts:60, 74, 154`; `login.controller.ts:50-73`; `use-login.query.ts:19-22` |
| **Component** | `AuthService.login`, `AuthService.register`, `AuthService.refreshSession`, `useLoginController` |
| **Error** | Session persistence violation (`sessionStorage` silently migrated to `localStorage`) + `GuestRoute` redirect racing `queryClient.clear()` |
| **Root Cause** | `authService.login()` calls `TokenStorage.saveAuthSession(...)` with default `rememberMe = true` (synchronously setting `isAuthenticated = true` and navigating away via `GuestRoute`) *before* `useLoginMutation.onSuccess` runs `queryClient.clear()` and `login.controller.ts` calls `setAuth(..., { rememberMe: formData.rememberMe })`. `refreshSession()` (line 154) also omits `rememberMe`, overwriting `sessionStorage` choice into `localStorage`. |
| **Trigger Condition** | Logging in with "Ghi nhớ đăng nhập" unchecked, or any `refreshSession()` while logged in with `rememberMe: false`. |
| **Impact** | Violates user opt-out of persistent login and can clear queries already initiated by the newly navigated destination route. |
| **Evidence** | `auth.service.ts:60, 154`: `TokenStorage.saveAuthSession(accessToken, refreshToken, user);` (default `rememberMe = true`). |
| **Suggested Fix** | Persist auth session in one place only (after `queryClient.clear()`), and preserve the active storage (`sessionStorage` vs `localStorage`) during `refreshSession()`. |

#### UI-CRASH-027
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-027` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/features/posts/repositories/post.repository.ts`, `lyora_web/src/features/posts/services/post.service.ts`, `lyora_web/src/features/posts/hooks/use-posts.query.ts`, *(backend)* `lyora_backend/src/modules/posts/posts.controller.ts` |
| **Line** | `post.repository.ts:196-200`; `post.service.ts:232-235`; `use-posts.query.ts:67-73`; *(backend)* `posts.controller.ts:299-307` |
| **Component** | `PostRepository.getFriends`, `PostService.getFriends`, `useFriendsQuery` |
| **Error** | `404 Not Found` (`ApiError`) calling non-existent `GET /posts/friends` |
| **Root Cause** | Legacy endpoint removed when friends moved to `/friends`; NestJS matches `GET /posts/friends` against `@Get(':id') findOne(currentUser, 'friends')`. Still publicly exported from `@/features/posts` and `@/features`. |
| **Trigger Condition** | Any consumer importing and invoking `useFriendsQuery()` from `@/features/posts` or `postService.getFriends()`. |
| **Impact** | Currently unused by `src/ui/**`, but acts as a latent crash/404 trap for callers using barrel exports. |
| **Evidence** | `post.repository.ts:197-199`: ``return apiClient.get(`${CORE_CONSTANTS.API_ENDPOINTS.POSTS}/friends`);`` |
| **Suggested Fix** | Remove the dead `getFriends`/`useFriendsQuery` chain from `features/posts` (or repoint to `CORE_CONSTANTS.API_ENDPOINTS.FRIENDS`). |

#### UI-CRASH-028
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-028` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/shared/ChatSharedMediaModal.tsx` |
| **Line** | `299, 340, 381` |
| **Component** | `ChatSharedMediaModal` |
| **Error** | Renders literal English `"Invalid Date"` string in Audio, File, and Post tabs |
| **Root Cause** | Calls `new Date(item.createdAt).toLocaleDateString('vi-VN')` directly without `Number.isNaN(d.getTime())` validation (unlike `ChatMediaLightboxModal.tsx:31` and `@/core`'s `formatDate`). |
| **Trigger Condition** | Any shared media item with missing, null, or malformed `createdAt`. |
| **Impact** | Broken date display in shared media modal. |
| **Evidence** | `ChatSharedMediaModal.tsx:299, 340, 381`: `{new Date(item.createdAt).toLocaleDateString('vi-VN')}` |
| **Suggested Fix** | Replace with `formatDate(item.createdAt)` from `@/core`. |

#### UI-CRASH-029
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-029` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/PostDetailModal.tsx` *(cross-ref backend: `posts.service.ts:3758-3760`)* |
| **Line** | `69-71` |
| **Component** | `PostDetailModal` |
| **Error** | Logic/UI error — falsely labels every post as `"Bạn"` (own post) for unauthenticated guest users |
| **Root Cause** | Backend omits `post.author.email` (`undefined`) for non-owner/guest requests. When `controller.currentUser` is `null`, `undefined === undefined` evaluates to `true`. |
| **Trigger Condition** | Unauthenticated guest opens any post in `PostDetailModal` from Home, Search, or Hashtag feed. |
| **Impact** | Misleading ownership indicator on every post modal viewed by guests. |
| **Evidence** | `PostDetailModal.tsx:69-71`: `const isOwnPost = controller.currentUser?.id === post.author.id \|\| controller.currentUser?.email === post.author.email;` |
| **Suggested Fix** | Match `post-detail.controller.ts:233-236`: check `Boolean(controller.currentUser && (controller.currentUser.id === post.author.id \|\| (controller.currentUser.email && controller.currentUser.email === post.author.email)))`. |

#### UI-CRASH-030
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-030` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/videos/videos.controller.ts` |
| **Line** | `696-764` |
| **Component** | `useVideosController` (`keydown` `useEffect`) |
| **Error** | Stale closure — `Escape` fails to close share modals; `M`/Arrow keys mutate video behind open modals |
| **Root Cause** | `shareTargetPostId`, `sharesModalState`, and `sharePostMutation.isPending` are read in `handleKeyDown` but omitted from the `useEffect` dependency array. Line 727 also omits `shareTargetPostId \|\| sharesModalState` before handling `M`/Arrow keys. (Escaped lint because `eslint-plugin-react-hooks` is missing.) |
| **Trigger Condition** | Opening `SharePostModal` or `PostSharesModal` on `/videos` and pressing `Escape`, `M`, or Arrow keys. |
| **Impact** | Broken modal keyboard dismissal and unintended background clip switching/muting. |
| **Evidence** | `videos.controller.ts:727, 755-764`: `if (reactionsPopover \|\| isEditableElement(event.target)) { return; }` / `[lightbox, reactionsPopover, resolvedActivePostId, posts, handleStepClip, handleScrollToAdjacentPost]` |
| **Suggested Fix** | Add missing dependencies (`shareTargetPostId`, `sharesModalState`, `sharePostMutation.isPending`) and include `shareTargetPostId \|\| sharesModalState` in the line 727 guard. |

#### UI-CRASH-031
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-031` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/PostCard.tsx` |
| **Line** | `149-165` |
| **Component** | `PostAudioPlayer` |
| **Error** | Unhandled Promise Rejection (`NotSupportedError` / `AbortError` / `NotAllowedError`) & `TypeError: Failed to set the 'currentTime' property on 'HTMLMediaElement': The provided double value is non-finite` |
| **Root Cause** | `void audio.play();` lacks `.catch(...)`, and seek ratio divides by `rect.width` without guarding `rect.width <= 0`. |
| **Trigger Condition** | Playing an unavailable/unsupported audio attachment (e.g., WebM/Opus on older Safari or broken URL), rapid play/pause toggling, or clicking the seek bar when collapsed (`rect.width === 0`). |
| **Impact** | Uncaught `TypeError` / unhandled promise rejections during feed audio playback. |
| **Evidence** | `PostCard.tsx:153, 162`: `void audio.play();` / `const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));` |
| **Suggested Fix** | Use `void audio.play().catch(() => { setIsPlaying(false); });` and guard `if (!audio \|\| totalDuration <= 0 \|\| rect.width <= 0) return;`. |

#### UI-CRASH-032
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-032` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/SharePostToFriendsModal.tsx` |
| **Line** | `33-57` |
| **Component** | `SharePostToFriendsModal` |
| **Error** | `ReferenceError: IntersectionObserver is not defined` |
| **Root Cause** | Constructs `new IntersectionObserver(...)` directly without checking `typeof IntersectionObserver === 'undefined'` (unlike `post-feed.controller.ts:330` and `ClientPostDetailView.tsx:284`), with no fallback "Tải thêm" button. |
| **Trigger Condition** | Opening "Chia sẻ bạn bè" modal when `hasNextPage` is true in older WebViews or test DOMs lacking `IntersectionObserver`. |
| **Impact** | Crashes modal rendering when sharing a post to friends. |
| **Evidence** | `SharePostToFriendsModal.tsx:41`: `const observer = new IntersectionObserver( ... );` |
| **Suggested Fix** | Guard `if (!sentinel \|\| typeof IntersectionObserver === 'undefined') return;` and render a fallback "Tải thêm" button. |

#### UI-CRASH-033
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-033` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/post-feed.controller.ts`, `lyora_web/src/ui/client/home/post-edit-modal.controller.ts` |
| **Line** | `post-feed.controller.ts:795-810`; `post-edit-modal.controller.ts:480-493` |
| **Component** | `usePostFeedController`, `usePostEditModalController` (`handleToggleTaggedUser`) |
| **Error** | React impure state updater warning + duplicate `TextMentionInput` entries appended under `<StrictMode>` |
| **Root Cause** | Calls `setComposerMentions(...)` / `setMentions(...)` inside the updater callback of `setComposerContent((prev) => ...)` / `setContent((prev) => ...)`. React 19 `<StrictMode>` (enabled in `main.tsx`) invokes updaters twice in dev. |
| **Trigger Condition** | Clicking a friend in the "Gắn thẻ" picker inside `PostComposer` or `PostEditModal`. |
| **Impact** | Corrupted/duplicated `mentions` array sent to backend and React StrictMode warnings. |
| **Evidence** | `post-feed.controller.ts:796-809`: `setComposerContent((prev) => { ... setComposerMentions((prevMentions) => [...prevMentions, { ... }]); return ...; });` |
| **Suggested Fix** | Compute `nextContent` and `mentionEntry` outside the updater, then invoke `setComposerContent` and `setComposerMentions` as sibling calls. |

#### UI-CRASH-034
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-034` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/post-detail/ClientPostDetailView.tsx` |
| **Line** | `274-302` |
| **Component** | `ClientPostDetailView` |
| **Error** | `IntersectionObserver` teardown/re-creation storm on every render |
| **Root Cause** | `useEffect` dependency array includes the whole `controller` object (new reference every render) instead of memoized `controller.handleLoadMoreComments`. |
| **Trigger Condition** | Any keystroke, hover, or state change in `ClientPostDetailView` while `hasNextCommentsPage` is true. |
| **Impact** | Excessive DOM observer churn and unintended re-observation triggers on every keystroke. |
| **Evidence** | `ClientPostDetailView.tsx:296-302`: `}, [controller, controller.post, controller.hasNextCommentsPage, controller.isFetchingNextComments, controller.comments.length]);` |
| **Suggested Fix** | Destructure `const { handleLoadMoreComments } = controller;` and list only `handleLoadMoreComments` in dependencies. |

#### UI-CRASH-035
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-035` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/groups/GroupTransferOwnerModal.tsx`, `lyora_web/src/ui/client/groups/group-detail.controller.ts` |
| **Line** | `GroupTransferOwnerModal.tsx:23, 62-97`; `group-detail.controller.ts:140-154, 192-197` |
| **Component** | `GroupTransferOwnerModal`, `useGroupDetailController` |
| **Error** | UI dead-end (blank candidate list, disabled confirm button) or stale removed member `userId` submission |
| **Root Cause** | `transferOwnerCandidates` shares `membersQuery` with the Members tab's `debouncedMemberSearch` filter and `membersPage` pagination. `selectedUserId` is never reset when `isOpen` changes, and the modal has no loading/empty/error states. (Same filtered page also drives `existingMemberIds` for `GroupInviteFriendsModal`.) |
| **Trigger Condition** | Group owner enters a non-matching search term in Members tab, then clicks "Rời nhóm" -> `GroupTransferOwnerModal` opens blank with confirm disabled. |
| **Impact** | Group owner cannot leave the group without reloading or clearing the hidden Members tab filter. |
| **Evidence** | `group-detail.controller.ts:192-196`: `const transferOwnerCandidates = useMemo(() => (membersQuery.data?.items ?? []).filter(...), [membersQuery.data, currentUser?.id]);` |
| **Suggested Fix** | Use a dedicated unfiltered members query for `GroupTransferOwnerModal`, render loading/empty/error states, and reset `selectedUserId` when `isOpen` changes. |

#### UI-CRASH-036
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-036` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/groups/CreateGroupModal.tsx` |
| **Line** | `31-42, 116-135, 166, 190` |
| **Component** | `CreateGroupModal` |
| **Error** | Stale form inputs/uploaded URLs/errors persist across modal sessions; closing allowed mid-upload; re-selecting same file fails to trigger `onChange` |
| **Root Cause** | Local state is never reset when `isOpen` toggles; backdrop/close buttons ignore `uploadMutation.isPending`; file inputs never clear `e.target.value = ''`. |
| **Trigger Condition** | Fill or submit `CreateGroupModal`, close it, then reopen "Tạo nhóm", or close during image upload. |
| **Impact** | Confusing stale state and abandoned uploads in group creation flow. |
| **Evidence** | `CreateGroupModal.tsx:31-42`: `const [name, setName] = useState(''); ... if (!isOpen) return null;` (no reset `useEffect`). |
| **Suggested Fix** | Reset all fields in `useEffect` when `isOpen` becomes `true`, guard close actions with `isSubmitting \|\| uploadMutation.isPending`, and clear `e.target.value = ''`. |

#### UI-CRASH-037
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-037` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/support/client-support.controller.ts` |
| **Line** | `178, 198-202, 224-227` |
| **Component** | `useClientSupportController` |
| **Error** | Duplicate support request submissions during media upload + `blob:` URL memory leak on close/unmount |
| **Root Cause** | `handleSubmitCreateRequest` and `handleCloseCreateModal` check `createRequestMutation.isPending` without `isUploadingMedia`. `handleCloseCreateModal` never calls `resetCreateForm()`, and there is no unmount cleanup revoking `pendingMedia` object URLs. |
| **Trigger Condition** | Attach media in `CreateSupportRequestModal`, close modal or navigate away; or submit while `uploadSupportMedia` is in-flight. |
| **Impact** | Memory leaks of unrevoked `blob:` URLs and potential duplicate support tickets/uploads. |
| **Evidence** | `client-support.controller.ts:198-200, 224-226`: `if (createRequestMutation.isPending) return;` (missing `\|\| isUploadingMedia`). |
| **Suggested Fix** | Guard both handlers with `createRequestMutation.isPending \|\| isUploadingMedia`, track `pendingMedia` in a ref, and revoke all `blob:` URLs on close and unmount. |

#### UI-CRASH-038
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-038` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/messages/messages.controller.ts` |
| **Line** | `1480-1495` |
| **Component** | `useMessagesController.handleRespondBlockedGroupInvitation` |
| **Error** | UI remains stuck on AI Chat or Support conversation after accepting a blocked-group invitation |
| **Root Cause** | Sets `selectedConversationId` and `activeView = 'detail'` without clearing `isAiChannelSelected` or `selectedSupportConversationId` or updating URL `searchParams`. `MessagesPage.tsx:71-85` checks AI/Support flags *before* `selectedConversationId`. |
| **Trigger Condition** | Viewing AI chat (`?channel=ai`) or Support chat (`?tab=support&conversationId=...`), opening `BlockedGroupInviteConsentModal`, and clicking "Vẫn vào". |
| **Impact** | Toast claims success, but the newly joined group conversation never opens. |
| **Evidence** | `messages.controller.ts:1486-1490`: `toast.success('Bạn đã tham gia nhóm trò chuyện'); setSelectedConversationId(res.conversationId); setActiveView('detail');` |
| **Suggested Fix** | Call `handleSelectConversation(res.conversationId)` instead of setting partial state. |

#### UI-CRASH-039
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-039` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/groups/GroupDetailView.tsx`, `lyora_web/src/ui/client/groups/group-detail.controller.ts`, `lyora_web/src/ui/client/groups/GroupsView.tsx`, `lyora_web/src/ui/client/messages/components/GroupChatSettingsModal.tsx` |
| **Line** | `GroupDetailView.tsx:798-808, 895-903`; `group-detail.controller.ts:156-167`; `GroupsView.tsx:25-45`; `GroupChatSettingsModal.tsx:202-215, 331-345` |
| **Component** | `GroupDetailView`, `JoinQuestionsFetcherModal`, `GroupChatSettingsModal` |
| **Error** | Silent API failure masking — failed queries display empty states with no retry; `JoinQuestionsFetcherModal` lets user submit empty `answers: []` failing validation |
| **Root Cause** | `joinRequestsQuery`, `pendingPostsQuery`, `bansQuery`, and `JoinQuestionsFetcherModal`'s `detailQuery` never check/render `isError` states. `GroupDetailView` also omits pagination controls for `requests` and `pending-posts` tabs despite exposing `requestsMeta`/`pendingPostsMeta`. |
| **Trigger Condition** | Network/server failure on any of those 4 queries. |
| **Impact** | Misleads moderators/users into thinking lists are empty and breaks join-question submissions. |
| **Evidence** | `GroupsView.tsx:31-44`: `questions={detailQuery.data?.joinQuestions ?? []} isSubmitting={isSubmitting \|\| detailQuery.isLoading}` (`detailQuery.isError` unchecked). |
| **Suggested Fix** | Render `ErrorState` with `onRetry` for all 4 queries, and add pagination controls to `requests` and `pending-posts` tabs in `GroupDetailView`. |

#### UI-CRASH-040
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-040` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/ai/admin-ai.controller.ts`, `lyora_web/src/ui/admin/ai/AdminAiView.tsx`, `lyora_web/src/ui/admin/ai/AdminAiFeatureControlPanel.tsx` |
| **Line** | `admin-ai.controller.ts:107-109, 365-366`; `AdminAiView.tsx:79`; `AdminAiFeatureControlPanel.tsx:480-498` |
| **Component** | `useAdminAiController`, `AdminAiView`, `AdminAiFeatureControlPanel` |
| **Error** | Silent error masking & fake default settings displayed with permanently disabled Save button |
| **Root Cause** | Combines error state with `&&` (`settingsQuery.isError && overviewQuery.isError`). When only `/admin/ai/settings` fails, `isError` is `false`, `savedRuntime` is `null`, form displays `DEFAULT_FORM_VALUES` (all 5 AI features ON), and `isDirty` returns `false` unconditionally (`if (!savedRuntime) return false`). |
| **Trigger Condition** | `/admin/ai/settings` returns 500/403/timeout while `/admin/ai/overview` succeeds (or vice versa). |
| **Impact** | Misleads admins about live production AI flags with no error banner or retry button. |
| **Evidence** | `admin-ai.controller.ts:108, 366`: `if (!savedRuntime) return false;` / `isError: settingsQuery.isError && overviewQuery.isError,` |
| **Suggested Fix** | Expose `isSettingsError` and `isOverviewError` independently and render `<ErrorState onRetry={...} />` in each section on error. |

#### UI-CRASH-041
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-041` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/messages/admin-messages.controller.ts` *(cross-ref: `use-messages.query.ts:907-934`)* |
| **Line** | `302-343` |
| **Component** | `useAdminMessagesController` |
| **Error** | Repeated/looping `POST mark-read` + `GET unread-summary` API storm |
| **Root Cause** | `useEffect` depends on the entire unstable `markReadMutation` object (new identity per status transition) instead of `markReadMutation.mutate`, manually duplicates `applyConversationReadCache(...)` before `mutate()` (which already runs it in `onMutate`), and has no per-`(conversationId, unreadCount)` retry guard when `POST mark-read` fails or loses a race against `unread-summary`. |
| **Trigger Condition** | Deep-linking `/admin/messages?conversationId=<id>` with unread messages when `mark-read` errors or races. |
| **Impact** | Continuous API retry loop while the conversation stays selected. |
| **Evidence** | `admin-messages.controller.ts:325-343`: `applyConversationReadCache(...); markReadMutation.mutate(...); }, [..., markReadMutation]);` |
| **Suggested Fix** | Destructure `mutate`/`isPending`, remove duplicate `applyConversationReadCache`, depend on `mutate`, and guard attempts per `(conversationId, unreadCount)` via a `useRef`. |

#### UI-CRASH-042
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-042` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/posts/AdminAiModerationQueueTab.tsx`, `lyora_web/src/ui/admin/posts/AdminMediaLightboxModal.tsx` |
| **Line** | `AdminAiModerationQueueTab.tsx:397-408`; `AdminMediaLightboxModal.tsx:88-105` |
| **Component** | `AdminAiModerationQueueTab` -> `AdminMediaLightboxModal` |
| **Error** | Broken image preview (`<AppImage src={audioUrl} />`) & wrong slide count (`1 / N`) in lightbox |
| **Root Cause** | Filters out `AUDIO` items during thumbnail rendering, yet passes the unfiltered `item.media` array and raw `idx` to `controller.handleOpenLightbox(item.media, idx)` (unlike `AdminPostDetailModal.tsx:217`). `AdminMediaLightboxModal` renders all non-`VIDEO` items as images. |
| **Trigger Condition** | In `/admin/posts?tab=ai-reviews`, click a visual thumbnail on a queued post that also has an `AUDIO` attachment, then navigate Next/Prev. |
| **Impact** | Broken media preview when reviewing AI-flagged multimedia posts. |
| **Evidence** | `AdminAiModerationQueueTab.tsx:399-405`: `mediaItem.type === 'AUDIO' ? null : (<button onClick={() => controller.handleOpenLightbox(item.media, idx)}>)` |
| **Suggested Fix** | Pass `visualMedia` and `visualMedia.indexOf(mediaItem)` to `handleOpenLightbox`. |

#### UI-CRASH-043
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-043` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/reports/admin-reports.controller.ts`, `lyora_web/src/ui/admin/reports/AdminReportsView.tsx` |
| **Line** | `admin-reports.controller.ts:46, 59-66, 139-145`; `AdminReportsView.tsx:183-196` |
| **Component** | `useAdminReportsController`, `AdminReportsView` |
| **Error** | Silent empty results with desynced `<select>` displaying `"Mọi lý do"` (`ALL`) |
| **Root Cause** | `handleSelectTab` clears `searchInput` but forgets to reset `reasonFilter`. Switching between `POST`-only reasons (`MISINFORMATION`, `INTELLECTUAL_PROPERTY`) and `USER`-only reasons (`IMPERSONATION`) causes the `<select>` to visually fall back to `"Mọi lý do"` while state still sends the stale reason filter. |
| **Trigger Condition** | On `/admin/reports`, filter Post reports by `MISINFORMATION`, then switch to "Báo cáo tài khoản" (or `IMPERSONATION` -> Posts). |
| **Impact** | Hides active pending reports until admin manually clicks "Đặt lại". |
| **Evidence** | `admin-reports.controller.ts:139-145`: `setSearchParams(next, { replace: true }); setSearchInput(''); // missing setReasonFilter('ALL');` |
| **Suggested Fix** | Call `setReasonFilter('ALL')` in `handleSelectTab` (and/or when `activeTab` changes). |

#### UI-CRASH-044
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-044` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/admin/messages/admin-messages.controller.ts`, `lyora_web/src/ui/admin/messages/AdminMessagesView.tsx` |
| **Line** | `admin-messages.controller.ts:113-117, 214-218, 250-293`; `AdminMessagesView.tsx:30-33, 62-109` |
| **Component** | `useAdminMessagesController`, `AdminMessagesView` |
| **Error** | Mobile navigation deadlock — empty detail pane with sidebar hidden and no Back button |
| **Root Cause** | `mobileView` becomes `'detail'` whenever `paramDraftAdminId` is truthy. If `paramDraftAdminId` is self-ID, deleted, locked, or non-admin, `AdminMessagesView` renders the `<EmptyState>` branch without a mobile back button while sidebar remains `hidden md:flex`. |
| **Trigger Condition** | On mobile (`< 768px`), directly open or refresh `/admin/messages?tab=admin&draftAdminId=<invalid\|deleted\|self-id>`. |
| **Impact** | Traps mobile admins on an empty screen until manually editing the URL. |
| **Evidence** | `admin-messages.controller.ts:214-218`: `} else if (paramDraftAdminId) { ... setMobileView('detail'); }` |
| **Suggested Fix** | Reset `mobileView` to `'list'` and clear `draftAdminId` when invalid/unresolved, or add a mobile back button to the `<EmptyState>` branch. |

#### UI-CRASH-045
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-045` |
| **Severity** | Medium |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/features/conversations/hooks/conversation.keys.ts`, `lyora_web/src/features/conversations/hooks/use-group-upgrades.ts` |
| **Line** | `conversation.keys.ts:7-8`; `use-group-upgrades.ts:127-129, 182-184` |
| **Component** | `useBanGroupMemberMutation`, `useApproveJoinRequestMutation` |
| **Error** | Stale member list cache after banning a member or approving a join request |
| **Root Cause** | `conversationKeys.members(id)` defaults `search = ''`, producing `['conversations', 'members', id, '']`, which does **not** match search-filtered entries like `['conversations', 'members', id, 'nguyen']`. |
| **Trigger Condition** | Banning a member or approving a join request while a search-filtered `useInfiniteGroupMembersQuery` cache entry is active. |
| **Impact** | UI displays outdated group membership state until manual reload. |
| **Evidence** | `conversation.keys.ts:7-8` vs `use-group-upgrades.ts:127-129, 182-184`: `queryClient.invalidateQueries({ queryKey: conversationKeys.members(conversationId) })` |
| **Suggested Fix** | Add `membersPrefix: (id: string) => [...conversationKeys.all, 'members', id] as const` and invalidate that prefix (matching `use-messages.query.ts:863`). |

#### UI-CRASH-046
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-046` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/core/providers/ErrorBoundary.tsx`, `lyora_web/src/core/providers/AppProviders.tsx`, `lyora_web/src/core/index.ts` |
| **Line** | `ErrorBoundary.tsx:2`; `AppProviders.tsx:5`; `core/index.ts:12-14` |
| **Component** | `ErrorBoundary`, `AppProviders` |
| **Error** | Potential TDZ `ReferenceError: Cannot access '...' before initialization` in production Rollup chunking; breaks `ErrorBoundary` isolation |
| **Root Cause** | `AppProviders` -> `ErrorBoundary` -> `import { Button } from '@/core'` -> executes master barrel `core/index.ts` which re-exports `AppProviders`, `ErrorBoundary`, `api`, `authStore`, and `websocket`. |
| **Trigger Condition** | Production bundle chunk reordering or initialization throw in any `core` module. |
| **Impact** | Crash boundary itself depends on the entire core graph to load and render. |
| **Evidence** | `ErrorBoundary.tsx:2`: `import { Button } from '@/core';` (confirmed value-import cycle by static graph scan). |
| **Suggested Fix** | Import `Button` directly from `'../components/Button'` or use a plain styled `<button>` inside `ErrorBoundary`. |

#### UI-CRASH-047
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-047` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/core/websocket/WebSocketService.ts` |
| **Line** | `46, 148-155, 199-203` |
| **Component** | `WebSocketService.resolveDefaultUrl`, `WebSocketService.setStatus` |
| **Error** | `TypeError: Invalid URL` in `socket.io-client`, malformed `//realtime` namespace, broken HTTPS `:3000` connection, or aborted status notification loop |
| **Root Cause** | `resolveDefaultUrl()` does not `.trim()` and strips only one trailing slash (`replace(/\/$/, '')`); falls back to `https://<hostname>:3000` on HTTPS hosts without env vars; `setStatus` iterates `statusListeners` without `try/catch`. |
| **Trigger Condition** | Env var whitespace/double trailing slashes, unset env vars on HTTPS reverse-proxy deployment, or a throwing status listener. |
| **Impact** | Realtime connection failure or desynced status listeners. |
| **Evidence** | `WebSocketService.ts:150, 154, 202`: `configuredUrl.replace(/\/$/, '')` / ``return `${window.location.protocol}//${window.location.hostname}:3000`;`` / `this.statusListeners.forEach((listener) => listener(status));` |
| **Suggested Fix** | Use `configuredUrl.trim().replace(/\/+$/, '')`, default to `window.location.origin` on HTTPS (append `:3000` only on `localhost`/`127.0.0.1`), and wrap each listener call in `try/catch`. |

#### UI-CRASH-048
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-048` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/useRealtimeConversationChat.ts`, `lyora_web/src/ui/shared/ai-chat/useAiRealtimeChat.ts`, `lyora_web/src/ui/shared/ChatSharedMediaModal.tsx` |
| **Line** | `useRealtimeConversationChat.ts:216-226, 465-505, 1604-1645`; `useAiRealtimeChat.ts:154-165`; `ChatSharedMediaModal.tsx:72-76` |
| **Component** | `useRealtimeConversationChat`, `useAiRealtimeChat`, `ChatSharedMediaModal` |
| **Error** | `TypeError: page.items is not iterable` / `Cannot read properties of undefined (reading 'map' \| 'type')` |
| **Root Cause** | Infinite-query cache updaters and flatteners iterate `prev.pages` and `page.items` without `Array.isArray(...)` guards. In `ChatSharedMediaModal`, missing `p.items` injects `undefined` into `items`, crashing `item.type` on lines 113/217. |
| **Trigger Condition** | Malformed API page or partial/corrupted infinite-query cache entry during `message.recalled` event or page fetch. |
| **Impact** | Crashes chat list render or aborts `message.recalled` sync handlers before updating sidebar/media. |
| **Evidence** | `useRealtimeConversationChat.ts:471-474`: `pages: prev.pages.map((page) => ({ ...page, items: page.items.map(...) }))` / `ChatSharedMediaModal.tsx:73`: `mediaQuery.data?.pages.flatMap((p) => p.items) ?? []` |
| **Suggested Fix** | Guard `Array.isArray(prev?.pages)` and `Array.isArray(page?.items) ? page.items : []` in all 5 sites. |

#### UI-CRASH-049
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-049` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/ChatReplyPreviewBlock.tsx`, `lyora_web/src/ui/shared/ChatMessageBubble.tsx` |
| **Line** | `ChatReplyPreviewBlock.tsx:40, 48, 317`; `ChatMessageBubble.tsx:206` |
| **Component** | `ChatReplyPreviewBlock`, `ChatMessageBubble` |
| **Error** | `TypeError: Cannot read properties of null (reading '0')` or `reading 'trim'` |
| **Root Cause** | Default prop `attachments = []` does not trigger for `null`, crashing `attachments[0]`. `ChatMessageBubble` passes `content={reply.content}` without `?? ''`, crashing `content.trim()` when `reply.content` is `null`/`undefined`. |
| **Trigger Condition** | Replying to a message whose `replyTo.attachments` or `replyTo.content` is `null`. |
| **Impact** | Crashes `ChatMessageBubble` and the surrounding `ChatMessageList`. |
| **Evidence** | `ChatReplyPreviewBlock.tsx:40, 48, 317`: `attachments = [] ... const primaryAtt = attachments[0] ?? null; ... {content.trim() && (` |
| **Suggested Fix** | Normalize `safeAttachments = Array.isArray(attachments) ? attachments : []` and `safeContent = (content ?? '').trim()`; pass `content={reply.content ?? ''}`. |

#### UI-CRASH-050
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-050` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/chatMessageHelpers.ts`, `lyora_web/src/ui/shared/ChatMessageBubble.tsx` |
| **Line** | `chatMessageHelpers.ts:156-165, 213`; `ChatMessageBubble.tsx:154, 161-175` |
| **Component** | `copyTextToClipboard`, `downloadChatAttachment`, `ChatMessageBubble` |
| **Error** | `TypeError: Cannot read properties of undefined (reading 'slice')` + unhandled Promise rejection; leaked off-screen `<textarea>` |
| **Root Cause** | `downloadChatAttachment` calls `attachment.type.toLowerCase()` and `attachment.id.slice(0, 8)` unguarded when `fileName` is empty; `handleDownload` has no `catch`; `copyTextToClipboard` runs `document.execCommand('copy')` outside `try/catch/finally` without checking `document.body`. |
| **Trigger Condition** | Downloading an attachment missing `fileName` and `id`/`type`, or copying text when both Clipboard API and `execCommand` throw. |
| **Impact** | Unhandled Promise rejections and DOM element leak. |
| **Evidence** | `chatMessageHelpers.ts:213`: `` `lyora-${attachment.type.toLowerCase()}-${attachment.id.slice(0, 8)}.${ext}` `` |
| **Suggested Fix** | Guard `(attachment.type ?? 'file').toLowerCase()` and `(attachment.id ?? String(Date.now())).slice(0, 8)`; wrap `execCommand` in `try/catch/finally`; add `catch` with error toast in `handleDownload`. |

#### UI-CRASH-051
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-051` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/ChatMessageList.tsx` |
| **Line** | `154-156, 175-177` |
| **Component** | `ChatMessageList` (`handleJumpToMessage`, external jump `useEffect`) |
| **Error** | `DOMException: Failed to execute 'querySelector' on 'Element': '[data-message-id="..."]' is not a valid selector.` |
| **Root Cause** | Interpolates `messageId` / `externalJumpMessageId` directly into CSS selector without `CSS.escape(...)`. |
| **Trigger Condition** | Non-UUID message ID containing quotes (`"`), backslashes (`\`), or newlines passed to jump-to-message. |
| **Impact** | Uncaught `DOMException` crashes the jump effect/click handler. |
| **Evidence** | `ChatMessageList.tsx:154-156`: ``container.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`)`` |
| **Suggested Fix** | Use `CSS.escape(messageId)` or iterate `querySelectorAll('[data-message-id]')` matching `el.dataset.messageId === messageId`. |

#### UI-CRASH-052
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-052` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/ChatMessageSummaryModal.tsx` |
| **Line** | `135, 155, 175` |
| **Component** | `ChatMessageSummaryModal` |
| **Error** | `TypeError: Cannot read properties of null/undefined (reading 'length')` |
| **Root Cause** | Directly reads `summary.keyPoints.length`, `summary.actionItems.length`, and `summary.participantsSummary.length` without `Array.isArray(...)` guards. |
| **Trigger Condition** | Opening a summary object where any of those 3 array fields is `null`/`undefined` (partial/stale cache or API change). |
| **Impact** | Crashes the summary modal and parent chat workspace. |
| **Evidence** | `ChatMessageSummaryModal.tsx:135, 155, 175`: `{summary.keyPoints.length > 0 && ...}` |
| **Suggested Fix** | Normalize all three fields with `Array.isArray(...) ? ... : []`. |

#### UI-CRASH-053
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-053` |
| **Severity** | Medium |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/client/warnings/ViolationWarningsView.tsx` *(cross-ref backend: `report.enums.ts:40-46`)* |
| **Line** | `25-44, 142-158` |
| **Component** | `ViolationWarningsView` |
| **Error** | `TypeError: Cannot read properties of undefined (reading 'tone')` |
| **Root Cause** | Backend `ReportAction` enum includes `NONE` in addition to `WARN`, `HIDE_POST`, `REMOVE_POST`, `LOCK_USER`, while `ACTION_STYLES` maps only the 4 non-`NONE` keys and dereferences `style.tone` with no fallback. |
| **Trigger Condition** | Any warning record returned with `action: 'NONE'` or a future `ReportAction` enum value. |
| **Impact** | Crashes the entire `/warnings` page render. |
| **Evidence** | `ViolationWarningsView.tsx:142, 155`: `const style = ACTION_STYLES[item.action]; ... ${style.tone}` |
| **Suggested Fix** | Use fallback `ACTION_STYLES[item.action] ?? ACTION_STYLES.WARN` and `VIOLATION_WARNING_ACTION_LABELS[item.action] ?? 'Cảnh cáo'`. |

---

### LOW (9 Issues)

#### UI-CRASH-054
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-054` |
| **Severity** | Low |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/post-feed.controller.ts`, `lyora_web/src/ui/client/post-detail/post-detail.controller.ts`, `lyora_web/src/ui/client/videos/videos.controller.ts`, `lyora_web/src/ui/client/profile/profile.controller.ts` |
| **Line** | `post-feed.controller.ts:1089-1099, 1148-1158`; `post-detail.controller.ts:292-302, 388-398`; `videos.controller.ts:800-810, 828-837`; `profile.controller.ts:502-514` |
| **Component** | `handleCopyPostLink`, `handleCopyShareLink`, `handleCopyVideoLink`, `handleCopyProfileLink` |
| **Error** | False-positive `"Đã sao chép liên kết"` success toast when nothing was copied |
| **Root Cause** | `if (navigator.clipboard?.writeText) { await ...; }` skips copying on non-HTTPS origins where `navigator.clipboard` is `undefined`, then unconditionally calls `toast.success(...)`. |
| **Trigger Condition** | Clicking "Sao chép liên kết" over non-HTTPS HTTP or restricted browser context. |
| **Impact** | Silent UX failure; clipboard remains unchanged despite success toast. |
| **Evidence** | `profile.controller.ts:506-509`: `if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(shareUrl); } toast.success("Đã sao chép liên kết trang cá nhân.");` |
| **Suggested Fix** | Use shared `copyTextToClipboard()` (after fixing `UI-CRASH-050`) or show warning toast when `navigator.clipboard?.writeText` is unavailable. |

#### UI-CRASH-055
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-055` |
| **Severity** | Low |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/client/home/post-feed.controller.ts`, `lyora_web/src/ui/client/post-detail/post-detail.controller.ts`, `lyora_web/src/ui/client/profile/profile.controller.ts` |
| **Line** | `post-feed.controller.ts:365`; `post-detail.controller.ts:181`; `profile.controller.ts:253-267` |
| **Component** | `usePostFeedController`, `useClientPostDetailController`, `useProfileController` |
| **Error** | Pressing `Escape` forcefully closes `PostEditModal` / `ProfileEditModal` mid-save/mid-upload and leaks `blob:` previews |
| **Root Cause** | Parent `Escape` listeners call `setEditingPost(null)` / `setIsEditModalOpen(false)` directly, bypassing internal `isUpdatingPost` / `isSavingProfile` / `isUnfriending` guards and `releasePendingMediaPreviews()`. |
| **Trigger Condition** | Pressing `Escape` while saving post edits, uploading media, or updating/unfriending profile. |
| **Impact** | Abandons active UI mid-flight and leaks local object URLs. |
| **Evidence** | `profile.controller.ts:255-261`: `if (unfriendTarget) setUnfriendTarget(null); else if (isEditModalOpen) setIsEditModalOpen(false);` |
| **Suggested Fix** | Route `Escape` through guarded close handlers (`handleCloseEditModal()`, `handleCancelUnfriend()`, or `PostEditModal` internal busy state). |

#### UI-CRASH-056
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-056` |
| **Severity** | Low |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/ui/shared/ChatAudioPlayer.tsx` |
| **Line** | `34-38, 95-110` |
| **Component** | `ChatAudioPlayer` |
| **Error** | UI state desync (stuck Pause icon on external pause; displayed `1.5x`/`2x` speed while playing at `1x`) |
| **Root Cause** | `<audio>` lacks `onPause`/`onPlay` handlers; `useEffect` on `[src, initialDuration]` resets playback state but leaves `speedIdx` unchanged while `<audio>` resets `playbackRate` to `1`. |
| **Trigger Condition** | External OS/headset pause or optimistic `blob:` URL replaced by uploaded server URL after changing playback speed. |
| **Impact** | Misleading play/pause icon and speed badge. |
| **Evidence** | `ChatAudioPlayer.tsx:34-38, 95-109`: no `onPause` prop; `speedIdx` not reset on `src` change. |
| **Suggested Fix** | Add `onPause`/`onPlay` handlers and reset `setSpeedIdx(0)` (or reapply `playbackRate`) on `src` change. |

#### UI-CRASH-057
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-057` |
| **Severity** | Low |
| **Verification** | Confirmed |
| **File** | `lyora_web/src/core/components/AppImage.tsx`, `lyora_web/src/core/api/apiClient.ts`, `lyora_web/src/features/auth/services/auth.service.ts` |
| **Line** | `AppImage.tsx:52-55`; `apiClient.ts:241-243`; `auth.service.ts:57, 71, 152` |
| **Component** | `AppImage`, `buildApiError`, `AuthService.login`/`register`/`refreshSession` |
| **Error** | Prop override of fallback `onError` (`AppImage`); potential `Objects are not valid as a React child` (`buildApiError`); raw English `TypeError` on non-JSON 200 (`auth.service.ts`) |
| **Root Cause** | `AppImage` spreads `{...props}` after `onError={handleError}` (currently no callers pass `onError`); `buildApiError` assumes `data.message[0]` is a string; `auth.service.ts` destructures `response.data` without null guard. |
| **Trigger Condition** | Future caller passing `onError` to `AppImage`, API returning object elements in `message[]`, or proxy returning HTML 200 for auth endpoints. |
| **Impact** | Defensive fragility in core primitives. |
| **Evidence** | `AppImage.tsx:52-55`: `onError={handleError} {...props}` / `auth.service.ts:57`: `const { accessToken, refreshToken, user } = response.data;` |
| **Suggested Fix** | Destructure `onError` in `AppImage` and chain both; verify `typeof data.message[0] === 'string'` in `buildApiError`; guard `response?.data` before destructuring. |

#### UI-CRASH-058
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-058` |
| **Severity** | Low |
| **Verification** | Potential |
| **File** | `lyora_web/src/core/utils/jwt.ts` |
| **Line** | `5-17` |
| **Component** | `getSessionIdFromToken` |
| **Error** | `TypeError: token?.split is not a function` (non-string storage value) or silent `null` return on unpadded Base64URL / UTF-8 JWT payload |
| **Root Cause** | `token?.split('.')` runs outside `try/catch`; Base64URL padding (`=`) is not restored before `atob()`; `atob()` decodes Latin-1 rather than UTF-8. |
| **Trigger Condition** | Corrupted non-string token in storage, strict padding check, or future UTF-8 claims in backend JWT. |
| **Impact** | Uncaught `TypeError` or `endRevokedSession` failing to match current `sessionId`. |
| **Evidence** | `jwt.ts:6, 9`: `const payload = token?.split('.')[1]; ... atob(payload.replace(/-/g, '+').replace(/_/g, '/'))` |
| **Suggested Fix** | Guard `if (typeof token !== 'string') return null;`, restore `=` padding, and decode via `TextDecoder` on `Uint8Array`. |

#### UI-CRASH-059
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-059` |
| **Severity** | Low |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/admin/analytics/AdminAnalyticsChartsTab.tsx`, `lyora_web/src/ui/admin/reports/reportUi.tsx`, `lyora_web/src/ui/admin/reports/AdminReportsView.tsx`, `lyora_web/src/ui/admin/reports/AdminReportCaseModal.tsx`, `lyora_web/src/ui/admin/settings/SystemHealthTab.tsx` |
| **Line** | `AdminAnalyticsChartsTab.tsx:98`; `reportUi.tsx:18-24`; `AdminReportsView.tsx:425`; `AdminReportCaseModal.tsx:359`; `SystemHealthTab.tsx:42-48, 134` |
| **Component** | `AdminAnalyticsChartsTab`, `StatusChip`, `AccountAppealsList`, `AdminReportCaseModal`, `ServiceRow`, `AssessmentResult` |
| **Error** | `TypeError: Cannot read properties of undefined (reading 'label' \| 'className' \| 'map')` |
| **Root Cause** | Direct dictionary indexing (`MAP[enumKey].prop`) with no fallback. Current backend enums match 1:1 today; crashes only on future enum additions/schema drift. |
| **Trigger Condition** | Backend adds a new AI feature, report/appeal status, target type, or system health service before frontend rollout. |
| **Impact** | Crashes affected admin analytics/reports/settings view render tree. |
| **Evidence** | `AdminAnalyticsChartsTab.tsx:98`: `AI_FEATURE_META[item.feature].label` / `AdminReportCaseModal.tsx:359`: `ACTION_OPTIONS[detail.targetType].map(...)` |
| **Suggested Fix** | Add optional chaining + fallback defaults (e.g., `AI_FEATURE_META[item.feature]?.label ?? getAiFeatureLabel(item.feature)` and `(ACTION_OPTIONS[detail.targetType] ?? []).map(...)`). |

#### UI-CRASH-060
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-060` |
| **Severity** | Low |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/shared/SocialAutocompleteTextarea.tsx`, `lyora_web/src/ui/shared/ChatForwardMessageModal.tsx` |
| **Line** | `SocialAutocompleteTextarea.tsx:289, 329`; `ChatForwardMessageModal.tsx:102-115, 147` |
| **Component** | `SocialAutocompleteTextarea`, `ChatForwardMessageModal` |
| **Error** | `TypeError: Cannot read properties of null/undefined (reading 'charAt' \| 'toLowerCase' \| 'toLocaleString')` |
| **Root Cause** | Unguarded calls to `item.postsCount.toLocaleString('vi-VN')`, `user.fullName.charAt(0)`, and `item.title.toLowerCase()` / `target.title.charAt(0)`. |
| **Trigger Condition** | Mention suggestion with null `fullName`, hashtag item missing `postsCount`, or forward target with nullish `title`. |
| **Impact** | Crashes autocomplete dropdown or forward modal. |
| **Evidence** | `SocialAutocompleteTextarea.tsx:289, 329`: `{item.postsCount.toLocaleString('vi-VN')}` / `{user.fullName.charAt(0).toUpperCase()}` |
| **Suggested Fix** | Guard with `(item.postsCount ?? 0)`, `(user.fullName?.trim() \|\| 'L')`, and `(target.title ?? '')`. |

#### UI-CRASH-061
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-061` |
| **Severity** | Low |
| **Verification** | Potential |
| **File** | `lyora_web/src/features/messages/services/message.service.ts`, `lyora_web/src/features/ai-chat/services/ai-chat.service.ts`, `lyora_web/src/features/posts/hooks/use-posts.query.ts`, `lyora_web/src/features/posts/repositories/post.repository.ts` |
| **Line** | `message.service.ts:229, 235, 245, 248`; `ai-chat.service.ts:40`; `use-posts.query.ts:235, 317, 328, 748, 759, 812, 822`; `post.repository.ts:242-279` |
| **Component** | `formatLastMessagePreview`, `formatAiLastMessagePreview`, `use-posts.query` cache updaters, `postRepository.suggestContent` |
| **Error** | `TypeError: Cannot read properties of undefined (reading 'length' \| 'map' \| 'some')` / `is not iterable`; `400 Bad Request` (`property mediaFiles should not exist`) |
| **Root Cause** | Formatters assume `message.attachments` is an array; post cache updaters assume `post.comments`/`createdPost.media` are arrays; direct call to `postRepository.suggestContent` with `mediaFiles: []` sends whitelisted-forbidden key in JSON branch (currently stripped by `postService.suggestContent`). |
| **Trigger Condition** | Optimistic/WS/cached item missing `attachments`, `comments`, or `media`; or calling `postRepository.suggestContent` directly with `mediaFiles: []`. |
| **Impact** | Crashes message preview/post mutation cache updater or triggers 400 validation error. |
| **Evidence** | `message.service.ts:229`: `message.attachments.length` / `use-posts.query.ts:328`: `[...post.comments, createdComment]` |
| **Suggested Fix** | Guard with `Array.isArray(...)` / `?? []` and omit `mediaFiles` from the JSON payload in `postRepository.suggestContent`. |

#### UI-CRASH-062
| Field | Description |
| :--- | :--- |
| **Issue ID** | `UI-CRASH-062` |
| **Severity** | Low |
| **Verification** | Potential |
| **File** | `lyora_web/src/ui/client/home/PostCard.tsx`, `lyora_web/src/ui/client/home/SharedPostEmbedCard.tsx` |
| **Line** | `PostCard.tsx:37`; `SharedPostEmbedCard.tsx:6-11` |
| **Component** | `PostCard`, `SharedPostEmbedCard` |
| **Error** | Potential TDZ `ReferenceError` in future bundler chunk reordering |
| **Root Cause** | Bidirectional runtime value-import cycle: `PostCard.tsx` imports `SharedPostEmbedCard`, which imports `PostAudioPlayer`, `PostAvatarChip`, `PostMediaGallery`, and `PostVisibilityBadge` back from `PostCard.tsx`. (Works today due to Rollup hoisting/chunking, confirmed cycle by static scan.) |
| **Trigger Condition** | Refactoring to top-level constant usage or changing Vite/Rollup code-splitting order. |
| **Impact** | Fragile module graph and bundling risk on home/feed/profile/detail views. |
| **Evidence** | Static value-import cycle detected: `src/ui/client/home/PostCard.tsx -> src/ui/client/home/SharedPostEmbedCard.tsx`. |
| **Suggested Fix** | Extract shared primitives (`PostAudioPlayer`, `PostAvatarChip`, `PostMediaGallery`, `PostVisibilityBadge`) into a dedicated module imported by both components. |

---
## 3. Route and Component Risk Assessment

All **36 declared routes** in `lyora_web/src/routes/AppRoutes.tsx` were inspected.

> **Legend:**
> - **FAIL** = At least one *confirmed* crash/runtime/functional-deadlock issue impacts the route (including confirmed shell/router defects inherited by all routes in that layout).
> - **AT RISK** = Only *potential* crash risks remain (no confirmed route-specific or shell crash).
> - **PASS** = No crash issue identified in performed checks.
> - **NOT TESTED** = Could not be verified.
> - *Note:* Live browser runtime checks were blocked (`DevToolsActivePort` missing; see Section 5), so route statuses reflect full static/code-path/backend-contract verification.

### All 36 Declared Routes

| # | Route Path | Component / Redirect | Auth / Role | Status | Route-Specific Issues | Inherited Shell / Core Issues | Direct URL / Refresh Notes |
| ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `/login` | `LoginView` | Guest (`GuestRoute`) | **FAIL** | `UI-CRASH-026`, `UI-CRASH-057` | `UI-CRASH-001`, `UI-CRASH-003`, `UI-CRASH-004` | Blocked in redirect loop if `access_token` exists with corrupt `user_profile` |
| 2 | `/register` | `RegisterView` | Guest (`GuestRoute`) | **FAIL** | `UI-CRASH-026`, `UI-CRASH-057` | `UI-CRASH-001`, `UI-CRASH-003`, `UI-CRASH-004` | Same `GuestRoute` trap as `/login` |
| 3 | `/forgot-password` | `ForgotPasswordView` | Guest (`GuestRoute`) | **FAIL** | — | `UI-CRASH-001`, `UI-CRASH-003`, `UI-CRASH-004` | Same `GuestRoute` trap as `/login` |
| 4 | `/` | `HomeView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-006`, `UI-CRASH-018`, `UI-CRASH-029`, `UI-CRASH-031`, `UI-CRASH-032`, `UI-CRASH-033`, `UI-CRASH-054`, `UI-CRASH-055`, `UI-CRASH-062` | `UI-CRASH-001`, `UI-CRASH-002`, `UI-CRASH-003`, `UI-CRASH-004`, `UI-CRASH-005`, `UI-CRASH-007`, `UI-CRASH-011` | Corrupted `search_history` or `post-composer-draft` crashes mount |
| 5 | `/videos` | `VideosView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-016`, `UI-CRASH-018`, `UI-CRASH-030`, `UI-CRASH-054` | Same `ClientLayout` shell issues | Paginated comments broken; stale `Escape`/arrow listener |
| 6 | `/groups` | `GroupsView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-036`, `UI-CRASH-039` | Same `ClientLayout` shell issues | Failed `JoinQuestionsFetcherModal` lets empty submit |
| 7 | `/groups/:groupId` | `GroupDetailView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-006`, `UI-CRASH-019`, `UI-CRASH-035`, `UI-CRASH-039` | Same `ClientLayout` shell issues | Avatar/cover update flips `PRIVATE` group to `PUBLIC` (`UI-CRASH-019`) |
| 8 | `/search` | `SearchResultsView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-017`, `UI-CRASH-029` | Same `ClientLayout` shell issues | `#tag` + `tab=people`/`groups` renders blank page |
| 9 | `/hashtag/:tag` | `HashtagFeedView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-006`, `UI-CRASH-018`, `UI-CRASH-029`, `UI-CRASH-031`, `UI-CRASH-033`, `UI-CRASH-062` | Same `ClientLayout` shell issues | `decodeURIComponent` safely wrapped; inherits feed bugs |
| 10 | `/post/:postId` | `ClientPostDetailView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-018`, `UI-CRASH-031`, `UI-CRASH-034`, `UI-CRASH-054`, `UI-CRASH-055`, `UI-CRASH-062` | Same `ClientLayout` shell issues | Double-submit comment race; unstable observer dep |
| 11 | `/posts/:postId` | `LegacyPostDetailRedirect` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-024` | `UI-CRASH-003` | F5 / direct load in Vite dev proxy returns raw backend JSON |
| 12 | `/profile/:userId` | `LegacyProfileRedirect` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | — | `UI-CRASH-001`, `UI-CRASH-003`, `UI-CRASH-005` | Redirects to `/:userId` or `/login` when `me` without auth |
| 13 | `/messages` | `MessagesPage` | Auth `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-008`, `UI-CRASH-009`, `UI-CRASH-010`, `UI-CRASH-012`, `UI-CRASH-015`, `UI-CRASH-022`, `UI-CRASH-023`, `UI-CRASH-028`, `UI-CRASH-038`, `UI-CRASH-039`, `UI-CRASH-045`, `UI-CRASH-048`, `UI-CRASH-049`, `UI-CRASH-050`, `UI-CRASH-051`, `UI-CRASH-052`, `UI-CRASH-056`, `UI-CRASH-060`, `UI-CRASH-061` | Same `ClientLayout` shell issues | Highest defect density route; crashes on `?conversationId=invitations%2Fpending` and HTTP `randomUUID()` |
| 14 | `/friends` | `FriendsView` | Auth `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-020` | Same `ClientLayout` shell issues | Vite proxy has HTML `bypass`; backend strips `viewerContext` |
| 15 | `/blocked-users` | `BlockedUsersView` | Auth `CLIENT` (`ClientLayout`) | **FAIL** | — *(no route-specific defects)* | `UI-CRASH-001`, `UI-CRASH-002`, `UI-CRASH-003`, `UI-CRASH-005` | Route itself is clean; inherits shell/auth bugs |
| 16 | `/warnings` | `ViolationWarningsView` | Auth `CLIENT` (`ClientLayout`) | **FAIL** *(shell)* / **AT RISK** *(route)* | `UI-CRASH-053` *(potential)* | `UI-CRASH-001`, `UI-CRASH-002`, `UI-CRASH-003`, `UI-CRASH-005` | Unmapped `ReportAction.NONE` would crash render |
| 17 | `/support` | `ClientSupportView` | Auth `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-037` | Same `ClientLayout` shell issues | Unrevoked blob URLs & missing `isUploadingMedia` guard |
| 18 | `/me` | `LegacyProfileRedirect` | Auth `CLIENT` (`ClientLayout`) | **FAIL** | — | `UI-CRASH-001`, `UI-CRASH-003`, `UI-CRASH-005` | Redirects to `/:selfId` |
| 19 | `/profile` | `LegacyProfileRedirect` | Auth `CLIENT` (`ClientLayout`) | **FAIL** | — | `UI-CRASH-001`, `UI-CRASH-003`, `UI-CRASH-005` | Redirects to `/:selfId` |
| 20 | `/:userId` | `ProfileView` | Public / `CLIENT` (`ClientLayout`) | **FAIL** | `UI-CRASH-006`, `UI-CRASH-018`, `UI-CRASH-025`, `UI-CRASH-031`, `UI-CRASH-054`, `UI-CRASH-055` | Same `ClientLayout` shell issues | Catch-all shadows `*` and fires bogus `GET /posts?authorId=<invalid>` |
| 21 | `/admin` | `AdminDashboardView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | `UI-CRASH-001`, `UI-CRASH-002`, `UI-CRASH-003`, `UI-CRASH-004`, `UI-CRASH-007` | Mark-all-notifications unhandled rejection in `AdminLayout` |
| 22 | `/admin/users` | `AdminUsersView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 23 | `/admin/users/:userId` | `AdminUserDetailView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 24 | `/admin/posts` | `AdminPostsView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-008`, `UI-CRASH-013`, `UI-CRASH-014`, `UI-CRASH-021`, `UI-CRASH-042` | Same `AdminLayout` shell issues | Top-layer `<dialog>` hides `ConfirmModal`; HTTP `randomUUID()` crash |
| 25 | `/admin/posts/likes-leaderboard` | `AdminPostLikesLeaderboardView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 26 | `/admin/groups` | `AdminGroupsView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 27 | `/admin/groups/:groupId` | `AdminGroupDetailView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 28 | `/admin/reports` | `AdminReportsView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014`, `UI-CRASH-043`, `UI-CRASH-059` | Same `AdminLayout` shell issues | Stale cross-tab `reasonFilter` hides active reports |
| 29 | `/admin/support` | `AdminSupportView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 30 | `/admin/messages` | `AdminMessagesView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-012`, `UI-CRASH-014`, `UI-CRASH-015`, `UI-CRASH-041`, `UI-CRASH-044`, `UI-CRASH-048`, `UI-CRASH-049`, `UI-CRASH-050`, `UI-CRASH-051`, `UI-CRASH-052`, `UI-CRASH-056` | Same `AdminLayout` shell issues | `markReadMutation` retry loop; mobile deadlock on invalid `draftAdminId` |
| 31 | `/admin/ai` | `AdminAiView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014`, `UI-CRASH-040` | Same `AdminLayout` shell issues | Partial API failure shows fake defaults & disabled Save |
| 32 | `/admin/analytics` | `AdminAnalyticsView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014`, `UI-CRASH-059` | Same `AdminLayout` shell issues | SVG charts guarded against div-by-zero |
| 33 | `/admin/settings` | `AdminSettingsView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014`, `UI-CRASH-059` | Same `AdminLayout` shell issues | Potential enum drift in `SystemHealthTab` |
| 34 | `/admin/profile` | `AdminProfileView` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | `UI-CRASH-014` | Same `AdminLayout` shell issues | Route-specific logic verified clean |
| 35 | `/admin/*` | `<Navigate to="/admin" />` | Auth `ADMIN`/`SUPER_ADMIN` (`AdminLayout`) | **FAIL** | — | `UI-CRASH-001`, `UI-CRASH-003` | Redirects cleanly to `/admin` |
| 36 | `*` | `<Navigate to="/" />` | Public | **FAIL** | `UI-CRASH-025` | `UI-CRASH-003` | Shadowed by `/:userId` for all single-segment URLs |

### Unused / Orphan Files & Dead Exports Inventory

| Category | File Path | Status / Notes |
| :--- | :--- | :--- |
| **Orphan UI Component** | `lyora_web/src/ui/client/home/ChatEmojiPicker.tsx` | 0 imports in codebase; sole consumer of `emoji-picker-react` dependency |
| **Dead Mounted UI** | `lyora_web/src/ui/client/home/AllFriendsModal.tsx` | Mounted in `HomeView.tsx:835`, but `setIsAllFriendsModalOpen(true)` is never called (`handleOpenAllFriendsModal` now navigates to `/friends`) |
| **Legacy Placeholder** | `lyora_web/src/ui/client/messages/components/ChatComposer.tsx` | 0 imports; superseded by `ui/shared/ChatComposerBar.tsx` |
| **Legacy Placeholder** | `lyora_web/src/ui/client/messages/components/ChatMessageList.tsx` | 0 imports; superseded by `ui/shared/ChatMessageList.tsx` |
| **Unused Store Module** | `lyora_web/src/core/websocket/websocketStore.ts` | 0 imports, yet re-exported via `core/index.ts`, attaching a permanent `onStatusChange` listener eagerly |
| **Test-Only Schema** | `lyora_web/src/features/conversations/models/conversation.schema.ts` | Only imported by `tests/messagesPage.test.ts` and unused barrel |
| **Unused Barrel Files (7)** | `src/features/index.ts`, `src/ui/index.ts`, `src/ui/admin/index.ts`, `src/ui/auth/index.ts`, `src/ui/client/index.ts`, `src/ui/client/messages/index.ts`, `src/ui/client/videos/index.ts` | Unreachable from `src/main.tsx` (`admin/index.ts` and `features/index.ts` are also incomplete/stale) |
| **Dead Stub / Broken Exports** | `ProfileService.getProfileActivity`, `useProfileActivityQuery`, `PostRepository.getFriends`/`useFriendsQuery` (`UI-CRASH-027`), `useBlockStatusQuery`, `useUpdateAdminGroupSettingsMutation`, `useUploadMessageMediaMutation`, `useReactPostMutation`, `useAdminSupportConversationMembersQuery`, `useProfileFriendsDirectoryQuery`, `useCancelFriendRequestMutation`, `useRejectFriendRequestMutation`, `useChatFriendsQuery`, `SHARED_CONSTANTS`, `CORE_CONSTANTS.STORAGE_KEYS`, `clearClientSessionData`, `initAuth`, `handleOpenGroupPage`, `handleNavigateBlockedUsers` | Exported but never invoked in production UI (`src/ui/**`) |

---

## 4. Infrastructure and Dependency Issues

| Category | Status | Details |
| :--- | :--- | :--- |
| **Missing modules / broken imports** | **CLEAN (0)** | Full static import graph resolution across all 497 files in `lyora_web/src` found **0 missing imports**. |
| **Filename casing mismatches** | **CLEAN (0)** | Exact case-sensitive path verification found **0 mismatches** (Linux/CI-safe). |
| **Missing static assets** | **CLEAN (0)** | `public/favicon.svg`, `public/web_icon_symbol.svg`, `src/assets/emotes/{angry,haha,like,love,sad,wow}.svg`, and `src/core/assets/web_icon_{lockup,symbol}.svg` all exist and resolve cleanly. |
| **Circular dependencies (value imports)** | **3 CYCLES** | 1) `src/core/providers/AppProviders.tsx -> src/core/providers/ErrorBoundary.tsx -> src/core/index.ts` (`UI-CRASH-046`)<br>2) `src/core/providers/ErrorBoundary.tsx -> src/core/index.ts` (`UI-CRASH-046`)<br>3) `src/ui/client/home/PostCard.tsx -> src/ui/client/home/SharedPostEmbedCard.tsx` (`UI-CRASH-062`) |
| **Unused dependency** | **1 FOUND** | `emoji-picker-react` (`^5.1.4` in `lyora_web/package.json`) is imported only by orphan `src/ui/client/home/ChatEmojiPicker.tsx`. |
| **ESLint configuration gap** | **HIGH GAP** | `lyora_web/eslint.config.js` does **not** include `eslint-plugin-react-hooks` (`rules-of-hooks` / `exhaustive-deps`). All 0 Rules of Hooks violations had to be verified manually; stale closures (`UI-CRASH-030`, `UI-CRASH-041`) and unstable effect deps (`UI-CRASH-034`) passed lint undetected. |
| **Testing infrastructure gap** | **HIGH GAP** | No `@testing-library/react`, `jsdom`/`happy-dom`, Playwright, or Cypress. All 311 Vitest tests run in pure Node (no component rendering, no DOM events, no E2E route verification). |
| **Vite build / proxy config** | **2 ISSUES** | 1) `vite.config.ts` dev proxy lacks HTML `bypass` on `/posts` (collides with `/posts/:postId`), `/users`, `/auth`, `/notifications`, `/conversations`, `/health` (`UI-CRASH-024`).<br>2) Production entry chunk `dist/assets/index-BsS6tGHi.js` is **`536.34 kB`** (exceeds Vite 500 kB warning limit). |
| **Environment variables** | **1 MINOR GAP** | Code references `VITE_API_BASE_URL`, `VITE_API_TIMEOUT`, `VITE_APP_TITLE`, `VITE_SOCKET_URL`, `DEV`. `lyora_web/.env` defines `VITE_API_BASE_URL`, `VITE_API_TIMEOUT`, `VITE_APP_TITLE` (*values omitted for security*). `VITE_SOCKET_URL` is omitted (falls back to `VITE_API_BASE_URL` or `window.location.hostname:3000`; see `UI-CRASH-047`). |
| **Rules of Hooks manual audit** | **CLEAN (0)** | Verified manually across all 459 components and 60 hooks — **0 conditional/after-early-return hook calls**. |
| **TypeScript strictness** | **CLEAN** | `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`, `erasableSyntaxOnly: true` enabled in `tsconfig.app.json`. |

---

## 5. Verification Results

All checks below were executed read-only without modifying tracked files:

### 5.1 TypeScript Type Check
- **Command:** `npx tsc --noEmit` (cwd: `lyora_web`)
- **Result:** **PASS** (`1411ms`, exit code `0`, 0 errors)

### 5.2 ESLint
- **Command:** `npm run lint` (`eslint .`, cwd: `lyora_web`)
- **Result:** **PASS** (`9036ms`, exit code `0`, 0 errors, 0 warnings)
- **Limitation:** `eslint-plugin-react-hooks` is not installed; hook rule violations and missing `useEffect` dependencies are not checked by ESLint.

### 5.3 Production Build
- **Command:** `npm run build` (`tsc -b && vite build`, cwd: `lyora_web`)
- **Result:** **PASS** (`14345ms`, exit code `0`)
- **Output summary:** `vite v8.3.8`, `707 modules transformed`, built in `506ms`.
- **Warning:**
  ```text
  (!) Some chunks are larger than 500 kB after minification.
  dist/assets/index-BsS6tGHi.js   536.34 kB │ gzip: 140.56 kB
  ```

### 5.4 Unit Tests (Vitest)
- **Command:** `npm run test` (`vitest run`, cwd: `lyora_web`)
- **Result:** **PASS** (`5115ms`, exit code `0`, `37` test files passed, `311` tests passed)
- **Observed stderr (expected negative-path test):** `[AuthService] [WARN]: Background logout API request failed. Error: Network error` (`src/tests/authService.test.ts:170`).
- **Coverage limitation:** Zero DOM/component rendering tests (all pure Node service/helper/schema/store tests). `src/tests/viewControllerContracts.test.ts` (1,041 lines) consists of compile-time TypeScript key-existence assertions rather than runtime render tests.

### 5.5 Integration Tests
- **Status:** **PARTIAL / SKIPPED (Backend Offline)**
- `src/tests/liveApi.test.ts` (3 tests) catches connection errors against `http://localhost:3000` and silently skips live assertions when the backend is offline. No rendered React component integration test suite exists.

### 5.6 E2E Tests
- **Status:** **NOT CONFIGURED**
- No Playwright, Cypress, or browser E2E test suite exists in the repository.

### 5.7 Browser Runtime Checks (`vite preview` + Chrome DevTools MCP)
- **Preview Server:** Started `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` in `lyora_web/` (served `http://127.0.0.1:4173/`).
- **Result:** **BLOCKED / NOT EXECUTED**
- **Exact Error:**
  ```text
  Could not connect to Chrome. Check if Chrome is running and remote debugging is enabled by going to chrome://inspect/#remote-debugging.
  Cause: Could not find DevToolsActivePort for chrome at C:\Users\mangg\AppData\Local\Google\Chrome\User Data\DevToolsActivePort
  Cause: ENOENT: no such file or directory, open 'C:\Users\mangg\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'
  ```
- **Cleanup:** Preview server daemon task was immediately cancelled after the browser subagent reported the block.
- **Limitation Disclosure:** Live browser checks for offline public routes, `UI-CRASH-017` blank search page, `UI-CRASH-005` + `UI-CRASH-003` corrupted search history crash, `UI-CRASH-001` auth redirect loop, and authenticated live-API/WebSocket flows could not be executed in Chrome due to unavailable remote debugging and offline backend.

---

## 6. Final Assessment

### 1. Can the frontend currently start successfully?
**Yes** under normal conditions with clean browser storage. TypeScript (`tsc --noEmit`), ESLint, Vite production build (`707` modules, `506ms`), and Vitest (`311/311`) all pass, and `vite preview` booted cleanly on `http://127.0.0.1:4173/`. However, startup **fails catastrophically** if `localStorage`/`sessionStorage` contains corrupted auth or search-history entries (`UI-CRASH-001`, `UI-CRASH-004`, `UI-CRASH-005`), and any route render crash shows React Router's raw English error screen (`UI-CRASH-003`).

### 2. Are there confirmed UI crash issues?
**Yes — 48 confirmed issues** (`2 Critical`, `20 High`, `22 Medium`, `4 Low`), including hard runtime `TypeError` crashes (`UI-CRASH-004`, `UI-CRASH-005`, `UI-CRASH-006`, `UI-CRASH-007`, `UI-CRASH-008`, `UI-CRASH-009`), an infinite redirect loop (`UI-CRASH-001`), a refresh-token rotation logout race (`UI-CRASH-002`), silent privacy/moderation bypass (`UI-CRASH-019`), UI deadlocks (`UI-CRASH-010`, `UI-CRASH-013`, `UI-CRASH-035`, `UI-CRASH-044`), blank page (`UI-CRASH-017`), and unhandled promise rejections (`UI-CRASH-014`, `UI-CRASH-015`, `UI-CRASH-031`).

### 3. Are there potential crash issues that have not been verified?
**Yes — 14 potential issues** (`1 High`, `8 Medium`, `5 Low`) stemming from unguarded WS/API/cache payload shapes (`UI-CRASH-023`, `UI-CRASH-048`, `UI-CRASH-049`, `UI-CRASH-052`, `UI-CRASH-060`, `UI-CRASH-061`), future backend enum drift (`UI-CRASH-053`, `UI-CRASH-059`), circular imports (`UI-CRASH-046`, `UI-CRASH-062`), edge-case browser/selector APIs (`UI-CRASH-047`, `UI-CRASH-050`, `UI-CRASH-051`), and JWT decoding edge cases (`UI-CRASH-058`). In addition, live Chrome DevTools execution was blocked (`DevToolsActivePort` missing), so runtime reproduction in a live browser remains pending.

### 4. Which routes or components are most vulnerable?
1. **App-wide shell & auth core** (`authStore.ts`, `RoleRoute.tsx`, `GuestRoute.tsx`, `apiClient.ts`, `storageService.ts`, `AppRoutes.tsx`) — impacts all 36 routes.
2. **`/messages` (`MessagesPage`) and `/admin/messages` (`AdminMessagesView`)** — highest concentration of defects (19+ issues across realtime chat, `crypto.randomUUID()`, unencoded `?conversationId=`, mobile overlays, recording leaks, forward modal, unguarded reaction/page/reply payloads).
3. **Feed & Video routes (`/`, `/videos`, `/post/:postId`, `/hashtag/:tag`, `/search`)** — draft corruption, double-submit `Enter` race, broken video comment pagination, blank hashtag search tab, stale keyboard closures.
4. **`/groups/:groupId` (`GroupDetailView`)** — critical silent privacy/moderation wipe (`UI-CRASH-019`) and owner transfer dead-end (`UI-CRASH-035`).
5. **`/admin/posts` (`AdminPostsView`)** — Top-Layer `<dialog>` deadlocking `ConfirmModal`, unguarded `crypto.randomUUID()`, dropped `reviewId`, audio passed to image lightbox.

### 5. Are there any critical missing files, fields, or dependencies?
- **No missing files, broken imports, case mismatches, or missing static assets** (all 497 `src/` files and all SVG/public assets verified present).
- **Critical missing code/config safeguards:**
  - Missing `errorElement` on React Router `createBrowserRouter` (`UI-CRASH-003`).
  - Missing `eslint-plugin-react-hooks` in `lyora_web/eslint.config.js`.
  - Missing `viewerContext` envelope wrapper in backend `FriendsController.getSuggestions` (`UI-CRASH-020`).
  - Missing DOM/component & E2E testing stack (`@testing-library/react`, `jsdom`/`happy-dom`, Playwright/Cypress).
  - Note: `emoji-picker-react` is installed in `package.json` but only used by orphan `ChatEmojiPicker.tsx`.

### 6. What should be fixed first to minimize application crash risk?
Recommended remediation order (to be executed in a separate implementation task):

- **P0 — Immediate (Crash / Auth / Data Corruption Blockers):**
  1. Fix `authStore` / `RoleRoute` / `GuestRoute` / `storageService` validation (`UI-CRASH-001`, `UI-CRASH-004`).
  2. Unify token refresh mutex & emit `token_updated` across `apiClient.ts` and `AuthService` (`UI-CRASH-002`, `UI-CRASH-007`, `UI-CRASH-026`).
  3. Add root Vietnamese `errorElement` to `createBrowserRouter` and decouple `ErrorBoundary` from `@/core` (`UI-CRASH-003`, `UI-CRASH-046`).
  4. Remove `.default(...)` from `baseGroupObjectSchema` so partial group updates cannot flip `PRIVATE` groups to `PUBLIC` (`UI-CRASH-019`).
- **P1 — High-Impact User-Facing Crashes & Deadlocks:**
  5. Validate `localStorage` reads in `ClientLayout` (`UI-CRASH-005`) and `usePostFeedController` (`UI-CRASH-006`).
  6. Guard `crypto.randomUUID()` (`UI-CRASH-008`), encode/validate `?conversationId=` (`UI-CRASH-009`), and fix mobile `isInfoPanelOpen` overlay lock (`UI-CRASH-010`).
  7. Fix `WebSocketService.connect()` in-flight socket replacement (`UI-CRASH-011`) and `getUserMedia` race/leak (`UI-CRASH-012`).
  8. Fix Top-Layer `<dialog>` vs `ConfirmModal` deadlock (`UI-CRASH-013`), unhandled rejections (`UI-CRASH-014`, `UI-CRASH-015`), blank search tab (`UI-CRASH-017`), `/videos` paginated comments (`UI-CRASH-016`), double-submit `Enter` race (`UI-CRASH-018`), draft retry (`UI-CRASH-022`), backend `viewerContext` (`UI-CRASH-020`), and dropped `reviewId` (`UI-CRASH-021`).
- **P2 — Hardening, Tooling & Preventive Defenses:**
  9. Harden WS/API/cache array & nullish guards (`UI-CRASH-023`, `UI-CRASH-048`, `UI-CRASH-049`, `UI-CRASH-050`, `UI-CRASH-051`, `UI-CRASH-052`, `UI-CRASH-053`, `UI-CRASH-059`, `UI-CRASH-060`, `UI-CRASH-061`).
  10. Fix remaining Medium/Low UX/proxy/routing issues (`UI-CRASH-024`–`045`, `UI-CRASH-054`–`058`, `UI-CRASH-062`), install `eslint-plugin-react-hooks`, add React component/E2E tests (starting with auth guards, `ClientLayout`, `/messages`, `/search`, `/admin/posts`), and remove confirmed orphan files/unused `emoji-picker-react`.

---

*End of audit report. No source files were modified.*
