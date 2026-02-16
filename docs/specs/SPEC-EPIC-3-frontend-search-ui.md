# Technical Specification: Epic 3 -- Frontend Search UI

**Status:** Ready for Implementation
**Date:** 2026-02-16
**Brief:** `docs/briefs/BRIEF-EPIC-3-frontend-search-ui.md`
**Stories:** F-1, F-2, F-3, F-4, F-5, F-6

---

## 1. Overview

This spec defines the React + TypeScript frontend for the image-based product search application. The frontend is a single-page app that lives at `packages/client`. It communicates with the backend (already implemented at `packages/server`) via 4 REST endpoints proxied through Vite's dev server.

The UI has two states: (1) API key configuration (shown when no key is set), and (2) search interface (image upload, optional prompt, results display, metadata). No client-side routing is needed.

---

## 2. Architecture

```
packages/client/src/
  main.tsx                    # React root (exists, will be updated)
  App.tsx                     # Top-level component, manages app state
  types.ts                    # Shared TypeScript types (mirrors backend response types)
  api.ts                      # API client functions (fetch wrappers)
  components/
    ApiKeyForm.tsx             # F-1: API key configuration form
    ImageUpload.tsx            # F-2: Drag-and-drop / file picker with preview
    PromptInput.tsx            # F-4: Optional text refinement input
    SearchButton.tsx           # Search trigger button with loading state
    ResultsGrid.tsx            # F-3: Grid of product result cards
    ProductCard.tsx            # F-3: Individual product result card
    AnalysisPanel.tsx          # F-6: AI analysis metadata display
    SearchMetadata.tsx         # F-6: Search pipeline metadata (time, layers, candidates)
    ErrorMessage.tsx           # F-5: Error display component
    LoadingState.tsx           # F-5: Loading spinner/skeleton
    ApiKeyBadge.tsx            # Small indicator showing key status + change button
  hooks/
    useApiKey.ts               # Hook for API key state management
    useSearch.ts               # Hook for search state management (upload, loading, results, errors)
  styles/
    index.css                  # Global styles, CSS variables, resets
    App.css                    # App layout styles
    components.css             # Component-specific styles
```

### Design Decisions

1. **No component library.** Plain CSS with CSS variables for theming. Keeps the bundle small and avoids framework lock-in. A clean sans-serif font (system font stack) is sufficient.

2. **No routing library.** The app has one view with two states (key form vs. search UI). A simple conditional render in `App.tsx` handles this.

3. **No state management library.** Two custom hooks (`useApiKey` and `useSearch`) encapsulate all state. The `App.tsx` component composes them.

4. **API client as plain functions.** The `api.ts` module exports typed async functions that wrap `fetch()`. No axios or other HTTP library needed.

5. **Types mirror the backend.** `types.ts` defines the same interfaces as `packages/server/src/types.ts` (Product, ImageAnalysis, RankedResult, SearchResponse, ErrorResponse, ApiKeyStatus). These are copied, not shared via a workspace package -- keeping it simple.

---

## 3. Shared Types

**File: `packages/client/src/types.ts`**

```typescript
// Mirrors packages/server/src/types.ts -- the API response shapes

export interface Product {
  _id: string;
  title: string;
  description: string;
  category: string;
  type: string;
  price: number;
  width: number;
  height: number;
  depth: number;
}

export interface ImageAnalysis {
  category: string;
  type: string;
  style: string;
  material: string;
  color: string;
  sizeEstimate: 'small' | 'medium' | 'large';
  searchKeywords: string[];
  confidence: number;
}

export interface RankedResult {
  product: Product;
  score: number;
  matchReasons: string[];
}

export interface SearchResponse {
  results: RankedResult[];
  analysis: ImageAnalysis;
  meta: {
    totalCandidates: number;
    queryLayers: Array<'tight' | 'medium' | 'broad'>;
    searchTime: number;
  };
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiKeyStatus {
  provider: string;
  isSet: boolean;
}

export type SupportedProvider = 'openai';
```

---

## 4. API Client

**File: `packages/client/src/api.ts`**

All API calls go through this module. Each function is typed and handles response parsing.

```typescript
import type { ApiKeyStatus, SearchResponse, ErrorResponse, SupportedProvider } from './types';

const API_BASE = '/api';

class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorBody: ErrorResponse;
    try {
      errorBody = await response.json();
    } catch {
      throw new ApiError('NETWORK_ERROR', `Server returned ${response.status}`, response.status);
    }
    throw new ApiError(
      errorBody.error.code,
      errorBody.error.message,
      response.status,
    );
  }
  return response.json();
}

// --- API Key endpoints ---

export async function checkApiKey(): Promise<ApiKeyStatus> {
  const res = await fetch(`${API_BASE}/config/api-key`);
  return handleResponse<ApiKeyStatus>(res);
}

export async function setApiKey(provider: SupportedProvider, apiKey: string): Promise<ApiKeyStatus> {
  const res = await fetch(`${API_BASE}/config/api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, apiKey }),
  });
  return handleResponse<ApiKeyStatus>(res);
}

export async function clearApiKey(): Promise<ApiKeyStatus> {
  const res = await fetch(`${API_BASE}/config/api-key`, {
    method: 'DELETE',
  });
  return handleResponse<ApiKeyStatus>(res);
}

// --- Search endpoint ---

export async function searchByImage(
  image: File,
  prompt?: string,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const formData = new FormData();
  formData.append('image', image);
  if (prompt && prompt.trim()) {
    formData.append('prompt', prompt.trim());
  }

  const res = await fetch(`${API_BASE}/search`, {
    method: 'POST',
    body: formData,
    signal,
  });
  return handleResponse<SearchResponse>(res);
}

export { ApiError };
```

### Key decisions:
- **`ApiError` class** carries `code` and `status` so the UI can map error codes to user-friendly messages.
- **`AbortSignal`** on search allows cancellation if the user starts a new search before the previous one completes.
- **No `Content-Type` header** on the search request -- the browser sets the correct multipart boundary automatically when using `FormData`.

---

## 5. Custom Hooks

### 5.1 useApiKey

**File: `packages/client/src/hooks/useApiKey.ts`**

Manages API key lifecycle: check on mount, set, clear.

```typescript
import { useState, useEffect, useCallback } from 'react';
import { checkApiKey, setApiKey as setApiKeyApi, clearApiKey as clearApiKeyApi, ApiError } from '../api';
import type { SupportedProvider } from '../types';

interface UseApiKeyReturn {
  isKeySet: boolean;
  provider: string;
  isLoading: boolean;
  error: string | null;
  setKey: (provider: SupportedProvider, apiKey: string) => Promise<void>;
  clearKey: () => Promise<void>;
}

export function useApiKey(): UseApiKeyReturn {
  const [isKeySet, setIsKeySet] = useState(false);
  const [provider, setProvider] = useState('');
  const [isLoading, setIsLoading] = useState(true); // true initially for the check
  const [error, setError] = useState<string | null>(null);

  // Check key status on mount
  useEffect(() => {
    checkApiKey()
      .then((status) => {
        setIsKeySet(status.isSet);
        setProvider(status.provider);
      })
      .catch(() => {
        // Server probably not running -- will show connection error later
        setIsKeySet(false);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const setKey = useCallback(async (prov: SupportedProvider, apiKey: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const status = await setApiKeyApi(prov, apiKey);
      setIsKeySet(status.isSet);
      setProvider(status.provider);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Failed to set API key.';
      setError(message);
      throw err; // Re-throw so the form can handle it
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearKey = useCallback(async () => {
    setError(null);
    try {
      await clearApiKeyApi();
      setIsKeySet(false);
      setProvider('');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Failed to clear API key.';
      setError(message);
    }
  }, []);

  return { isKeySet, provider, isLoading, error, setKey, clearKey };
}
```

### 5.2 useSearch

**File: `packages/client/src/hooks/useSearch.ts`**

Manages the search lifecycle: submit, loading, results, errors, cancellation.

```typescript
import { useState, useRef, useCallback } from 'react';
import { searchByImage, ApiError } from '../api';
import type { SearchResponse } from '../types';

// Map backend error codes to user-friendly messages
const ERROR_MESSAGES: Record<string, string> = {
  NO_API_KEY: 'Please configure your API key to start searching.',
  INVALID_API_KEY: 'Your API key was rejected. Please check it and try again.',
  INVALID_IMAGE: 'Invalid image file. Please upload a JPEG, PNG, or WebP image under 5 MB.',
  AI_PROVIDER_ERROR: 'The AI service encountered an error. Please try again.',
  AI_PROVIDER_TIMEOUT: 'The AI service took too long to respond. Please try again.',
  CATALOG_UNAVAILABLE: 'The product catalog is temporarily unavailable. Please try again later.',
  INTERNAL_ERROR: 'Something went wrong. Please try again.',
};

interface UseSearchReturn {
  results: SearchResponse | null;
  isSearching: boolean;
  error: string | null;
  search: (image: File, prompt?: string) => Promise<void>;
  clearResults: () => void;
  clearError: () => void;
}

export function useSearch(): UseSearchReturn {
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const search = useCallback(async (image: File, prompt?: string) => {
    // Cancel any in-flight search
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsSearching(true);
    setError(null);
    setResults(null);

    try {
      const response = await searchByImage(image, prompt, controller.signal);
      setResults(response);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return; // Cancelled -- do nothing
      }
      if (err instanceof ApiError) {
        setError(ERROR_MESSAGES[err.code] || err.message);
      } else if (err instanceof TypeError) {
        // Network error (server unreachable)
        setError('Could not connect to the server. Is the backend running?');
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsSearching(false);
        abortControllerRef.current = null;
      }
    }
  }, []);

  const clearResults = useCallback(() => {
    setResults(null);
    setError(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return { results, isSearching, error, search, clearResults, clearError };
}
```

---

## 6. Components

### 6.1 App.tsx

**File: `packages/client/src/App.tsx`**

Top-level component that composes all pieces.

```typescript
// State logic:
// 1. On mount, useApiKey checks if key is already set
// 2. If not set -> show ApiKeyForm
// 3. If set -> show search UI (ImageUpload + PromptInput + SearchButton + results area)
// 4. Search UI contains: upload area, prompt input, search button, results/loading/error

// Layout:
// - Header with app title + ApiKeyBadge (when key is set)
// - Main content area:
//   - If no key: ApiKeyForm centered
//   - If key set: Two-column or single-column layout
//     - Left/top: ImageUpload + PromptInput + SearchButton
//     - Right/bottom: AnalysisPanel + ResultsGrid (or LoadingState or ErrorMessage)
```

### 6.2 ApiKeyForm.tsx (F-1)

**Props:** `onKeySet: () => void`

- Renders a form with provider select (single option: "OpenAI") and password input.
- Client-side validation: key must not be empty.
- On submit: calls `setApiKey()` from the `useApiKey` hook.
- Shows inline error if the API call fails.
- Shows a brief explanation: "Enter your OpenAI API key to get started. Your key is sent to the server for image analysis but is never stored to disk."

### 6.3 ImageUpload.tsx (F-2)

**Props:** `selectedFile: File | null, onFileSelect: (file: File | null) => void, disabled: boolean`

- Renders a drop zone with a dashed border.
- Handles `onDragOver`, `onDragEnter`, `onDragLeave`, `onDrop` events for drag-and-drop.
- Contains a hidden `<input type="file" accept="image/jpeg,image/png,image/webp" />`.
- Click anywhere in the drop zone triggers the file input.
- **Validation (client-side):**
  - File type must be JPEG, PNG, or WebP. Check `file.type`.
  - File size must be <= 5 MB. Check `file.size`.
  - Reject with inline error message if invalid.
- When a valid file is selected, show:
  - Image preview via `URL.createObjectURL(file)` (revoke on cleanup/change).
  - File name and size (formatted: "photo.jpg - 2.3 MB").
  - A "Remove" button that calls `onFileSelect(null)`.
- Drag-over state: add a CSS class for visual feedback (e.g., border color change, background change).

### 6.4 PromptInput.tsx (F-4)

**Props:** `value: string, onChange: (value: string) => void, disabled: boolean`

- Simple `<textarea>` or `<input type="text">` with:
  - Placeholder: "Describe what you're looking for... (optional)"
  - maxLength: 500
  - Character count display when > 0 characters typed
- Disabled during search.

### 6.5 SearchButton.tsx

**Props:** `onClick: () => void, disabled: boolean, isSearching: boolean`

- A primary button: "Search" when idle, "Searching..." when active.
- Disabled when: no image selected, or search in progress.
- Shows a small inline spinner when searching.

### 6.6 ResultsGrid.tsx (F-3)

**Props:** `results: RankedResult[]`

- Renders a responsive grid of `ProductCard` components.
- Shows count header: "X results found"
- Uses CSS Grid with `auto-fill, minmax(320px, 1fr)` for responsive layout.

### 6.7 ProductCard.tsx (F-3)

**Props:** `result: RankedResult, rank: number`

- Card layout showing:
  - **Rank badge** (1, 2, 3, etc.) in the top corner.
  - **Title** (truncated to 2 lines with CSS).
  - **Category & Type** as a breadcrumb: "Chairs > Armchair"
  - **Price** formatted: "$469.99" using `Intl.NumberFormat`.
  - **Dimensions**: "W 104 x H 78 x D 26 cm"
  - **Score**: A visual bar (width proportional to score) + numeric value "Score: 85"
  - **Match reasons**: Rendered as small badges/tags. Each reason as a pill.

### 6.8 AnalysisPanel.tsx (F-6)

**Props:** `analysis: ImageAnalysis`

- Rendered as a panel/card above or beside the results.
- Heading: "AI Analysis"
- Displays each attribute as a label-value pair:
  - Category: Tables
  - Type: Console Table
  - Style: Industrial
  - Material: maple
  - Color: Beige
  - Size Estimate: medium
  - Confidence: 92%
  - Keywords: narrow, hallway, entryway (as small pills/badges)
- If confidence < 0.3: add a warning style and message "Low confidence - the image may not contain recognizable furniture."
- Keywords line is hidden if `searchKeywords` is empty.

### 6.9 SearchMetadata.tsx (F-6)

**Props:** `meta: SearchResponse['meta']`

- Small secondary text below or within the analysis panel.
- Format: "Found {totalCandidates} candidates across {queryLayers.length} search layers in {formatted time}"
- Time formatting: if < 1000ms, show as "Xms"; otherwise "X.Xs"

### 6.10 ErrorMessage.tsx (F-5)

**Props:** `message: string, onDismiss: () => void`

- Styled as a red/warning banner.
- Shows the error message text.
- Has a dismiss/close button.
- Uses role="alert" for accessibility.

### 6.11 LoadingState.tsx (F-5)

**Props:** none (or optional message)

- CSS spinner animation.
- Text: "Analyzing your image and searching for matches..."
- Centered in the results area.

### 6.12 ApiKeyBadge.tsx

**Props:** `provider: string, onClear: () => void`

- Small indicator in the header: "OpenAI key configured" with a "Change" button.
- Clicking "Change" calls `onClear()`, which clears the key and shows the ApiKeyForm again.

---

## 7. Styling Approach

**File: `packages/client/src/styles/index.css`**

Global resets and CSS variables:

```css
:root {
  --color-primary: #2563eb;
  --color-primary-hover: #1d4ed8;
  --color-error: #dc2626;
  --color-warning: #f59e0b;
  --color-success: #16a34a;
  --color-text: #1f2937;
  --color-text-secondary: #6b7280;
  --color-bg: #f9fafb;
  --color-surface: #ffffff;
  --color-border: #e5e7eb;
  --radius: 8px;
  --shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  --shadow-md: 0 4px 6px rgba(0, 0, 0, 0.07);
  --font: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: var(--font);
  color: var(--color-text);
  background: var(--color-bg);
  line-height: 1.5;
}
```

**Styling convention:** Use a single `components.css` file rather than CSS modules or styled-components. Each component's styles are namespaced by a `.component-name` class prefix. This is the simplest approach that still keeps styles organized.

---

## 8. Implementation Plan

### Step 1: Types, API Client, and CSS foundation
- Create `src/types.ts` with all shared types.
- Create `src/api.ts` with all API functions.
- Create `src/styles/index.css` with global resets and variables.
- Create `src/styles/components.css` (empty, will be filled per component).
- Update `index.html` to link the CSS.
- **Files:** types.ts, api.ts, styles/index.css, styles/components.css

### Step 2: API Key Form (F-1)
- Create `useApiKey` hook.
- Create `ApiKeyForm` component.
- Create `ApiKeyBadge` component.
- Update `App.tsx` to use the hook and conditionally render the form vs. search UI.
- Update `main.tsx` to import styles and render `App`.
- Add CSS for these components.
- **Files:** hooks/useApiKey.ts, components/ApiKeyForm.tsx, components/ApiKeyBadge.tsx, App.tsx, main.tsx

### Step 3: Image Upload (F-2) and Prompt Input (F-4)
- Create `ImageUpload` component with drag-and-drop and file picker.
- Create `PromptInput` component.
- Create `SearchButton` component.
- Wire them into `App.tsx`.
- Add CSS for upload area, prompt, and button.
- **Files:** components/ImageUpload.tsx, components/PromptInput.tsx, components/SearchButton.tsx

### Step 4: Search Hook and Loading/Error States (F-5)
- Create `useSearch` hook with search, loading, error, and cancellation logic.
- Create `LoadingState` component.
- Create `ErrorMessage` component.
- Wire the hook into `App.tsx`: search button triggers `search()`, results area shows loading/error.
- Add CSS for loading and error components.
- **Files:** hooks/useSearch.ts, components/LoadingState.tsx, components/ErrorMessage.tsx

### Step 5: Search Results Display (F-3)
- Create `ProductCard` component.
- Create `ResultsGrid` component.
- Wire into `App.tsx`: when `results` is not null, render the grid.
- Handle empty results state inline.
- Add CSS for cards and grid.
- **Files:** components/ProductCard.tsx, components/ResultsGrid.tsx

### Step 6: Search Metadata Display (F-6)
- Create `AnalysisPanel` component.
- Create `SearchMetadata` component.
- Wire into `App.tsx`: show above/beside results when search response is available.
- Add CSS for analysis panel and metadata.
- **Files:** components/AnalysisPanel.tsx, components/SearchMetadata.tsx

### Step 7: Polish and Integration
- Review all states: initial, key form, search idle, search loading, results, empty results, error.
- Ensure responsive layout works on smaller screens.
- Remove any placeholder content from `main.tsx`.
- TypeScript compile check: `pnpm --filter client exec tsc --noEmit`.
- **Files:** Various touch-ups across existing files.

---

## 9. Error Handling Strategy

### Client-side validation (before API call):
- Image file type check: `file.type` must be in `['image/jpeg', 'image/png', 'image/webp']`
- Image file size check: `file.size <= 5 * 1024 * 1024`
- API key non-empty check
- Prompt length check: <= 500 characters

### API error handling (after API call):
- The `api.ts` module throws `ApiError` with `code`, `message`, and `status`.
- The `useSearch` hook maps error codes to user-friendly messages.
- Network failures (TypeError from fetch) map to "Could not connect to the server."
- Abort errors are silently ignored.

### Error display:
- Search errors show in the results area as a dismissable banner.
- API key errors show inline in the form.
- Validation errors show inline next to the relevant input.

---

## 10. Testing Strategy

### What to test:
1. **API client functions** -- Unit test with mocked `fetch`. Verify correct request construction and error parsing.
2. **Custom hooks** -- Test with React Testing Library's `renderHook`. Verify state transitions.
3. **Components** -- Snapshot or behavioral tests for key components (ApiKeyForm submission, ImageUpload drag-and-drop, ProductCard rendering).

### Priority for MVP:
For the take-home, the code quality review matters more than test coverage. Focus on:
- Clean component structure
- Proper TypeScript types (no `any`)
- Error handling at every boundary
- Clean separation between API, hooks, and components

### Test infrastructure (if time permits):
```
devDependencies:
  vitest: ^3.0.0
  @testing-library/react: ^16.0.0
  @testing-library/jest-dom: ^6.0.0
  jsdom: ^26.0.0
```

---

## 11. Responsive Layout

- **Desktop (>= 768px):** Single column layout. Upload area at the top, results below.
- **All widths:** Results grid uses CSS Grid with `auto-fill, minmax(320px, 1fr)` to naturally adapt.
- **Mobile (< 768px):** Everything stacks vertically. Cards go full-width.

No breakpoint-heavy design. The CSS Grid approach handles responsiveness naturally.

---

## 12. Accessibility

Minimum requirements:
- All interactive elements are keyboard-accessible.
- Form inputs have associated labels.
- Error messages use `role="alert"`.
- The file input has an accessible label.
- Color is not the sole indicator of state (error text + icon, not just red color).
- Score indicators have text alternatives (numeric value alongside visual bar).

---

## Decision Log

| Decision | Options Considered | Chosen | Rationale |
|----------|-------------------|--------|-----------|
| State management | Redux, Zustand, Context, hooks | Custom hooks | Two hooks cover all state. No library needed for this scope. |
| HTTP client | axios, ky, fetch | fetch | Native, no dependency. Error handling is straightforward with a small wrapper. |
| CSS approach | CSS Modules, Tailwind, styled-components, plain CSS | Plain CSS with variables | Simplest. No build config changes. Keeps the demo readable for reviewers. |
| Component structure | Single large file, many small files | Many small files | Each component is focused. Easy to review, easy to test. |
| File upload | react-dropzone library, custom implementation | Custom implementation | The drag-and-drop API is simple enough. Avoids a dependency for a straightforward feature. |
| Type sharing | Shared workspace package, copy types | Copy types | Keeps packages independent. The types are stable and small. No build complexity. |
| Layout | Flexbox, CSS Grid, both | CSS Grid for results, Flexbox for everything else | Grid handles responsive card layout naturally. Flexbox for form layouts. |
