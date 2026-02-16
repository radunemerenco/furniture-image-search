const MAX_LENGTH = 500;

interface PromptInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}

export function PromptInput({ value, onChange, disabled }: PromptInputProps) {
  return (
    <div className="prompt-input">
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, MAX_LENGTH))}
        placeholder="Describe what you're looking for... (optional)"
        disabled={disabled}
        maxLength={MAX_LENGTH}
        rows={2}
        aria-label="Search prompt (optional)"
      />
      {value.length > 0 && (
        <div className="prompt-char-count">
          {value.length}/{MAX_LENGTH}
        </div>
      )}
    </div>
  );
}
