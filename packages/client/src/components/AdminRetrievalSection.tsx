import type { AdminConfigEditable } from '../types';

interface AdminRetrievalSectionProps {
  values: AdminConfigEditable;
  onChange: (field: keyof AdminConfigEditable, value: number) => void;
}

interface FieldConfig {
  key: keyof AdminConfigEditable;
  label: string;
  description: string;
  min: number;
  max?: number;
  step: number;
}

const FIELDS: FieldConfig[] = [
  {
    key: 'textSearchWeight',
    label: 'Text Search Weight',
    description: 'Multiplier for MongoDB text search score. Higher values favor text relevance.',
    min: 0,
    step: 0.1,
  },
  {
    key: 'categoryBoost',
    label: 'Category Boost',
    description: 'Score multiplier when product category matches the AI analysis.',
    min: 1.0,
    step: 0.1,
  },
  {
    key: 'typeBoost',
    label: 'Type Boost',
    description: 'Score multiplier when product type matches the AI analysis.',
    min: 1.0,
    step: 0.1,
  },
  {
    key: 'dimensionSimilarityWeight',
    label: 'Dimension Similarity Weight',
    description: 'Weight for dimension-based matching. 0 disables dimension scoring.',
    min: 0,
    step: 0.1,
  },
  {
    key: 'maxResults',
    label: 'Max Results',
    description: 'Maximum number of products returned to the user.',
    min: 1,
    max: 50,
    step: 1,
  },
  {
    key: 'maxCandidates',
    label: 'Max Candidates',
    description: 'Maximum products fetched from the database before ranking. Must be >= Max Results.',
    min: 1,
    step: 1,
  },
  {
    key: 'minLayerResults',
    label: 'Min Layer Results',
    description: 'Minimum results per search layer before falling back to a broader query.',
    min: 1,
    step: 1,
  },
  {
    key: 'minScoreThreshold',
    label: 'Min Score Threshold',
    description: 'Minimum normalized score (0-100) for a result to be included.',
    min: 0,
    max: 100,
    step: 1,
  },
];

export function AdminRetrievalSection({ values, onChange }: AdminRetrievalSectionProps) {
  return (
    <section className="admin-section">
      <h3>Retrieval Parameters</h3>
      <div className="admin-fields">
        {FIELDS.map((field) => (
          <div className="admin-field" key={field.key}>
            <label htmlFor={`admin-${field.key}`}>{field.label}</label>
            <p className="admin-field-description">{field.description}</p>
            <input
              id={`admin-${field.key}`}
              type="number"
              value={values[field.key] as number}
              min={field.min}
              max={field.max}
              step={field.step}
              onChange={(e) => onChange(field.key, parseFloat(e.target.value) || 0)}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
