import type { AdminConfig, AdminConfigEditable, SupportedModel } from '../types';

interface AdminProviderSectionProps {
  values: AdminConfigEditable;
  apiKeyStatus: AdminConfig['apiKeyStatus'];
  supportedModels: SupportedModel[];
  onChange: (field: keyof AdminConfigEditable, value: string | number) => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
};

export function AdminProviderSection({ values, apiKeyStatus, supportedModels, onChange }: AdminProviderSectionProps) {
  // Display aiTimeout in seconds for UX (stored as ms)
  const timeoutSeconds = Math.round(values.aiTimeout / 1000);

  return (
    <section className="admin-section">
      <h3>Provider</h3>

      <div className="admin-fields">
        <div className="admin-field">
          <label htmlFor="admin-model">Model</label>
          <p className="admin-field-description">
            The AI model used for image analysis.
          </p>
          <select
            id="admin-model"
            value={values.model}
            onChange={(e) => onChange('model', e.target.value)}
          >
            {supportedModels.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </div>

        <div className="admin-field">
          <label htmlFor="admin-aiTimeout">AI Timeout (seconds)</label>
          <p className="admin-field-description">
            Maximum time to wait for an AI response before timing out.
          </p>
          <input
            id="admin-aiTimeout"
            type="number"
            value={timeoutSeconds}
            min={1}
            step={1}
            onChange={(e) => {
              const seconds = parseInt(e.target.value, 10) || 1;
              onChange('aiTimeout', seconds * 1000);
            }}
          />
        </div>

        <div className="admin-field">
          <span className="admin-field-label-text">API Key Status</span>
          <div className="admin-key-status">
            <span
              className={`admin-key-status-dot ${apiKeyStatus.isSet ? 'active' : 'inactive'}`}
            />
            {apiKeyStatus.isSet ? (
              <span>
                Key configured for{' '}
                <strong>{PROVIDER_LABELS[apiKeyStatus.provider] ?? apiKeyStatus.provider}</strong>
              </span>
            ) : (
              <span>No API key set</span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
