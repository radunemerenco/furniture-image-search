# Project: Image-Based Product Search

## Standing Instructions

### CHANGELOG
After every meaningful change (new feature, decision, spike result, architecture change, file restructure), append an entry to `CHANGELOG.md` at the project root. Each entry must include:
- Date
- What changed and why
- The prompt/instruction that triggered it (where relevant)

Do NOT wait for the user to remind you. This is automatic.

### Documentation
- All planning documents, spikes, and design docs go in `docs/`.
- Only `CHANGELOG.md`, `CLAUDE.md`, and `README.md` live at the project root.

### Sample Data
- `data/sample-products.json` contains 45 representative products (3 per category) for local development.
- Use this file for testing and development instead of hitting the live MongoDB every time.

### Code Style
- TypeScript throughout (frontend and backend).
- Follow KISS, DRY, separation of concerns.
- No over-engineering. Solve the current problem, not hypothetical future ones.

### Package Manager
- Use **pnpm** as the package manager for this project.

## Context
- **Catalog:** 2,500 furniture products in a read-only MongoDB Atlas. Text index on `title` (weight 2) and `description` (weight 1). 15 categories, 62 types.
- **Goal:** Upload a furniture image → AI analyzes it → return ranked matches from catalog.
- **Stack:** React + TypeScript frontend, Node.js + TypeScript backend.
- **AI Provider:** Frontier model (OpenAI, Anthropic, Google). API key from user at runtime, in-memory only.
