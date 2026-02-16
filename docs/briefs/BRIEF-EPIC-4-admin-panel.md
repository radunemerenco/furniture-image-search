# Product Brief: Epic 4 -- Admin Panel

## Overview

Build an admin interface (backend API + frontend UI) that lets administrators tune the product search system's retrieval, ranking, and AI parameters at runtime without restarting the server.

## Scope

### In Scope
- **B-7**: Backend config endpoint (GET/PUT /api/config)
- **A-1**: Admin page/tab (separate route, not consumer-facing)
- **A-2**: Retrieval parameter controls
- **A-3**: Re-ranking toggle and config
- **A-4**: Provider configuration display
- **A-5**: Parameter presets (low priority -- include if time allows)

### Out of Scope
- Adding new AI providers (Anthropic, Google) -- just display what's configured
- Persisting config to disk/database -- in-memory only (consistent with project requirement)
- Authentication/authorization for the admin panel (demo project)

---

## Stories and Acceptance Criteria

### Story B-7: Backend Config Endpoint

**As an** admin,
**I want** to read and update search configuration via API,
**So that** the admin UI can control retrieval parameters at runtime.

**Priority:** Must Have (blocks all frontend admin stories)

**Acceptance Criteria:**

1. `GET /api/config` returns the full current configuration as JSON
2. `PUT /api/config` accepts a partial config object and merges it with current config
3. Only known config fields are accepted; unknown fields are ignored
4. Numeric fields are validated (must be positive numbers where applicable)
5. `maxResults` is capped at 50 (prevents abuse)
6. `maxCandidates` must be >= `maxResults`
7. `categoryBoost` and `typeBoost` must be >= 1.0 (a boost below 1 is a penalty, not intended)
8. `model` must be a non-empty string
9. Invalid values return 400 with a descriptive error message
10. Config changes take effect immediately on the next search (no restart needed)
11. The endpoint does NOT expose API keys or sensitive data
12. The config route is registered in app.ts alongside existing routes

**New config fields to add to SearchConfig:**
- `textSearchWeight: number` (default 1.0) -- weight multiplier for text search score
- `dimensionSimilarityWeight: number` (default 0.0) -- weight for dimension matching (0 = disabled)
- `minScoreThreshold: number` (default 0) -- minimum normalized score to include in results
- `reRankingEnabled: boolean` (default false) -- toggle for AI re-ranking pass
- `reRankingCandidates: number` (default 10) -- how many top candidates to send for re-ranking

---

### Story A-1: Admin Page/Tab

**As an** admin,
**I want** a separate admin page accessible via navigation,
**So that** I can configure the search system without cluttering the consumer search UI.

**Priority:** Must Have (container for all other admin stories)

**Acceptance Criteria:**

1. A navigation element (tab bar or header nav) exists in the app header
2. Two views are available: "Search" (the existing consumer UI) and "Admin"
3. Clicking "Admin" shows the admin panel; clicking "Search" returns to the search UI
4. The active tab/nav item is visually highlighted
5. The admin panel is a distinct view, not mixed into the search UI
6. State is preserved when switching tabs (e.g., search results remain when switching to admin and back)
7. The admin panel shows a clear title: "Admin Configuration"
8. The admin panel loads the current config from `GET /api/config` on mount
9. If the config fetch fails, an error message is shown

---

### Story A-2: Retrieval Parameter Controls

**As an** admin,
**I want** controls for tuning search retrieval parameters,
**So that** I can optimize search quality for different product categories.

**Priority:** Must Have

**Acceptance Criteria:**

1. A "Retrieval Parameters" section is visible in the admin panel
2. Controls exist for: textSearchWeight, categoryBoost, typeBoost, dimensionSimilarityWeight, maxResults, maxCandidates, minLayerResults, minScoreThreshold
3. Each control has a descriptive label explaining what it does
4. Numeric inputs show the current value from the config
5. Changes can be applied by clicking a "Save" or "Apply" button
6. After saving, a success message confirms the update
7. If saving fails (validation error), the error message from the server is displayed
8. Controls have reasonable min/max bounds matching server-side validation
9. The form does not submit if no changes have been made (button disabled or no-op)

---

### Story A-3: Re-ranking Toggle and Config

**As an** admin,
**I want** to enable/disable AI re-ranking and configure its parameters,
**So that** I can compare search quality with and without the re-ranking pass.

**Priority:** Must Have

**Acceptance Criteria:**

1. A "Re-ranking" section is visible in the admin panel
2. A toggle (checkbox or switch) controls `reRankingEnabled`
3. When re-ranking is disabled, the candidate count input is visually disabled/dimmed
4. When re-ranking is enabled, a numeric input controls `reRankingCandidates`
5. The toggle and input reflect the current server config on load
6. Changes are saved via the same "Save" mechanism as A-2
7. A brief description explains what re-ranking does

---

### Story A-4: Provider Configuration Display

**As an** admin,
**I want** to see which AI provider and model are currently configured,
**So that** I can verify the system is using the intended provider.

**Priority:** Should Have

**Acceptance Criteria:**

1. A "Provider" section is visible in the admin panel
2. The current model name is displayed and editable (text input for `model` field)
3. The AI timeout value is displayed and editable (numeric input for `aiTimeout`)
4. API key status is displayed: "Key configured" (green) or "No key set" (red) -- without showing the actual key
5. The provider name (from the API key service) is displayed
6. Changes to model and timeout are saved via the same mechanism

---

### Story A-5: Parameter Presets (Low Priority)

**As an** admin,
**I want** to save and load named parameter configurations,
**So that** I can quickly switch between different tuning profiles for A/B testing.

**Priority:** Could Have (implement if time allows)

**Acceptance Criteria:**

1. A "Presets" section is visible in the admin panel
2. Current config can be saved with a user-provided name
3. Saved presets appear in a list/dropdown
4. Selecting a preset loads its values into the form (but does not auto-save to server)
5. Presets are stored client-side (localStorage) since the backend is in-memory only
6. A "Default" preset always exists and cannot be deleted
7. User-created presets can be deleted
8. Maximum 10 presets (to prevent localStorage abuse)

---

## UX Flow

1. User opens the app -> sees the header with "Search" and "Admin" tabs
2. "Search" tab is active by default (existing behavior)
3. User clicks "Admin" -> admin panel loads, fetches current config
4. Admin sees sections: Retrieval Parameters, Re-ranking, Provider, Presets
5. Admin adjusts values, clicks "Save" -> PUT /api/config -> success/error feedback
6. Admin switches back to "Search" -> runs a search with the new config
7. (Optional) Admin saves current config as a preset for later comparison

## Implementation Order

1. B-7: Backend config endpoint (blocks everything else)
2. A-1: Admin page/tab navigation
3. A-2: Retrieval parameter controls
4. A-3: Re-ranking toggle
5. A-4: Provider display
6. A-5: Presets (if time)

## Success Criteria

- All config changes via the admin panel immediately affect the next search
- No server restart required for config changes
- Clean separation between consumer search UI and admin panel
- TypeScript strict mode throughout, zero `any` types
- Clean build with no errors or warnings

## Total Acceptance Criteria Count

- B-7: 12 criteria
- A-1: 9 criteria
- A-2: 9 criteria
- A-3: 7 criteria
- A-4: 6 criteria
- A-5: 8 criteria
- **Total: 51 criteria**
