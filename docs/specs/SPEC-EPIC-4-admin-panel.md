# Technical Specification: Epic 4 -- Admin Panel

## Overview

This spec covers the full implementation of the admin panel: a backend config API endpoint (B-7) and a frontend admin UI (A-1 through A-5). No new dependencies are required.

---

## 1. Backend Changes

### 1.1 Expand SearchConfig (packages/server/src/config.ts)

Add 5 new fields to the `SearchConfig` interface and default config object:

```typescript
export interface SearchConfig {
  // Search
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;

  // Ranking
  categoryBoost: number;
  typeBoost: number;
  textSearchWeight: number;        // NEW: multiplier for textScore (default 1.0)
  dimensionSimilarityWeight: number; // NEW: weight for dimension matching (default 0.0)
  minScoreThreshold: number;       // NEW: minimum normalized score to include (default 0)

  // Re-ranking
  reRankingEnabled: boolean;       // NEW: toggle for AI re-ranking (default false)
  reRankingCandidates: number;     // NEW: how many candidates to re-rank (default 10)

  // AI
  aiTimeout: number;
  model: string;

  // Upload (read-only, not exposed to admin)
  maxImageSize: number;
  allowedMimeTypes: string[];
}
```

Default values for new fields:
- `textSearchWeight: 1.0`
- `dimensionSimilarityWeight: 0.0`
- `minScoreThreshold: 0`
- `reRankingEnabled: false`
- `reRankingCandidates: 10`

**Important:** Export config as a mutable object (it already is) so the config route can merge partial updates into it.

### 1.2 Config Route (packages/server/src/routes/config.routes.ts)

**New file.** Two endpoints:

#### GET /api/config

Returns the admin-visible config (excludes `maxImageSize` and `allowedMimeTypes` -- those are upload constraints, not tuning parameters). Also includes `apiKeyStatus` from the api-key service.

Response shape:
```typescript
interface ConfigResponse {
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;
  categoryBoost: number;
  typeBoost: number;
  textSearchWeight: number;
  dimensionSimilarityWeight: number;
  minScoreThreshold: number;
  reRankingEnabled: boolean;
  reRankingCandidates: number;
  aiTimeout: number;
  model: string;
  // Read-only metadata:
  apiKeyStatus: { provider: string; isSet: boolean };
}
```

#### PUT /api/config

Accepts a partial config object. Validates each field that's present:

| Field | Type | Validation |
|-------|------|------------|
| maxCandidates | number | > 0, integer, >= maxResults (after merge) |
| maxResults | number | > 0, integer, <= 50 |
| minLayerResults | number | > 0, integer |
| categoryBoost | number | >= 1.0 |
| typeBoost | number | >= 1.0 |
| textSearchWeight | number | >= 0 |
| dimensionSimilarityWeight | number | >= 0 |
| minScoreThreshold | number | >= 0, <= 100 |
| reRankingEnabled | boolean | true/false |
| reRankingCandidates | number | > 0, integer |
| aiTimeout | number | >= 1000, integer (at least 1 second) |
| model | string | non-empty, trimmed |

Validation approach:
1. Build a `validated` object with only known fields
2. Validate each present field individually
3. Check cross-field constraints (maxCandidates >= maxResults)
4. If any validation fails, return 400 with all errors collected
5. If valid, merge into the config object
6. Return the full updated config (same shape as GET)

Unknown fields are silently ignored. Fields not present in the PUT body are left unchanged.

### 1.3 Register Route (packages/server/src/app.ts)

Add: `app.use('/api/config', configRoutes);`

This sits alongside the existing `/api/config/api-key` route. Express will route `/api/config/api-key` to the api-key router (more specific) and `/api/config` to the config router.

**Ordering matters:** Register the api-key route BEFORE the config route so `/api/config/api-key` matches first.

### 1.4 Wire New Config Fields Into Services

The new config fields need to actually affect the search pipeline:

- **textSearchWeight**: In `ranking.service.ts`, multiply `textScore` by `config.textSearchWeight` before applying boosts.
- **minScoreThreshold**: In `ranking.service.ts`, after normalization, filter out results with `score < config.minScoreThreshold`.
- **dimensionSimilarityWeight**: Not wired in this epic (the dimension similarity scoring algorithm is complex and out of scope). The field exists as a config knob for future use. Default is 0.0.
- **reRankingEnabled / reRankingCandidates**: Not wired in this epic (the re-ranking service itself is a separate feature). The fields exist as config knobs. The admin UI displays them as "experimental" or "coming soon" is not needed -- they just toggle a boolean and number.

---

## 2. Frontend Changes

### 2.1 Navigation / Tab System

**Approach:** Simple state-based view switching in App.tsx. No routing library needed.

Add a `currentView` state: `'search' | 'admin'`. Render header tabs. Conditionally render either the search interface or the admin panel.

Tabs are always visible in the header (even before API key is set -- admin config is independent of API key for some fields).

Wait -- actually, the admin panel needs the API key to be set to be useful (you need a key to search). But the admin panel should still be accessible: you can view and change config without having a key set. The API key status display in the admin panel shows whether a key is configured.

**Decision:** Tabs appear after the API key loading check completes. Both "Search" and "Admin" tabs are always shown, regardless of whether the API key is set.

### 2.2 File Structure

New files:
```
packages/client/src/
  components/
    AdminPanel.tsx          -- A-1: Main admin container
    AdminRetrievalSection.tsx -- A-2: Retrieval parameter controls
    AdminReRankingSection.tsx -- A-3: Re-ranking toggle & config
    AdminProviderSection.tsx  -- A-4: Provider configuration display
    AdminPresetsSection.tsx   -- A-5: Parameter presets
    TabNav.tsx               -- A-1: Tab navigation component
  hooks/
    useAdminConfig.ts        -- Custom hook for config CRUD
  types.ts                   -- Add AdminConfig type
  api.ts                     -- Add getConfig/updateConfig functions
  styles/
    components.css           -- Append admin styles
```

### 2.3 Types (packages/client/src/types.ts)

Add:
```typescript
export interface AdminConfig {
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;
  categoryBoost: number;
  typeBoost: number;
  textSearchWeight: number;
  dimensionSimilarityWeight: number;
  minScoreThreshold: number;
  reRankingEnabled: boolean;
  reRankingCandidates: number;
  aiTimeout: number;
  model: string;
  apiKeyStatus: { provider: string; isSet: boolean };
}

export interface ConfigPreset {
  name: string;
  config: Omit<AdminConfig, 'apiKeyStatus'>;
  createdAt: string;
}
```

### 2.4 API Functions (packages/client/src/api.ts)

Add:
```typescript
export async function getConfig(): Promise<AdminConfig> {
  const res = await fetch(`${API_BASE}/config`);
  return handleResponse<AdminConfig>(res);
}

export async function updateConfig(
  config: Partial<Omit<AdminConfig, 'apiKeyStatus'>>
): Promise<AdminConfig> {
  const res = await fetch(`${API_BASE}/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  return handleResponse<AdminConfig>(res);
}
```

### 2.5 useAdminConfig Hook (packages/client/src/hooks/useAdminConfig.ts)

```typescript
interface UseAdminConfigReturn {
  config: AdminConfig | null;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  successMessage: string | null;
  loadConfig: () => Promise<void>;
  saveConfig: (updates: Partial<Omit<AdminConfig, 'apiKeyStatus'>>) => Promise<void>;
  clearMessages: () => void;
}
```

- `loadConfig()` called on mount and when switching to admin tab
- `saveConfig()` calls PUT /api/config, then updates local state with the response
- Success message: "Configuration saved successfully" (auto-clears after 3 seconds)
- Error message: from server response or generic "Failed to save"

### 2.6 AdminPanel Component

Container component. Calls `useAdminConfig()`. On mount, calls `loadConfig()`.

Layout:
```
[Admin Configuration]  (h2 title)
[Success/Error messages]

[Retrieval Parameters]  -- AdminRetrievalSection
[Re-ranking]           -- AdminReRankingSection
[Provider]             -- AdminProviderSection
[Presets]              -- AdminPresetsSection

[Save Configuration] button
```

**Important design decision:** A single "Save Configuration" button at the bottom applies ALL changes at once. This is simpler than per-section saves and matches how users think about config changes.

The AdminPanel maintains a local `formValues` state (derived from config on load). Each section reads from and writes to this local state. The Save button computes a diff between formValues and the loaded config, and only sends changed fields.

### 2.7 AdminRetrievalSection Component

Renders a form section with:
- `textSearchWeight` -- number input, step 0.1, min 0
- `categoryBoost` -- number input, step 0.1, min 1.0
- `typeBoost` -- number input, step 0.1, min 1.0
- `dimensionSimilarityWeight` -- number input, step 0.1, min 0
- `maxResults` -- number input, step 1, min 1, max 50
- `maxCandidates` -- number input, step 1, min 1
- `minLayerResults` -- number input, step 1, min 1
- `minScoreThreshold` -- number input, step 1, min 0, max 100

Each input has:
- A label with the parameter name
- A small description underneath explaining the parameter
- The current value as the input value

### 2.8 AdminReRankingSection Component

- `reRankingEnabled` -- checkbox
- `reRankingCandidates` -- number input, disabled when reRankingEnabled is false

### 2.9 AdminProviderSection Component

- `model` -- text input
- `aiTimeout` -- number input (displayed in seconds for UX, stored as ms)
- API key status: read-only display from `config.apiKeyStatus`

### 2.10 AdminPresetsSection Component

- "Save as Preset" button + name input
- List of saved presets with "Load" and "Delete" buttons
- "Default" preset: hardcoded with the server's default values, not deletable

localStorage key: `admin-config-presets`
Max presets: 10 (including Default)

### 2.11 TabNav Component

Simple component:
```typescript
interface TabNavProps {
  activeTab: 'search' | 'admin';
  onTabChange: (tab: 'search' | 'admin') => void;
}
```

Renders two buttons styled as tabs.

### 2.12 CSS

Append admin-specific styles to `components.css`:
- `.admin-panel` -- container padding, max-width
- `.admin-section` -- card-style section with border, padding, margin-bottom
- `.admin-section h3` -- section title
- `.admin-field` -- label + input + description group
- `.admin-field-description` -- small muted text under label
- `.admin-toggle` -- checkbox + label inline
- `.tab-nav` -- flexbox, border-bottom
- `.tab-nav-item` -- button styled as tab
- `.tab-nav-item.active` -- highlighted active tab
- `.admin-success` -- green success message (mirrors error-message style)
- `.admin-presets` -- preset list styling

---

## 3. Implementation Plan

### Step 1: Expand SearchConfig
- Modify `packages/server/src/config.ts` to add 5 new fields
- No other files change at this step

### Step 2: Create Config Route
- Create `packages/server/src/routes/config.routes.ts`
- Register in `packages/server/src/app.ts`

### Step 3: Wire Config Into Ranking Service
- Modify `packages/server/src/services/ranking.service.ts` to use `textSearchWeight` and `minScoreThreshold`

### Step 4: Add Client Types and API Functions
- Modify `packages/client/src/types.ts` to add `AdminConfig` and `ConfigPreset`
- Modify `packages/client/src/api.ts` to add `getConfig` and `updateConfig`

### Step 5: Create useAdminConfig Hook
- Create `packages/client/src/hooks/useAdminConfig.ts`

### Step 6: Create Tab Navigation
- Create `packages/client/src/components/TabNav.tsx`
- Modify `packages/client/src/App.tsx` to add tab state and conditional rendering

### Step 7: Create Admin Panel Components
- Create `packages/client/src/components/AdminPanel.tsx`
- Create `packages/client/src/components/AdminRetrievalSection.tsx`
- Create `packages/client/src/components/AdminReRankingSection.tsx`
- Create `packages/client/src/components/AdminProviderSection.tsx`
- Create `packages/client/src/components/AdminPresetsSection.tsx`

### Step 8: Add CSS
- Append admin styles to `packages/client/src/styles/components.css`

### Step 9: Verify
- TypeScript compiles cleanly (both packages)
- Vite production build succeeds
- Zero `any` types

---

## 4. Decision Log

| Decision | Rationale |
|----------|-----------|
| No routing library | KISS. Simple state toggle between two views is sufficient for a demo. |
| Single save button | Simpler mental model. User adjusts everything, then saves once. |
| Exclude upload fields from admin API | maxImageSize and allowedMimeTypes are infrastructure constraints, not tuning parameters. |
| aiTimeout displayed in seconds | UX friendliness -- nobody thinks in milliseconds. Convert on display/save. |
| Presets in localStorage | Backend is in-memory only. localStorage persists across refreshes. |
| No new dependencies | Everything is achievable with React, native fetch, and plain CSS. |
| Unknown PUT fields silently ignored | More robust than rejecting. Allows forward/backward compatibility. |
| Collect all validation errors | Better UX than failing on the first error. User can fix everything at once. |

---

## 5. Files Created/Modified Summary

### New Files (5)
- `packages/server/src/routes/config.routes.ts`
- `packages/client/src/hooks/useAdminConfig.ts`
- `packages/client/src/components/TabNav.tsx`
- `packages/client/src/components/AdminPanel.tsx`
- `packages/client/src/components/AdminRetrievalSection.tsx`
- `packages/client/src/components/AdminReRankingSection.tsx`
- `packages/client/src/components/AdminProviderSection.tsx`
- `packages/client/src/components/AdminPresetsSection.tsx`

### Modified Files (7)
- `packages/server/src/config.ts` -- add 5 new fields
- `packages/server/src/app.ts` -- register config route
- `packages/server/src/services/ranking.service.ts` -- wire textSearchWeight and minScoreThreshold
- `packages/client/src/types.ts` -- add AdminConfig and ConfigPreset types
- `packages/client/src/api.ts` -- add getConfig and updateConfig
- `packages/client/src/App.tsx` -- add tab navigation and admin view
- `packages/client/src/styles/components.css` -- add admin styles
