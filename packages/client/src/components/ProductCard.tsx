import type { RankedResult, FeedbackRelevance } from '../types';
import { FeedbackButtons } from './FeedbackButtons';

interface ProductCardProps {
  result: RankedResult;
  rank: number;
  feedback: FeedbackRelevance | null;
  onFeedback: (productId: string, relevance: FeedbackRelevance | null) => void;
}

const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function ProductCard({ result, rank, feedback, onFeedback }: ProductCardProps) {
  const { product, score, matchReasons } = result;

  return (
    <div className="product-card">
      <div className="product-card-rank">{rank}</div>

      <div className="product-card-title" title={product.title}>
        {product.title}
      </div>

      <div className="product-card-category">
        {product.category} &rsaquo; {product.type}
      </div>

      <div className="product-card-price">
        {priceFormatter.format(product.price)}
      </div>

      <div className="product-card-dimensions">
        W {product.width} &times; H {product.height} &times; D {product.depth} cm
      </div>

      <div className="product-card-score">
        <div className="product-card-score-bar">
          <div
            className="product-card-score-fill"
            style={{ width: `${score}%` }}
          />
        </div>
        <div className="product-card-score-text">
          Relevance: {score}/100
        </div>
      </div>

      <div className="product-card-reasons">
        {matchReasons.map((reason) => (
          <span key={reason} className="product-card-reason">
            {reason}
          </span>
        ))}
      </div>

      <FeedbackButtons
        productId={product._id}
        currentFeedback={feedback}
        onFeedback={onFeedback}
      />
    </div>
  );
}
