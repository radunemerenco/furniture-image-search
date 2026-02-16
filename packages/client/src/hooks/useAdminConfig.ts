import { useState, useCallback, useRef, useEffect } from 'react';
import { getConfig, updateConfig, ApiError } from '../api';
import type { AdminConfig, AdminConfigEditable } from '../types';

interface UseAdminConfigReturn {
  config: AdminConfig | null;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  successMessage: string | null;
  loadConfig: () => Promise<void>;
  saveConfig: (updates: Partial<AdminConfigEditable>) => Promise<void>;
  clearMessages: () => void;
}

export function useAdminConfig(): UseAdminConfigReturn {
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear the auto-dismiss timer on unmount
  useEffect(() => {
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  const clearMessages = useCallback(() => {
    setError(null);
    setSuccessMessage(null);
  }, []);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const cfg = await getConfig();
      setConfig(cfg);
    } catch (err) {
      const message = err instanceof ApiError
        ? err.message
        : 'Failed to load configuration. Is the backend running?';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const saveConfig = useCallback(async (updates: Partial<AdminConfigEditable>) => {
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);

    // Clear any pending success timer
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
    }

    try {
      const updatedConfig = await updateConfig(updates);
      setConfig(updatedConfig);
      setSuccessMessage('Configuration saved successfully.');

      // Auto-dismiss success message after 3 seconds
      successTimerRef.current = setTimeout(() => {
        setSuccessMessage(null);
        successTimerRef.current = null;
      }, 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to save configuration.');
      }
    } finally {
      setIsSaving(false);
    }
  }, []);

  return {
    config,
    isLoading,
    isSaving,
    error,
    successMessage,
    loadConfig,
    saveConfig,
    clearMessages,
  };
}
