import type { AdminConfigEditable } from '../types';

interface AdminReRankingSectionProps {
  values: AdminConfigEditable;
  onChange: (field: keyof AdminConfigEditable, value: boolean | number) => void;
}

export function AdminReRankingSection({ values, onChange }: AdminReRankingSectionProps) {
  return (
    <section className="admin-section">
      <h3>Re-ranking</h3>
      <p className="admin-section-description">
        When enabled, top search candidates are sent back to the AI model for
        a second relevance assessment. This improves ranking quality at the cost
        of additional latency and API usage.
      </p>

      <div className="admin-fields">
        <div className="admin-field">
          <div className="admin-toggle">
            <input
              id="admin-reRankingEnabled"
              type="checkbox"
              checked={values.reRankingEnabled}
              onChange={(e) => onChange('reRankingEnabled', e.target.checked)}
            />
            <label htmlFor="admin-reRankingEnabled">Enable AI Re-ranking</label>
          </div>
        </div>

        <div className="admin-field">
          <label htmlFor="admin-reRankingCandidates">Re-ranking Candidates</label>
          <p className="admin-field-description">
            Number of top candidates to send to the AI for re-ranking.
          </p>
          <input
            id="admin-reRankingCandidates"
            type="number"
            value={values.reRankingCandidates}
            min={1}
            step={1}
            disabled={!values.reRankingEnabled}
            onChange={(e) => onChange('reRankingCandidates', parseInt(e.target.value, 10) || 1)}
          />
        </div>
      </div>
    </section>
  );
}
