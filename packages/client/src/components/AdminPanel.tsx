import { useState, useEffect, useCallback } from 'react';
import { useAdminConfig } from '../hooks/useAdminConfig';
import { AdminRetrievalSection } from './AdminRetrievalSection';
import { AdminReRankingSection } from './AdminReRankingSection';
import { AdminProviderSection } from './AdminProviderSection';
import { AdminPresetsSection } from './AdminPresetsSection';
import { LoadingState } from './LoadingState';
import { ErrorMessage } from './ErrorMessage';
import type { AdminConfigEditable } from '../types';

/** Strips apiKeyStatus from AdminConfig to get editable fields. */
function toEditable(config: {
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;
  categoryBoost: number;
  typeBoost: number;
  textSearchWeight: number;
  dimensionSimilarityWeight: number;
  minScoreThreshold: number;
  reRankingEnabled: boolean;
  reRankingCandidates: number;
  aiTimeout: number;
  model: string;
}): AdminConfigEditable {
  return {
    maxCandidates: config.maxCandidates,
    maxResults: config.maxResults,
    minLayerResults: config.minLayerResults,
    categoryBoost: config.categoryBoost,
    typeBoost: config.typeBoost,
    textSearchWeight: config.textSearchWeight,
    dimensionSimilarityWeight: config.dimensionSimilarityWeight,
    minScoreThreshold: config.minScoreThreshold,
    reRankingEnabled: config.reRankingEnabled,
    reRankingCandidates: config.reRankingCandidates,
    aiTimeout: config.aiTimeout,
    model: config.model,
  };
}

/** Computes the diff between current form values and the loaded config. */
function computeDiff(
  formValues: AdminConfigEditable,
  serverValues: AdminConfigEditable,
): Partial<AdminConfigEditable> {
  const diff: Partial<AdminConfigEditable> = {};
  for (const key of Object.keys(formValues) as Array<keyof AdminConfigEditable>) {
    if (formValues[key] !== serverValues[key]) {
      Object.assign(diff, { [key]: formValues[key] });
    }
  }
  return diff;
}

export function AdminPanel() {
  const { config, isLoading, isSaving, error, successMessage, loadConfig, saveConfig, clearMessages } = useAdminConfig();
  const [formValues, setFormValues] = useState<AdminConfigEditable | null>(null);

  // Load config on mount
  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  // Sync form values when config loads or updates
  useEffect(() => {
    if (config) {
      setFormValues(toEditable(config));
    }
  }, [config]);

  const handleFieldChange = useCallback((field: keyof AdminConfigEditable, value: string | number | boolean) => {
    setFormValues((prev) => {
      if (!prev) return prev;
      return { ...prev, [field]: value };
    });
  }, []);

  const handleLoadPreset = useCallback((presetConfig: AdminConfigEditable) => {
    setFormValues({ ...presetConfig });
  }, []);

  const handleSave = useCallback(() => {
    if (!formValues || !config) return;

    const serverValues = toEditable(config);
    const diff = computeDiff(formValues, serverValues);

    if (Object.keys(diff).length === 0) {
      // No changes -- do nothing
      return;
    }

    saveConfig(diff);
  }, [formValues, config, saveConfig]);

  // Determine if there are unsaved changes
  const hasChanges = formValues && config
    ? Object.keys(computeDiff(formValues, toEditable(config))).length > 0
    : false;

  if (isLoading && !config) {
    return (
      <div className="admin-panel" id="admin-panel" role="tabpanel" aria-labelledby="admin-tab">
        <LoadingState />
      </div>
    );
  }

  if (error && !config) {
    return (
      <div className="admin-panel" id="admin-panel" role="tabpanel" aria-labelledby="admin-tab">
        <h2>Admin Configuration</h2>
        <ErrorMessage message={error} onDismiss={clearMessages} />
      </div>
    );
  }

  if (!formValues || !config) {
    return null;
  }

  return (
    <div className="admin-panel" id="admin-panel" role="tabpanel" aria-labelledby="admin-tab">
      <h2>Admin Configuration</h2>

      {successMessage && (
        <div className="admin-success" role="status">
          {successMessage}
        </div>
      )}

      {error && (
        <ErrorMessage message={error} onDismiss={clearMessages} />
      )}

      <AdminRetrievalSection values={formValues} onChange={handleFieldChange} />
      <AdminReRankingSection values={formValues} onChange={handleFieldChange} />
      <AdminProviderSection
        values={formValues}
        apiKeyStatus={config.apiKeyStatus}
        supportedModels={config.supportedModels}
        onChange={handleFieldChange}
      />
      <AdminPresetsSection
        currentValues={formValues}
        onLoadPreset={handleLoadPreset}
      />

      <div className="admin-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSave}
          disabled={isSaving || !hasChanges}
        >
          {isSaving ? 'Saving...' : 'Save Configuration'}
        </button>
        {hasChanges && (
          <span className="admin-unsaved-indicator">Unsaved changes</span>
        )}
      </div>
    </div>
  );
}
