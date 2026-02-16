interface ApiKeyBadgeProps {
  provider: string;
  onClear: () => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
};

export function ApiKeyBadge({ provider, onClear }: ApiKeyBadgeProps) {
  const displayName = PROVIDER_LABELS[provider] || provider;

  return (
    <div className="api-key-badge">
      <span className="api-key-badge-dot" />
      <span>{displayName} key configured</span>
      <button type="button" onClick={onClear}>
        Change
      </button>
    </div>
  );
}
