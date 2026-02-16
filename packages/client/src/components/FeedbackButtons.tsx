import type { FeedbackRelevance } from '../types';

interface FeedbackButtonsProps {
  productId: string;
  currentFeedback: FeedbackRelevance | null;
  onFeedback: (productId: string, relevance: FeedbackRelevance | null) => void;
}

export function FeedbackButtons({ productId, currentFeedback, onFeedback }: FeedbackButtonsProps) {
  const handleClick = (relevance: FeedbackRelevance) => {
    if (currentFeedback === relevance) {
      // Deselect if already selected
      onFeedback(productId, null);
    } else {
      onFeedback(productId, relevance);
    }
  };

  return (
    <div className="feedback-buttons">
      <span className="feedback-label">Relevant?</span>
      <button
        type="button"
        className={`feedback-btn feedback-btn-positive${currentFeedback === 'positive' ? ' active' : ''}`}
        onClick={() => handleClick('positive')}
        aria-label="Mark as relevant"
        aria-pressed={currentFeedback === 'positive'}
        title="Relevant result"
      >
        &#9650;
      </button>
      <button
        type="button"
        className={`feedback-btn feedback-btn-negative${currentFeedback === 'negative' ? ' active' : ''}`}
        onClick={() => handleClick('negative')}
        aria-label="Mark as not relevant"
        aria-pressed={currentFeedback === 'negative'}
        title="Not relevant"
      >
        &#9660;
      </button>
    </div>
  );
}
