import type { ImageAnalysis, SearchResponse } from '../types';
import { SearchMetadata } from './SearchMetadata';

interface AnalysisPanelProps {
  analysis: ImageAnalysis;
  meta: SearchResponse['meta'];
}

export function AnalysisPanel({ analysis, meta }: AnalysisPanelProps) {
  const isLowConfidence = analysis.confidence < 0.3;
  const confidencePercent = Math.round(analysis.confidence * 100);

  const panelClasses = [
    'analysis-panel',
    isLowConfidence ? 'low-confidence' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={panelClasses}>
      <h3>AI Analysis</h3>

      {isLowConfidence && (
        <div className="analysis-warning">
          Low confidence -- the image may not contain recognizable furniture.
        </div>
      )}

      <div className="analysis-grid">
        <div className="analysis-item">
          <div className="analysis-item-label">Category</div>
          <div className="analysis-item-value">
            {analysis.category === 'unknown' ? 'Unknown' : analysis.category}
          </div>
        </div>

        <div className="analysis-item">
          <div className="analysis-item-label">Type</div>
          <div className="analysis-item-value">
            {analysis.type === 'unknown' ? 'Unknown' : analysis.type}
          </div>
        </div>

        <div className="analysis-item">
          <div className="analysis-item-label">Style</div>
          <div className="analysis-item-value">
            {analysis.style || 'Not detected'}
          </div>
        </div>

        <div className="analysis-item">
          <div className="analysis-item-label">Material</div>
          <div className="analysis-item-value">
            {analysis.material || 'Not detected'}
          </div>
        </div>

        <div className="analysis-item">
          <div className="analysis-item-label">Color</div>
          <div className="analysis-item-value">
            {analysis.color || 'Not detected'}
          </div>
        </div>

        <div className="analysis-item">
          <div className="analysis-item-label">Size Estimate</div>
          <div className="analysis-item-value">
            {analysis.sizeEstimate.charAt(0).toUpperCase() + analysis.sizeEstimate.slice(1)}
          </div>
        </div>

        <div className="analysis-item">
          <div className="analysis-item-label">Confidence</div>
          <div className="analysis-item-value">{confidencePercent}%</div>
        </div>
      </div>

      {analysis.searchKeywords.length > 0 && (
        <div className="analysis-keywords">
          {analysis.searchKeywords.map((keyword) => (
            <span key={keyword} className="analysis-keyword">
              {keyword}
            </span>
          ))}
        </div>
      )}

      <SearchMetadata meta={meta} />
    </div>
  );
}
