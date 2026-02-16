import { useState } from 'react';
import type { FormEvent } from 'react';
import type { SupportedProvider } from '../types';

interface ApiKeyFormProps {
  onSetKey: (provider: SupportedProvider, apiKey: string) => Promise<void>;
  error: string | null;
  isLoading: boolean;
}

const SUPPORTED_PROVIDERS: { value: SupportedProvider; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
];

export function ApiKeyForm({ onSetKey, error, isLoading }: ApiKeyFormProps) {
  const [provider, setProvider] = useState<SupportedProvider>('openai');
  const [apiKey, setApiKey] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setValidationError('Please enter your API key.');
      return;
    }

    try {
      await onSetKey(provider, trimmedKey);
    } catch {
      // Error is handled by the parent hook -- displayed via the error prop
    }
  };

  const displayError = validationError || error;

  return (
    <div className="api-key-form-wrapper">
      <form className="api-key-form" onSubmit={handleSubmit}>
        <h2>Get Started</h2>
        <p>
          Enter your AI provider API key to start searching for furniture.
          Your key is sent to the server for image analysis but is never stored to disk.
        </p>

        <div className="form-group">
          <label htmlFor="provider">AI Provider</label>
          <select
            id="provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value as SupportedProvider)}
            disabled={isLoading}
          >
            {SUPPORTED_PROVIDERS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="apiKey">API Key</label>
          <input
            id="apiKey"
            type="password"
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setValidationError(null);
            }}
            placeholder="sk-..."
            disabled={isLoading}
            autoComplete="off"
          />
          {displayError && <div className="form-error">{displayError}</div>}
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-full-width"
          disabled={isLoading}
        >
          {isLoading ? 'Connecting...' : 'Save & Continue'}
        </button>
      </form>
    </div>
  );
}
