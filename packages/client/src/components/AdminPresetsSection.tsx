import { useState, useCallback, useEffect } from 'react';
import type { AdminConfigEditable, ConfigPreset } from '../types';

interface AdminPresetsSectionProps {
  currentValues: AdminConfigEditable;
  onLoadPreset: (config: AdminConfigEditable) => void;
}

const STORAGE_KEY = 'admin-config-presets';
const MAX_PRESETS = 10;

/** Default config values matching the server defaults. */
const DEFAULT_CONFIG: AdminConfigEditable = {
  maxCandidates: 20,
  maxResults: 10,
  minLayerResults: 5,
  categoryBoost: 1.5,
  typeBoost: 1.3,
  textSearchWeight: 1.0,
  dimensionSimilarityWeight: 0.0,
  minScoreThreshold: 0,
  reRankingEnabled: false,
  reRankingCandidates: 10,
  aiTimeout: 30_000,
  model: 'gpt-4o',
};

function loadPresetsFromStorage(): ConfigPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ConfigPreset[];
  } catch {
    return [];
  }
}

function savePresetsToStorage(presets: ConfigPreset[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}

export function AdminPresetsSection({ currentValues, onLoadPreset }: AdminPresetsSectionProps) {
  const [presets, setPresets] = useState<ConfigPreset[]>([]);
  const [newPresetName, setNewPresetName] = useState('');
  const [presetError, setPresetError] = useState<string | null>(null);

  // Load presets from localStorage on mount
  useEffect(() => {
    setPresets(loadPresetsFromStorage());
  }, []);

  const savePreset = useCallback(() => {
    const name = newPresetName.trim();
    if (!name) {
      setPresetError('Please enter a preset name.');
      return;
    }
    if (name.toLowerCase() === 'default') {
      setPresetError('"Default" is a reserved name.');
      return;
    }
    if (presets.some((p) => p.name === name)) {
      setPresetError(`A preset named "${name}" already exists.`);
      return;
    }
    if (presets.length >= MAX_PRESETS) {
      setPresetError(`Maximum of ${MAX_PRESETS} presets reached. Delete one first.`);
      return;
    }

    const newPreset: ConfigPreset = {
      name,
      config: { ...currentValues },
      createdAt: new Date().toISOString(),
    };

    const updated = [...presets, newPreset];
    setPresets(updated);
    savePresetsToStorage(updated);
    setNewPresetName('');
    setPresetError(null);
  }, [newPresetName, presets, currentValues]);

  const deletePreset = useCallback((name: string) => {
    const updated = presets.filter((p) => p.name !== name);
    setPresets(updated);
    savePresetsToStorage(updated);
  }, [presets]);

  return (
    <section className="admin-section">
      <h3>Presets</h3>
      <p className="admin-section-description">
        Save and load named configurations for quick A/B testing. Presets are stored in your browser.
      </p>

      {/* Save new preset */}
      <div className="admin-preset-save">
        <label htmlFor="admin-preset-name" className="sr-only">Preset name</label>
        <input
          id="admin-preset-name"
          type="text"
          placeholder="Preset name"
          value={newPresetName}
          maxLength={50}
          onChange={(e) => {
            setNewPresetName(e.target.value);
            setPresetError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') savePreset();
          }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={savePreset}
        >
          Save Current
        </button>
      </div>
      {presetError && <p className="admin-preset-error">{presetError}</p>}

      {/* Preset list */}
      <div className="admin-preset-list">
        {/* Default preset (always present, not deletable) */}
        <div className="admin-preset-item">
          <span className="admin-preset-name">Default</span>
          <span className="admin-preset-meta">Server defaults</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onLoadPreset(DEFAULT_CONFIG)}
          >
            Load
          </button>
        </div>

        {presets.map((preset) => (
          <div className="admin-preset-item" key={preset.name}>
            <span className="admin-preset-name">{preset.name}</span>
            <span className="admin-preset-meta">
              {new Date(preset.createdAt).toLocaleDateString()}
            </span>
            <div className="admin-preset-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onLoadPreset(preset.config)}
              >
                Load
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-danger"
                onClick={() => deletePreset(preset.name)}
              >
                Delete
              </button>
            </div>
          </div>
        ))}

        {presets.length === 0 && (
          <p className="admin-preset-empty">No saved presets yet.</p>
        )}
      </div>
    </section>
  );
}
