# PRD: Mandatory Email/Password Authentication & Admin User Management

- **Product:** Evermore — Wedding Progress Tracker
- **Document Status:** Approved for Planning
- **Last Updated:** 2026-11-28
- **Target Architecture:** Clean Architecture (`@domain` → `@application` → `@infrastructure` → `@presentation`) + Vercel Serverless `api/` + Firebase Auth & Cloud Firestore

---

## 1. Executive Summary & Architectural Verdict

### 1.1 Context
Currently, Evermore loads straight into the planner shell (`src/presentation/app/App.tsx`) backed by `localStorage`, with optional Google Sign-In (`src/presentation/state/AccountStore.tsx`) for private cloud sync (`users/{uid}`) and anonymous Firebase Auth (`signInAnon` in `src/infrastructure/firebase/config.ts`) for link-shared collaborative rooms (`rooms/{roomId}`).

To protect user data, enforce privacy, and control who can access the application, Evermore will transition to an **account-gated application** with **administrator-approved onboarding** and **in-app role-based User Management**.

### 1.2 Locked Product Decisions

| Decision Area | Confirmed Choice | Impact |
| :--- | :--- | :--- |
| **Deployment / Project Structure** | **Same project with RBAC (`admin` vs. `user`)** | Lazy-loaded Admin UI inside Evermore; single Vercel deployment, shared design system, shared `en`/`id` i18n, and unified `firestore.rules`. |
| **Authentication Method** | **Email & Password only** | Retire Google Sign-In (`GoogleAuthProvider`, popup/redirect flows, and `"Google Account"` / `"Akun Google"` copy). |
| **Registration & Onboarding** | **Admin approval required (`status: 'pending'`)** | Self-registered users cannot enter the planner or log in cleanly until an admin sets their status to `active`. |
| **Email Verification** | **Not required** | Admin approval is the sole activation gate before a user can access the app. |
| **Anonymous Access & Rooms** | **Retired (`signInAnon` removed)** | Opening `/?room=<id>` while signed out requires signing in with an approved account before connecting to the room. |

### 1.3 Architectural Verdict: Same Project + RBAC vs. Separate Project

**Decision:** Keep User Management inside this repository using **Role-Based Access Control (`admin` vs. `user`)** and code-splitting (`React.lazy`).

| Dimension | Same Project + RBAC (Chosen) | Separate Admin Project |
| :--- | :--- | :--- |
| **Shared Stack & UI** | Reuses Firebase config, Tailwind v4 tokens (`src/index.css`), UI primitives (`ModalShell`, `ConfirmModal`, `StatStrip`, `Chip`, `SegmentedFilter`, `Button`, `Toast`), dark/light themes, and `en`/`id` i18n with zero duplication. | Requires duplicating auth flows, component library, types, and translations across two codebases. |
| **Security Boundary** | **Equally secure** when enforced server-side via Firebase Auth Custom Claims (`role`, `status`), `firestore.rules`, and token/claim verification in `api/admin/*`. Hiding the nav item is UX only; the backend is the security gate. | Separate hosting domain, but relies on the exact same Firebase Custom Claims and Admin REST checks. |
| **Bundle Impact** | `UsersAdminPage` is loaded via `React.lazy(...)` only when `user.role === 'admin'`, keeping regular users' bundles untouched. | Isolated bundle by default. |
| **Operations** | Single Vercel deployment, single `firestore.rules`, single CI pipeline, no cross-origin auth/CORS complexity. | Two deployments, dual env management, and schema drift risk. |

**Future Split Criteria:** Only extract a separate admin portal if Evermore later adds non-planner back-office modules (billing, multi-tenant support ticketing, compliance auditing) or requires VPN/IP-allowlisted network isolation for an internal ops team.

---

## 2. Goals & Non-Goals

### 2.1 Goals
1. Gate the entire planner behind an authenticated, admin-approved Email/Password session.
2. Provide self-service registration (`pending` state), login, password reset, self-service password change, and clean sign-out.
3. Retire Google OAuth and anonymous Firebase sessions (`signInAnon`) so every personal plan and shared room participant has a verified, auditable identity.
4. Provide an Admin **User Management** workspace (visible and accessible only to `admin` users) to approve/reject registrations, create users, toggle roles, suspend/re-enable accounts, trigger password resets, delete users, and review an audit log.
5. Maintain Clean Architecture boundaries and 100% bilingual coverage (`en` and `id`).

### 2.2 Non-Goals (Phase 1)
- Multi-tenant organization/workspace hierarchies or custom per-permission ACL builders.
- Billing, subscriptions, or enterprise SSO/SAML.
- Admin impersonation ("Sign in as user").
- Mandatory email verification links on registration.

---

## 3. User Roles, Account Lifecycle & Permissions

### 3.1 Roles
- **`user` (default):** Standard Evermore user. Can manage their personal wedding plan (`users/{uid}`) and create or join collaborative rooms (`rooms/{roomId}`). Has no visibility into or access to user administration.
- **`admin`:** Has all `user` capabilities plus access to the **Users** management page, user directory, approval queue, user lifecycle actions, and audit logs.

### 3.2 Account Statuses & State Machine
- **`pending`:** Created via self-registration. Cannot access the planner or Firestore plan/room data.
- **`active`:** Approved by an admin (or created directly by an admin / bootstrapped via `BOOTSTRAP_ADMIN_EMAILS`). Full access matching their role.
- **`rejected`:** Registration declined by an admin. Blocked from entering the planner; can be re-approved or deleted by an admin later.
- **`disabled`:** Active account suspended by an admin. Firebase Auth `disabled: true` is set and refresh tokens are revoked; blocked from logging in and immediately locked out of active sessions.

```mermaid
stateDiagram-v2
    [*] --> pending : Self-Register (/api/auth/register)
    [*] --> active : Admin Create or BOOTSTRAP_ADMIN_EMAILS

    pending --> active : Admin Approve
    pending --> rejected : Admin Reject
    pending --> [*] : Admin Delete

    rejected --> active : Admin Re-approve
    rejected --> [*] : Admin Delete

    active --> disabled : Admin Suspend (revoke tokens)
    active --> [*] : Admin Delete (not self / last admin)

    disabled --> active : Admin Re-enable
    disabled --> [*] : Admin Delete (not self / last admin)
```

### 3.3 RBAC Permission Matrix

| Capability | Unauthenticated | Signed In (`pending` / `rejected` / `disabled`) | `user` (`active`) | `admin` (`active`) |
| :--- | :---: | :---: | :---: | :---: |
| View Login / Register / Forgot Password | Yes | Redirected to Status Screen | Redirected to App | Redirected to App |
| Self-Register (`POST /api/auth/register`) | Yes | N/A | N/A | N/A |
| Access Planner Pages & Own Plan (`users/{uid}`) | No | No | Yes | Yes |
| Create / Join / Edit Shared Rooms (`rooms/{id}`) | No | No | Yes | Yes |
| Trigger Room Push Notifications (`/api/room-notify`) | No | No | Yes | Yes |
| Change Own Password (in Settings) | No | No | Yes | Yes |
| View **Users** Nav Item & `UsersAdminPage` | No | No | No | Yes |
| List / Search / Filter All Users | No | No | No | Yes |
| Approve / Reject Pending Registrations | No | No | No | Yes |
| Create Active User Directly | No | No | No | Yes |
| Promote / Demote Role (`user` ↔ `admin`) | No | No | No | Yes (guarded) |
| Suspend / Re-enable User | No | No | No | Yes (guarded) |
| Trigger Password Reset Email for User | No | No | No | Yes |
| Delete User Account | No | No | No | Yes (guarded) |
| View Admin Audit Logs | No | No | No | Yes |

---

## 4. Functional Requirements

### 4.1 Authentication & Access Gate (`AUTH-*`)

| ID | Requirement | Acceptance Criteria |
| :--- | :--- | :--- |
| **AUTH-1** | **Mandatory Auth Gate** | `AuthGate` wraps `Shell` in `src/presentation/app/App.tsx`. While Firebase auth state and claims are resolving, a branded loading state is shown. No planner UI, sidebar, or plan data renders unless `account.status === 'connected'` and `user.status === 'active'`. |
| **AUTH-2** | **Self-Registration (`POST /api/auth/register`)** | Registration form collects **Full Name** (required, 2–64 chars), **Email** (valid format), **Password** (min 8 chars), and **Confirm Password** (must match). The backend creates the Firebase Auth user, sets custom claims `{ role: 'user', status: 'pending' }` (or `{ role: 'admin', status: 'active' }` if email matches `BOOTSTRAP_ADMIN_EMAILS`), and writes `userProfiles/{uid}` atomically. Standard registrants see a **"Registration Submitted — Waiting for Admin Approval"** confirmation screen and are **not** signed into the planner. |
| **AUTH-3** | **Email & Password Login** | Users sign in via `signInWithEmailAndPassword`. Client refreshes the ID token (`getIdTokenResult(true)`) to read authoritative `role` and `status` claims:<br>• `active`: Hydrates profile, calls `POST /api/auth/record-login`, and enters the planner.<br>• `pending`: Immediately signs out the client Firebase session and renders the **Pending Approval** notice.<br>• `rejected`: Immediately signs out and renders the **Registration Declined** notice.<br>• `disabled` (or Firebase `auth/user-disabled`): Ensures session is signed out and renders the **Account Suspended** notice.<br>All errors render localized (`en`/`id`) copy (e.g., invalid credentials, too many attempts, network error). |
| **AUTH-4** | **Forgot Password / Reset** | "Forgot password?" view accepts an email address and calls Firebase `sendPasswordResetEmail`. Always displays a generic, non-enumerating confirmation message ("If an account exists for that email, a reset link has been sent"). |
| **AUTH-5** | **Self-Service Password Change** | Authenticated users can update their password inside `SettingsModal` by providing Current Password (via `reauthenticateWithCredential`), New Password (min 8 chars), and Confirm New Password. |
| **AUTH-6** | **Sign Out & Local Cache Isolation** | Signing out disconnects cloud/room listeners, resets `activeRoomId`, clears in-memory `PlanStore` state, and clears/namespaces `localStorage` plan cache and provenance keys so a second user signing in on the same browser never sees or accidentally uploads the previous user's wedding plan. |
| **AUTH-7** | **Shared Room Deep-Link Preservation (`/?room=<id>`)** | Visiting `/?room=<id>` while signed out retains the `?room=<id>` query parameter (or preserves it across auth state transitions) and shows a contextual banner on the Login screen (*"Sign in with an approved account to join this shared wedding plan"*). Immediately after an `active` user logs in, `SyncCoordinator` / `RoomStore` connects to that room. Anonymous auth (`signInAnon`) is completely removed. |
| **AUTH-8** | **Pre-Auth Language & Theme Switcher** | `AuthPage` includes compact controls to switch language (`en` / `id`) and theme (`light` / `dark` / `system`) before signing in. |
| **AUTH-9** | **Retire Google Sign-In & Anonymous Auth** | Remove `GoogleAuthProvider`, `signInWithGoogle`, `signInWithPopup`, `signInWithRedirect`, `getGoogleRedirectResult`, and `signInAnon` from `src/infrastructure/firebase/config.ts` and all callers. Update all `"Google Account"` / `"Akun Google"` copy in `SettingsModal.tsx`, `ShareModal.tsx`, `en.ts`, and `id.ts` to `"Evermore Account"` / `"Akun Evermore"`. |

### 4.2 Admin User Management (`ADM-*`)

| ID | Requirement | Acceptance Criteria |
| :--- | :--- | :--- |
| **ADM-1** | **Role-Gated Navigation & Guard** | Add `'users'` to `PageId` (`NavStore.tsx`) and `PAGES` (`pages.ts`). `Sidebar.tsx` and `MobileDrawer.tsx` render the **Users** item **only** when `account.user?.role === 'admin'`, displaying a badge with the count of `pending` registrations. If a non-admin state is ever on `'users'` (e.g., after demotion), `NavStore` / `App.tsx` redirects to `'dashboard'`. `UsersAdminPage` is loaded via `React.lazy`. |
| **ADM-2** | **User Directory, KPIs & Filtering** | `UsersAdminPage` displays a KPI strip (`StatStrip`: Total Users, Pending Approval, Active, Disabled/Rejected, Admins), status tabs (`Pending`, `Active`, `Disabled`, `Rejected`, `All` via `SegmentedFilter`), role filter (`All`, `Admin`, `User`), and instant search by name or email. Table/cards display Name, Email, Role badge, Status badge, Created Date, and Last Sign-In. |
| **ADM-3** | **Approve & Reject Pending Users** | Each `pending` row exposes one-click **Approve** (`status: 'active'`) and **Reject** (`status: 'rejected'`, optional reason note) actions. Approving immediately enables login for that user without requiring re-registration. |
| **ADM-4** | **Admin-Created Accounts** | Clicking **Add User** opens `UserFormModal` (Full Name, Email, Initial Password min 8 chars or "Send password setup email" option, Role: `user` \| `admin`). Created users start immediately in `status: 'active'`. |
| **ADM-5** | **Role Management with Guards** | Admins can promote a `user` to `admin` or demote an `admin` to `user`. **Guards (UI + Server):** An admin cannot demote themselves, and the server rejects any demotion that would leave `0` active admins. |
| **ADM-6** | **Suspend & Re-enable Users** | Admins can suspend an `active` user (`status: 'disabled'`). The backend sets `disabled: true` in Firebase Auth, updates custom claims, and revokes refresh tokens (`validSince`) so active sessions are terminated. Admins can re-enable a `disabled` user (`disabled: false`, `status: 'active'`). Self-suspension and suspending the last active admin are blocked. |
| **ADM-7** | **Admin-Triggered Password Reset** | Admins can trigger a password reset email for any user from the row action menu (using Firebase Identity Toolkit `accounts:sendOobCode`). |
| **ADM-8** | **Delete User** | Clicking **Delete** opens `ConfirmModal` requiring explicit confirmation, with an option to also purge `users/{uid}` wedding plan data. Deletes Firebase Auth user and `userProfiles/{uid}`. Self-deletion and deleting the last active admin are blocked server-side. |
| **ADM-9** | **Admin Audit Log** | Every admin mutation (`user_created`, `user_approved`, `user_rejected`, `role_changed`, `user_disabled`, `user_enabled`, `password_reset_sent`, `user_deleted`) writes an append-only document to `adminAuditLogs/{id}`. `UsersAdminPage` includes an **Audit Log** tab showing actor, target, action, before/after state, and timestamp. |

---

## 5. Technical & Security Architecture

### 5.1 System Architecture

```mermaid
flowchart LR
  SPA["React SPA<br/>(AuthGate + Planner + Lazy UsersAdminPage)"]
  FBAuth["Firebase Auth<br/>(Email/Password + Custom Claims)"]
  FS["Cloud Firestore<br/>(users, rooms, userProfiles, adminAuditLogs)"]
  API["Vercel Serverless API<br/>(api/auth/*, api/admin/*, api/room-notify)"]

  SPA -->|"Sign In / Password Reset / ID Token"| FBAuth
  SPA -->|"Realtime Plan & Room Sync<br/>+ Live Profile Listener"| FS
  SPA -->|"Bearer ID Token"| API
  API -->|"Verify JWT & Custom Claims"| FBAuth
  API -->|"Identity Toolkit REST<br/>(Create, Claims, Disable, Revoke, Delete)"| FBAuth
  API -->|"Service Account REST<br/>(userProfiles, adminAuditLogs)"| FS
```

### 5.2 Identity & Data Models

#### Firebase Auth Custom Claims (Authoritative RBAC Token Payload)
Stored on the Firebase Auth user via Identity Toolkit `accounts:update` (`customAttributes`) and embedded in the signed JWT ID token:
```json
{
  "role": "user",
  "status": "pending"
}
```
- `role`: `'user' | 'admin'`
- `status`: `'pending' | 'active' | 'rejected' | 'disabled'`

Using Custom Claims allows both `firestore.rules` and Vercel serverless handlers to authorize requests in **0 extra Firestore reads**.

#### Firestore `userProfiles/{uid}` (Admin-Queryable Directory Mirror)
Written **exclusively** by the backend API using the Firebase service account (clients can never write to `userProfiles`):
```typescript
export type UserRole = 'user' | 'admin';
export type UserStatus = 'pending' | 'active' | 'rejected' | 'disabled';

export interface UserProfileDoc {
  uid: string;
  email: string;            // normalized lowercase
  displayName: string;
  role: UserRole;
  status: UserStatus;
  rejectionReason?: string;
  createdAt: string;        // ISO-8601
  updatedAt: string;        // ISO-8601
  approvedAt?: string;      // ISO-8601
  approvedBy?: string;      // admin uid
  lastLoginAt?: string;     // ISO-8601
}
```

#### Firestore `adminAuditLogs/{logId}` (Append-Only Audit Trail)
Written **exclusively** by the backend API:
```typescript
export type AdminAuditAction =
  | 'user_created'
  | 'user_approved'
  | 'user_rejected'
  | 'role_changed'
  | 'user_disabled'
  | 'user_enabled'
  | 'password_reset_sent'
  | 'user_deleted';

export interface AdminAuditEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  action: AdminAuditAction;
  before?: Partial<Pick<UserProfileDoc, 'role' | 'status'>>;
  after?: Partial<Pick<UserProfileDoc, 'role' | 'status'>>;
  note?: string;
  createdAt: string;        // ISO-8601
}
```

### 5.3 Backend API Contracts (`api/`)
Extend the existing zero-dependency Web Crypto + REST helpers in `api/_lib/firebaseAdmin.ts` by:
- Adding `https://www.googleapis.com/auth/identitytoolkit` to the OAuth2 service account scope in `getAccessToken()`.
- Extending `verifyFirebaseIdToken()` to return full verified claims (`uid`, `email`, `signInProvider`, `role`, `status`, `authTime`) and optionally check `validSince` / revocation when performing sensitive admin actions.
- Adding Identity Toolkit REST v1 helpers (`createAuthUser`, `setCustomUserClaims`, `updateAuthUserDisabled`, `revokeUserTokens`, `deleteAuthUser`, `sendPasswordResetOob`).

| Endpoint | Method | Access | Behavior |
| :--- | :--- | :--- | :--- |
| `/api/auth/register` | `POST` | Public | Validates `displayName`, `email`, `password` (≥ 8 chars). Creates Firebase Auth user via Identity Toolkit, sets claims (`admin`/`active` if email is in `BOOTSTRAP_ADMIN_EMAILS`, else `user`/`pending`), writes `userProfiles/{uid}`. Returns `{ ok: true, status }` (never leaks internal details; maps duplicate email to HTTP 409). |
| `/api/auth/record-login` | `POST` | `active` user | Verifies Bearer token (`status === 'active'`), updates `lastLoginAt` in `userProfiles/{uid}` (and backfills `userProfiles/{uid}` if an existing pre-feature account logs in). |
| `/api/admin/users` | `GET` | `admin` (`active`) | Lists `userProfiles` ordered by `createdAt` desc, supports `status`, `role`, and `q` (search) query params plus summary counts (`total`, `pending`, `active`, `disabled`, `rejected`, `admins`). |
| `/api/admin/users` | `POST` | `admin` (`active`) | Creates an `active` Firebase Auth user + custom claims + `userProfiles/{uid}`, optionally triggers password reset email, writes `user_created` audit log. |
| `/api/admin/users/[uid]` | `PATCH` | `admin` (`active`) | Updates `role`, `status`, `displayName`, or `rejectionReason`. Enforces no-self-demote, no-self-disable, and ≥1 active admin invariant. Syncs custom claims, toggles Auth `disabled` + revokes refresh tokens when disabling, updates `userProfiles/{uid}`, and writes audit log. |
| `/api/admin/users/[uid]` | `DELETE` | `admin` (`active`) | Enforces no-self-delete and ≥1 active admin invariant. Deletes Firebase Auth user and `userProfiles/{uid}` (and `users/{uid}` subcollections if `?purgePlan=true`), writes `user_deleted` audit log. |
| `/api/admin/users/[uid]/reset-password` | `POST` | `admin` (`active`) | Triggers Firebase password reset email for `uid` and writes `password_reset_sent` audit log. |
| `/api/admin/audit-logs` | `GET` | `admin` (`active`) | Returns recent `adminAuditLogs` ordered by `createdAt` desc (paginated). |
| `/api/room-notify` | `POST` | `active` user | **Updated:** Rejects anonymous tokens or non-`active` users (`403`), ensuring suspended/pending accounts cannot trigger room push notifications. |

### 5.4 Real-Time Claim & Revocation Sync
Firebase ID tokens cache custom claims for up to 1 hour. To close that window:
1. On every sign-in, the client calls `user.getIdTokenResult(true)` to read fresh claims.
2. While signed in, `AccountStore` subscribes to `onSnapshot(doc(db, 'userProfiles', uid))`.
3. Whenever the snapshot reports a `role` or `status` that differs from the active token claims, the client immediately calls `user.getIdTokenResult(true)`:
   - If `status !== 'active'`, `AccountStore` disconnects cloud/room listeners, signs out Firebase Auth, and displays the `AccountStatusPage` (`disabled` / `rejected` / `pending`).
   - If `role` changed between `'user'` and `'admin'`, `AccountStore` updates `user.role` in state so the sidebar and `UsersAdminPage` access update immediately.
4. When an admin disables a user, the backend also calls Identity Toolkit token revocation so stale tokens fail verification on backend endpoints immediately.

### 5.5 Firestore Security Rules (`firestore.rules`)
When implementing, **`firestore.rules` must be authored using the `firestore-rules-author` specialist**. Target rule semantics:

```javascript
function signedInPasswordUser() {
  return request.auth != null
    && request.auth.token.firebase.sign_in_provider == 'password';
}

function isApprovedUser() {
  return signedInPasswordUser()
    && request.auth.token.status == 'active';
}

function isAdmin() {
  return isApprovedUser()
    && request.auth.token.role == 'admin';
}
```
- `users/{uid}` & subcollections (`vendors`, `budget`, `tasks`, `seserahan`, `shopping`, `contacts`, `guests`, `trash`, `pushTokens`): Require `isApprovedUser() && request.auth.uid == uid`.
- `rooms/{roomId}` & subcollections: Require `isApprovedUser()` (retiring anonymous access completely; `list` on `/rooms` remains forbidden). `presence/{clientId}` and `pushTokens/{clientId}` continue enforcing `request.auth.uid == clientId` plus `isApprovedUser()`.
- `userProfiles/{uid}`:
  - `allow get`: `(signedInPasswordUser() && request.auth.uid == uid) || isAdmin()`
  - `allow list`: `isAdmin()`
  - `allow create, update, delete`: `false` (server Admin API only)
- `adminAuditLogs/{logId}`:
  - `allow read`: `isAdmin()`
  - `allow write`: `false` (server Admin API only)

### 5.6 Clean Architecture & Codebase Impact Map

| Layer | Action | Files & Responsibilities |
| :--- | :--- | :--- |
| **`@domain`** | Create / Modify | • Modify `src/domain/repositories/AccountRepository.ts`: add `role: UserRole`, `status: UserStatus` to `AccountUser`; replace `signIn` semantics with email/password.<br>• Create `src/domain/entities/user.ts`: `UserRole`, `UserStatus`, `ManagedUser`, `AdminAuditEntry`, `UserDirectorySummary`.<br>• Create `src/domain/repositories/UserManagementRepository.ts`: port interface for admin user & audit log operations. |
| **`@application`** | Create | • `src/application/use-cases/authValidation.ts`: pure validation for registration, login, password strength/match, error mapping.<br>• `src/application/use-cases/userManagement.ts`: pure RBAC & safety guards (`canDemoteUser`, `canDisableUser`, `canDeleteUser`, filtering/sorting helpers). |
| **`@infrastructure`** | Create / Modify | • Modify `src/infrastructure/firebase/config.ts`: **remove** `GoogleAuthProvider`, `signInWithGoogle`, `getGoogleRedirectResult`, `signInAnon`; **add** `registerAccount` (calls `/api/auth/register`), `signInWithEmail`, `sendPasswordReset`, `changeUserPassword`, `getCurrentClaims(forceRefresh)`, `subscribeUserProfile`.<br>• Modify `src/infrastructure/firebase/FirestoreRoomRepository.ts`: remove `signInAnon()` calls; assert active authenticated `uid`.<br>• Modify `src/infrastructure/firebase/messaging.ts`: remove `signInAnon()` fallback; require authenticated user.<br>• Create `src/infrastructure/api/AuthApiRepository.ts` & `src/infrastructure/api/AdminUsersApiRepository.ts`.<br>• Modify `src/infrastructure/i18n/resources/en.ts` & `id.ts`: remove Google-specific strings; add auth, pending/disabled status, and admin user management strings. |
| **`@presentation`** | Create / Modify | • Modify `src/presentation/app/App.tsx`: wrap `Shell` in `AuthGate`; lazy-load `UsersAdminPage` for `page === 'users'`.<br>• Modify `src/presentation/state/AccountStore.tsx`: support email/password login, register, reset password, role/status claims, live profile snapshot sync, clean sign-out cache reset.<br>• Modify `src/presentation/state/RoomStore.tsx`: remove `signInAnon` import/calls; require active authenticated user; preserve pending `?room=` intent across login.<br>• Modify `src/presentation/state/NavStore.tsx`, `src/presentation/components/layout/pages.ts`, `Sidebar.tsx`, `MobileDrawer.tsx`: add role-gated `'users'` page + pending-count badge + non-admin fallback guard.<br>• Modify `src/presentation/components/SyncCoordinator.tsx`, `SettingsModal.tsx`, `ShareModal.tsx`: replace Google Sign-In UI & copy with Email/Password Evermore Account UI + Change Password section.<br>• Create `src/presentation/pages/AuthPage.tsx`, `src/presentation/components/AccountStatusPage.tsx`, `src/presentation/pages/UsersAdminPage.tsx`, `src/presentation/components/admin/UserFormModal.tsx`. |
| **`api/`** | Create / Modify | • Modify `api/_lib/firebaseAdmin.ts` & `api/room-notify.ts`.<br>• Create `api/auth/register.ts`, `api/auth/record-login.ts`, `api/admin/users.ts`, `api/admin/users/[uid].ts`, `api/admin/users/[uid]/reset-password.ts`, `api/admin/audit-logs.ts`. |
| **Root / Config** | Modify | • `firestore.rules` (via `firestore-rules-author`).<br>• `.env.example`: document Email/Password provider setup (instead of Anonymous) and `BOOTSTRAP_ADMIN_EMAILS`. |

---

## 6. Edge Cases, Migration & Rollout

### 6.1 Offline / Local Dev & Automated Tests (`firebaseEnabled === false`)
Per `AGENTS.md`, `npm run dev` without `.env.local` and component tests using `src/test/renderWithProviders.tsx` run with `firebaseEnabled === false`.
- When `firebaseEnabled === false`, `AuthGate` bypasses login (or provides a configurable mock/offline dev session) so local offline UI development and existing `vitest` suites remain functional without Firebase credentials.
- Auth-specific and Admin-specific tests will explicitly test `AuthGate`, `AuthPage`, `AccountStatusPage`, `UsersAdminPage`, and `Sidebar` with mocked `AccountContext` / `UserManagementRepository` states (`signedOut`, `pending`, `rejected`, `disabled`, `active user`, `active admin`).

### 6.2 Bootstrapping the First Admin
- Set `BOOTSTRAP_ADMIN_EMAILS=admin@example.com` in Vercel environment variables (and `.env.local` for local API testing).
- When that email registers via `/api/auth/register`, the backend automatically assigns `{ role: 'admin', status: 'active' }` so the initial administrator can log in immediately and begin approving other users.

### 6.3 Existing Data & User Cutover
- Before deploying the mandatory auth gate to production, notify any existing Google-signed-in or local-only users to export a JSON backup from **Settings → Export Data**.
- Once they register an Email/Password account and are approved by an admin, they can restore their wedding plan via **Settings → Import Data** (or if migrating an existing `users/{uid}` Firestore document, an admin can run a one-off migration script mapping old UID → new UID).

### 6.4 Phased Implementation & Verification Roadmap

| Phase | Scope | Verification Criteria |
| :--- | :--- | :--- |
| **Phase 1: Backend Auth & Retire Google/Anon** | Extend `api/_lib/firebaseAdmin.ts`, implement `/api/auth/register` & `/api/auth/record-login`, update `/api/room-notify`, remove `signInWithGoogle` & `signInAnon` across `config.ts`, `FirestoreRoomRepository.ts`, `messaging.ts`, `RoomStore.tsx`. | Unit tests for `authValidation`, `firebaseAdmin` token claim parsing, and `/api/auth/register` (pending default, bootstrap admin, duplicate email 409). |
| **Phase 2: Auth Gate & Email/Password UI** | Build `AuthPage`, `AccountStatusPage`, `AuthGate`, update `AccountStore`, `SettingsModal` (change password, Evermore Account copy), `ShareModal`, `SyncCoordinator`, `en.ts`/`id.ts`. Preserve `?room=` across login. | Component tests via `renderWithProviders` verifying unauthenticated gate, pending/rejected/disabled screens, deep-link `?room=` preservation, and `en`/`id` parity (`src/presentation/i18n.test.tsx`). |
| **Phase 3: Admin API & Firestore Rules** | Implement `/api/admin/users*` and `/api/admin/audit-logs`; update `firestore.rules` using `firestore-rules-author`. | Unit tests for all admin endpoints: `401` unauthenticated, `403` non-admin, `400` self-demote/self-delete/last-admin guards, `200` approve/reject/disable/delete + audit log writes. |
| **Phase 4: Admin User Management UI** | Add role-gated `'users'` route in `NavStore`/`pages.ts`/`Sidebar`/`MobileDrawer`, build lazy `UsersAdminPage`, `UserFormModal`, audit log view, and real-time `userProfiles/{uid}` claim refresh. | UI tests verifying non-admins never see Users nav & are redirected; admins see pending badge, KPI strip, approve/reject/role/suspend/delete actions. Full gate: `npm run typecheck && npm run lint && npm test && npm run build`. |
