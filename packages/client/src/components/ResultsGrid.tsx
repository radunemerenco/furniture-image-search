import type { RankedResult, FeedbackRelevance } from '../types';
import { ProductCard } from './ProductCard';

interface ResultsGridProps {
  results: RankedResult[];
  lowConfidence: boolean;
  feedbackMap: Record<string, FeedbackRelevance>;
  onFeedback: (productId: string, relevance: FeedbackRelevance | null) => void;
}

export function ResultsGrid({ results, lowConfidence, feedbackMap, onFeedback }: ResultsGridProps) {
  if (results.length === 0) {
    return (
      <div className="empty-state">
        <p>
          {lowConfidence
            ? 'The image may not contain recognizable furniture. Try uploading a clearer furniture photo.'
            : 'No matching products found. Try a different image or adjust your search prompt.'}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="results-header">
        {results.length} {results.length === 1 ? 'result' : 'results'} found
      </div>
      <div className="results-grid">
        {results.map((result, index) => (
          <ProductCard
            key={result.product._id}
            result={result}
            rank={index + 1}
            feedback={feedbackMap[result.product._id] ?? null}
            onFeedback={onFeedback}
          />
        ))}
      </div>
    </div>
  );
}
