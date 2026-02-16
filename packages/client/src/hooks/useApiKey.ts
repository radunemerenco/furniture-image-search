import { useState, useEffect, useCallback } from 'react';
import {
  checkApiKey,
  setApiKey as setApiKeyApi,
  clearApiKey as clearApiKeyApi,
  ApiError,
} from '../api';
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
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkApiKey()
      .then((status) => {
        setIsKeySet(status.isSet);
        setProvider(status.provider);
      })
      .catch(() => {
        // Server not running or network error -- user will see the key form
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
      const message = err instanceof ApiError ? err.message : 'Failed to set API key. Is the backend running?';
      setError(message);
      throw err;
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
