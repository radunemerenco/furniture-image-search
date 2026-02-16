import { useState, useRef, useCallback } from 'react';
import { searchByImage, ApiError } from '../api';
import type { SearchResponse } from '../types';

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
      const response = await searchByImage(image, prompt, undefined, controller.signal);
      setResults(response);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof ApiError) {
        setError(ERROR_MESSAGES[err.code] || err.message);
      } else if (err instanceof TypeError) {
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
