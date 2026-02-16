import { useState, useCallback, useEffect } from 'react';
import { ImageUpload } from './ImageUpload';
import { PromptInput } from './PromptInput';
import { ComparisonResults } from './ComparisonResults';
import { LoadingState } from './LoadingState';
import { ErrorMessage } from './ErrorMessage';
import { searchByImage } from '../api';
import type { SearchResponse, ConfigPreset } from '../types';

const PRESETS_KEY = 'admin-config-presets';

function loadPresets(): ConfigPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ConfigPreset[];
  } catch {
    return [];
  }
}

interface EvaluatePanelProps {
  isActive: boolean;
}

export function EvaluatePanel({ isActive }: EvaluatePanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState('');
  const [presets, setPresets] = useState<ConfigPreset[]>([]);
  const [presetAName, setPresetAName] = useState('');
  const [presetBName, setPresetBName] = useState('');
  const [resultsA, setResultsA] = useState<SearchResponse | null>(null);
  const [resultsB, setResultsB] = useState<SearchResponse | null>(null);
  const [isLoadingA, setIsLoadingA] = useState(false);
  const [isLoadingB, setIsLoadingB] = useState(false);
  const [errorA, setErrorA] = useState<string | null>(null);
  const [errorB, setErrorB] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(false);

  // Reload presets from localStorage whenever the tab becomes active
  useEffect(() => {
    if (isActive) {
      setPresets(loadPresets());
    }
  }, [isActive]);

  const handleFileSelect = useCallback((file: File | null) => {
    setSelectedFile(file);
    setResultsA(null);
    setResultsB(null);
    setErrorA(null);
    setErrorB(null);
  }, []);

  const handleCompare = useCallback(async () => {
    if (!selectedFile || !presetAName || !presetBName) return;

    const presetA = presets.find((p) => p.name === presetAName);
    const presetB = presets.find((p) => p.name === presetBName);
    if (!presetA || !presetB) return;

    setIsComparing(true);
    setResultsA(null);
    setResultsB(null);
    setErrorA(null);
    setErrorB(null);
    setIsLoadingA(true);
    setIsLoadingB(true);

    // Run both searches in parallel, each with its own config overrides
    const [resultA, resultB] = await Promise.allSettled([
      searchByImage(selectedFile, prompt || undefined, presetA.config),
      searchByImage(selectedFile, prompt || undefined, presetB.config),
    ]);

    if (resultA.status === 'fulfilled') {
      setResultsA(resultA.value);
    } else {
      setErrorA(resultA.reason instanceof Error ? resultA.reason.message : 'Search failed with Config A');
    }
    setIsLoadingA(false);

    if (resultB.status === 'fulfilled') {
      setResultsB(resultB.value);
    } else {
      setErrorB(resultB.reason instanceof Error ? resultB.reason.message : 'Search failed with Config B');
    }
    setIsLoadingB(false);

    setIsComparing(false);
  }, [selectedFile, prompt, presetAName, presetBName, presets]);

  const canCompare = selectedFile && presetAName && presetBName && presetAName !== presetBName && !isComparing;

  return (
    <div className="evaluate-panel" id="evaluate-panel" role="tabpanel" aria-labelledby="evaluate-tab">
      <h2>Side-by-Side Comparison</h2>
      <p className="evaluate-description">
        Compare search results from two different parameter configurations on the same image.
        Save presets in the Admin tab first, then select them here.
      </p>

      <ImageUpload
        selectedFile={selectedFile}
        onFileSelect={handleFileSelect}
        disabled={isComparing}
      />

      <PromptInput
        value={prompt}
        onChange={setPrompt}
        disabled={isComparing}
      />

      <div className="evaluate-preset-selectors">
        <div className="evaluate-preset-group">
          <label htmlFor="preset-a-select">Config A</label>
          <select
            id="preset-a-select"
            value={presetAName}
            onChange={(e) => setPresetAName(e.target.value)}
            disabled={isComparing}
          >
            <option value="">Select a preset...</option>
            {presets.map((p) => (
              <option key={p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="evaluate-preset-group">
          <label htmlFor="preset-b-select">Config B</label>
          <select
            id="preset-b-select"
            value={presetBName}
            onChange={(e) => setPresetBName(e.target.value)}
            disabled={isComparing}
          >
            <option value="">Select a preset...</option>
            {presets.map((p) => (
              <option key={p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {presetAName === presetBName && presetAName !== '' && (
        <p className="evaluate-warning">Select two different presets to compare.</p>
      )}

      <div className="evaluate-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleCompare}
          disabled={!canCompare}
        >
          {isComparing ? 'Comparing...' : 'Compare'}
        </button>
      </div>

      {presets.length === 0 && (
        <p className="evaluate-empty-presets">
          No presets found. Go to the Admin tab and save at least two parameter presets to enable comparison.
        </p>
      )}

      {(isLoadingA || isLoadingB) && (
        <div className="evaluate-loading">
          <LoadingState />
          <p className="evaluate-loading-detail">
            {isLoadingA && !isLoadingB && 'Running search with Config A...'}
            {!isLoadingA && isLoadingB && 'Running search with Config B...'}
            {isLoadingA && isLoadingB && 'Running searches...'}
          </p>
        </div>
      )}

      {errorA && <ErrorMessage message={`Config A: ${errorA}`} onDismiss={() => setErrorA(null)} />}
      {errorB && <ErrorMessage message={`Config B: ${errorB}`} onDismiss={() => setErrorB(null)} />}

      {resultsA && resultsB && (
        <ComparisonResults
          presetAName={presetAName}
          presetBName={presetBName}
          resultsA={resultsA}
          resultsB={resultsB}
        />
      )}
    </div>
  );
}
