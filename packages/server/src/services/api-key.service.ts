import type { SupportedProvider } from '../types.js';

interface StoredKey {
  provider: SupportedProvider;
  apiKey: string;
}

let currentKey: StoredKey | null = null;

export function setApiKey(provider: SupportedProvider, apiKey: string): void {
  currentKey = { provider, apiKey };
}

export function getApiKey(): StoredKey | null {
  return currentKey;
}

export function clearApiKey(): void {
  currentKey = null;
}
