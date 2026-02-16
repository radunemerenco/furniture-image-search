# Product Brief: Epic 3 -- Frontend Search UI

**Status:** Ready for Architecture
**Date:** 2026-02-16
**Stories:** F-1 through F-6
**Depends on:** Epic 2 (Backend Core Search API -- fully implemented)

---

## 1. Problem Statement

The backend search pipeline is complete: a user can set an API key, upload a furniture image, and receive ranked product matches via REST endpoints. But there is no user interface. The API can only be used via curl or Postman.

We need a clean, functional React UI that lets a furniture shopper:
1. Configure their AI provider API key (one-time setup)
2. Upload a photo of furniture they like
3. Optionally refine the search with a text prompt
4. See ranked product matches with relevance scores
5. See what the AI "understood" from their image (transparency)

This is a take-home interview assignment. The UI must be clean, responsive, and demonstrate good React/TypeScript engineering. It does not need to be visually stunning -- clarity and correctness matter more than polish.

---

## 2. MVP Scope Decision

All 6 stories are in scope. This is the user-facing application -- skipping any story leaves a visible gap.

### Must Have (ship these)

| Story | What | Why MVP |
|-------|------|---------|
| **F-1** | API key input | Without this, nothing works. The backend requires an API key before search. |
| **F-2** | Image upload UI | The core user action. Must support both click-to-browse and drag-and-drop. |
| **F-3** | Search results display | The core value output. Users need to see matched products. |
| **F-5** | Loading & error states | A search takes 3-10 seconds (AI + MongoDB). Without loading states, the app feels broken. Error states prevent confusion. |

### Should Have (high value, build alongside Must Have)

| Story | What | Why not deferred |
|-------|------|-----------------|
| **F-4** | Optional prompt input | Low effort (a single text field), high value. The backend already supports it via the multipart form's "prompt" field. |
| **F-6** | Search metadata display | Shows what the AI extracted (category, style, material, etc.). Differentiator that demonstrates transparency in the pipeline. Reviewers will appreciate seeing the AI analysis. |

### Rationale

All 6 stories are achievable in a single implementation pass. F-4 is literally a text input that gets appended to the FormData. F-6 is rendering the `analysis` object from the response. Neither adds meaningful complexity.

---

## 3. User Stories and Acceptance Criteria

### F-1: API Key Input

**Story:** As a user, I want to enter my OpenAI API key when I first use the app so that the system can analyze my uploaded images.

**Acceptance Criteria:**
- [ ] On first load (no key configured), the app shows an API key configuration form prominently.
- [ ] The form has a provider selector (dropdown/select) showing supported providers. For MVP: "OpenAI" only.
- [ ] The form has a password-type text input for the API key.
- [ ] Submitting the form calls `POST /api/config/api-key` with `{ provider, apiKey }`.
- [ ] On success, the form is dismissed and the search UI is shown.
- [ ] On failure (400 from backend), the error message is displayed inline.
- [ ] The app checks `GET /api/config/api-key` on load to determine if a key is already set (server may still have one from a previous session if not restarted).
- [ ] If a key is already set, skip the configuration form and show the search UI directly.
- [ ] There is a way to change/clear the key later (a small settings control or button accessible from the search UI).
- [ ] The API key is never displayed in the UI after submission (password field, no local storage, no state exposure).

**Edge Cases:**
- User submits empty key: validation should happen client-side before the API call.
- Server restart clears the key: the user will see the config form again. This is expected behavior.
- User pastes a key with leading/trailing whitespace: trim it before sending.

---

### F-2: Image Upload UI

**Story:** As a user, I want to upload a photo of furniture so that the system can find similar products in the catalog.

**Acceptance Criteria:**
- [ ] A visible upload area that supports click-to-browse and drag-and-drop.
- [ ] Accepted file types: JPEG, PNG, WebP (matching backend validation).
- [ ] The upload area shows visual feedback when dragging a file over it (e.g., border highlight).
- [ ] After selecting a file, show an image preview within the upload area.
- [ ] Show the file name and size alongside the preview.
- [ ] A "Remove" or "Clear" button to remove the selected image and start over.
- [ ] A "Search" button that is enabled only when an image is selected.
- [ ] Clicking "Search" sends the image to `POST /api/search` as multipart/form-data.
- [ ] Maximum file size: 5 MB. If the user selects a larger file, show an error message before uploading (client-side validation).
- [ ] If the user selects a non-image file, show an error message (client-side validation).

**Edge Cases:**
- Dragging a non-image file: reject and show error.
- Dragging multiple files: use only the first valid image.
- Very large images (> 5 MB): reject client-side with a clear message, never send to the server.
- User selects a new image while results are showing: clear the results and show the new preview.

---

### F-3: Search Results Display

**Story:** As a user, I want to see ranked product matches displayed as cards so that I can find products similar to my uploaded image.

**Acceptance Criteria:**
- [ ] Results are displayed as a grid or list of product cards.
- [ ] Each card shows: product title, category, type, price (formatted as currency), dimensions (W x H x D), and relevance score (0-100).
- [ ] The relevance score is displayed visually (e.g., a score badge or bar) plus the numeric value.
- [ ] Match reasons are shown on each card (e.g., "Category match: Chairs", "Style match: Modern").
- [ ] Cards are ordered by score (highest first) -- this is already the order from the backend.
- [ ] The total number of results is displayed (e.g., "10 results found").
- [ ] When no results are found (empty `results` array), show a friendly empty state: "No matching products found. Try a different image or adjust your search prompt."
- [ ] When the AI confidence is very low (< 0.3), show a message: "The image may not contain recognizable furniture."

**Edge Cases:**
- Products with very long titles: truncate with ellipsis.
- Products with $0 price: display as "$0.00" (do not hide).
- All results have the same score (100): still display them in order.

---

### F-4: Optional Prompt Input

**Story:** As a user, I want to type a text refinement alongside my image so that I can narrow or redirect the search (e.g., "something similar but in oak" or "under $500").

**Acceptance Criteria:**
- [ ] A text input field is visible alongside the image upload area.
- [ ] The field has a descriptive placeholder: e.g., "Describe what you're looking for... (optional)"
- [ ] The text is sent as a `prompt` field in the same multipart/form-data request alongside the image.
- [ ] The prompt field is optional -- search works without it.
- [ ] The prompt text is preserved across searches (not cleared after results come back) so the user can modify and re-search.

**Edge Cases:**
- Very long prompts: limit to 500 characters client-side.
- Prompt-only search (no image): not supported. The search button requires an image. The prompt is supplementary.

---

### F-5: Loading & Error States

**Story:** As a user, I want clear feedback during search (loading) and clear messages when something goes wrong (errors) so that I am never confused about the state of the application.

**Acceptance Criteria:**
- [ ] When a search is in progress, show a loading indicator (spinner or skeleton) in the results area.
- [ ] The search button is disabled during a search to prevent duplicate submissions.
- [ ] The loading indicator includes a brief message: "Analyzing your image..." or "Searching for matches..."
- [ ] Backend errors are displayed as user-friendly messages mapped from error codes:
  - `NO_API_KEY` -> "Please configure your API key to start searching."
  - `INVALID_API_KEY` -> "Your API key was rejected. Please check it and try again."
  - `INVALID_IMAGE` -> "Invalid image file. Please upload a JPEG, PNG, or WebP image under 5 MB."
  - `AI_PROVIDER_ERROR` -> "The AI service encountered an error. Please try again."
  - `AI_PROVIDER_TIMEOUT` -> "The AI service took too long. Please try again."
  - `CATALOG_UNAVAILABLE` -> "The product catalog is temporarily unavailable. Please try again later."
  - `INTERNAL_ERROR` -> "Something went wrong. Please try again."
- [ ] Errors are shown in a dismissable banner or message area in the results section.
- [ ] Network errors (server unreachable) are caught and displayed: "Could not connect to the server. Is the backend running?"
- [ ] After an error, the user can try again without refreshing the page.

**Edge Cases:**
- User navigates or changes image during a search: cancel or ignore the pending result.
- Multiple rapid search clicks: prevent by disabling the button.
- Backend returns an unexpected response shape: fall back to generic error message.

---

### F-6: Search Metadata Display

**Story:** As a user, I want to see what the AI "understood" from my uploaded image so that I have transparency into why certain products were matched.

**Acceptance Criteria:**
- [ ] After a search, display the `analysis` object from the response in a readable format.
- [ ] Show: category, type, style, material, color, size estimate, confidence score, and search keywords.
- [ ] The confidence score is displayed as a percentage (e.g., "92% confident").
- [ ] The display is positioned near the results (above or beside) but does not dominate the results area.
- [ ] If confidence is low (< 0.3), the metadata section is styled with a warning tone (e.g., muted or orange) to indicate the AI was uncertain.
- [ ] The metadata section includes a heading like "AI Analysis" or "What we detected" for clarity.
- [ ] The search metadata (totalCandidates, queryLayers, searchTime) is shown in a subtle/secondary display (e.g., small text below the analysis): "Found 18 candidates across 3 search layers in 3.4s"

**Edge Cases:**
- Unknown category/type: display "Unknown" rather than hiding the field.
- Empty search keywords: hide the keywords line.
- Very fast search (< 500ms): display time in ms; otherwise display in seconds.

---

## 4. UX Flow

```
1. User lands on the page
   |
   ├─ [No API key configured] → Show API Key Setup Form
   |   └─ User enters key → POST /api/config/api-key → Success → Show Search UI
   |
   └─ [API key already set] → Show Search UI directly

2. Search UI
   ┌────────────────────────────────────────────────┐
   |  [Settings gear/button to change API key]      |
   |                                                |
   |  ┌──────────────────────────────────────────┐  |
   |  |  Drag & drop an image here or browse     |  |
   |  |  [Image preview when selected]           |  |
   |  |  [Remove button]                         |  |
   |  └──────────────────────────────────────────┘  |
   |                                                |
   |  [Optional prompt text input]                  |
   |  [Search button]                               |
   |                                                |
   |  ── Results Area ──────────────────────────── |
   |  [Loading spinner during search]               |
   |  [Error message if failed]                     |
   |  [AI Analysis metadata panel]                  |
   |  [Product cards grid]                          |
   └────────────────────────────────────────────────┘
```

---

## 5. Dependencies

| Dependency | Status | Notes |
|-----------|--------|-------|
| Backend API (Epic 2) | Complete | All 4 endpoints implemented and tested. |
| `packages/client` scaffold | Complete | React + Vite + TypeScript configured. Proxy to backend set up. |
| Backend running locally | Runtime | User needs `pnpm dev` running for the server on port 3000. |

---

## 6. Success Criteria

This epic is done when:

1. A user can configure an API key through the UI and the app transitions to the search interface.
2. A user can upload a furniture image (drag-and-drop or file picker), see a preview, and trigger a search.
3. Search results appear as product cards with title, price, dimensions, score, and match reasons.
4. The AI analysis (what the AI detected from the image) is displayed transparently.
5. Loading states, error states, and empty states are all handled gracefully.
6. The optional text prompt can be submitted alongside the image.
7. The code is clean, typed (no `any`), and organized into clear components with separation of concerns.

---

## 7. Non-Goals

- No CSS framework or component library is required. Plain CSS or CSS modules is fine. The goal is clean and functional, not design-system-polished.
- No client-side routing (react-router). This is a single-page application with a single view.
- No global state library (Redux, Zustand). React state and context are sufficient.
- No image cropping, editing, or resizing. Upload as-is.
- No product detail pages. Cards show all relevant info inline.
- No pagination. The backend returns max 10 results.
- No persistent client-side storage. Everything is in React state.

---

## 8. Implementation Order

```
1. F-1: API key input — gate everything behind key configuration
2. F-2: Image upload UI — the core user action
3. F-4: Optional prompt input — a simple text field, build alongside F-2
4. F-5: Loading states — needed before F-3 makes sense
5. F-3: Search results display — render the response
6. F-6: Search metadata display — render the analysis object
7. F-5 remainder: Error states — wire up all error code mappings
```

This order front-loads the input side (key, image, prompt), then builds the output side (loading, results, metadata, errors).
