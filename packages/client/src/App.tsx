import { useState, useCallback } from 'react';
import { useApiKey } from './hooks/useApiKey';
import { useSearch } from './hooks/useSearch';
import { submitFeedback } from './api';
import { TabNav } from './components/TabNav';
import { ApiKeyForm } from './components/ApiKeyForm';
import { ApiKeyBadge } from './components/ApiKeyBadge';
import { ImageUpload } from './components/ImageUpload';
import { PromptInput } from './components/PromptInput';
import { SearchButton } from './components/SearchButton';
import { LoadingState } from './components/LoadingState';
import { ErrorMessage } from './components/ErrorMessage';
import { AnalysisPanel } from './components/AnalysisPanel';
import { ResultsGrid } from './components/ResultsGrid';
import { AdminPanel } from './components/AdminPanel';
import { EvaluatePanel } from './components/EvaluatePanel';
import type { TabId } from './components/TabNav';
import type { FeedbackRelevance } from './types';

export function App() {
  const apiKey = useApiKey();
  const searchState = useSearch();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('search');
  const [feedbackMap, setFeedbackMap] = useState<Record<string, FeedbackRelevance>>({});

  const handleFileSelect = useCallback(
    (file: File | null) => {
      setSelectedFile(file);
      // Clear previous results and feedback when the file changes
      searchState.clearResults();
      setFeedbackMap({});
    },
    [searchState.clearResults],
  );

  const handleSearch = useCallback(() => {
    if (selectedFile) {
      searchState.search(selectedFile, prompt || undefined);
      setFeedbackMap({});
    }
  }, [selectedFile, prompt, searchState.search]);

  const handleFeedback = useCallback(
    (productId: string, relevance: FeedbackRelevance | null) => {
      // Update local state immediately (optimistic UI)
      setFeedbackMap((prev) => {
        const next = { ...prev };
        if (relevance === null) {
          delete next[productId];
        } else {
          next[productId] = relevance;
        }
        return next;
      });

      // Send to backend (fire-and-forget)
      if (relevance && searchState.results) {
        const result = searchState.results.results.find((r) => r.product._id === productId);
        if (result) {
          submitFeedback({
            productId,
            searchSessionId: searchState.results.meta.searchSessionId,
            relevance,
            resultRank: searchState.results.results.indexOf(result) + 1,
            resultScore: result.score,
          }).catch(() => {
            // Silently ignore feedback submission errors
          });
        }
      }
    },
    [searchState.results],
  );

  // Loading state while checking initial API key status
  if (apiKey.isLoading && !apiKey.isKeySet) {
    return (
      <div className="app">
        <header className="app-header">
          <h1>Furniture Image Search</h1>
        </header>
        <main className="app-main">
          <LoadingState />
        </main>
      </div>
    );
  }

  // API key not configured -- show the setup form (with admin/evaluate tabs still accessible)
  if (!apiKey.isKeySet) {
    return (
      <div className="app">
        <header className="app-header">
          <h1>Furniture Image Search</h1>
          <TabNav activeTab={activeTab} onTabChange={setActiveTab} />
        </header>
        <main className="app-main">
          <div hidden={activeTab !== 'search'}>
            <ApiKeyForm
              onSetKey={apiKey.setKey}
              error={apiKey.error}
              isLoading={apiKey.isLoading}
            />
          </div>
          <div hidden={activeTab !== 'admin'}>
            <AdminPanel />
          </div>
          <div hidden={activeTab !== 'evaluate'}>
            <EvaluatePanel isActive={activeTab === 'evaluate'} />
          </div>
        </main>
      </div>
    );
  }

  // Main interface with tabs
  const lowConfidence = searchState.results
    ? searchState.results.analysis.confidence < 0.3
    : false;

  return (
    <div className="app">
      <header className="app-header">
        <h1>Furniture Image Search</h1>
        <div className="app-header-right">
          <TabNav activeTab={activeTab} onTabChange={setActiveTab} />
          <ApiKeyBadge provider={apiKey.provider} onClear={apiKey.clearKey} />
        </div>
      </header>

      <main className="app-main">
        <div
          id="search-panel"
          role="tabpanel"
          aria-labelledby="search-tab"
          hidden={activeTab !== 'search'}
        >
          <ImageUpload
            selectedFile={selectedFile}
            onFileSelect={handleFileSelect}
            disabled={searchState.isSearching}
          />

          <PromptInput
            value={prompt}
            onChange={setPrompt}
            disabled={searchState.isSearching}
          />

          <SearchButton
            onClick={handleSearch}
            disabled={!selectedFile}
            isSearching={searchState.isSearching}
          />

          {searchState.error && (
            <ErrorMessage
              message={searchState.error}
              onDismiss={searchState.clearError}
            />
          )}

          {searchState.isSearching && <LoadingState />}

          {searchState.results && !searchState.isSearching && (
            <>
              <AnalysisPanel
                analysis={searchState.results.analysis}
                meta={searchState.results.meta}
              />
              <ResultsGrid
                results={searchState.results.results}
                lowConfidence={lowConfidence}
                feedbackMap={feedbackMap}
                onFeedback={handleFeedback}
              />
            </>
          )}
        </div>

        <div hidden={activeTab !== 'admin'}>
          <AdminPanel />
        </div>

        <div hidden={activeTab !== 'evaluate'}>
          <EvaluatePanel isActive={activeTab === 'evaluate'} />
        </div>
      </main>
    </div>
  );
}
