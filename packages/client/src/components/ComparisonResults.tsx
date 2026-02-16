import { AnalysisPanel } from './AnalysisPanel';
import type { SearchResponse } from '../types';

interface ComparisonResultsProps {
  presetAName: string;
  presetBName: string;
  resultsA: SearchResponse;
  resultsB: SearchResponse;
}

const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function ComparisonResults({
  presetAName,
  presetBName,
  resultsA,
  resultsB,
}: ComparisonResultsProps) {
  // Compute overlap
  const idsA = new Set(resultsA.results.map((r) => r.product._id));
  const idsB = new Set(resultsB.results.map((r) => r.product._id));
  const overlapping = resultsA.results.filter((r) => idsB.has(r.product._id));
  const uniqueToA = resultsA.results.filter((r) => !idsB.has(r.product._id));
  const uniqueToB = resultsB.results.filter((r) => !idsA.has(r.product._id));

  // Score comparison for shared results
  const scoreDiffs = overlapping.map((rA) => {
    const rB = resultsB.results.find((r) => r.product._id === rA.product._id);
    return {
      title: rA.product.title,
      scoreA: rA.score,
      scoreB: rB?.score ?? 0,
      diff: rA.score - (rB?.score ?? 0),
    };
  });

  return (
    <div className="comparison-results">
      {/* Summary */}
      <div className="comparison-summary">
        <h3>Comparison Summary</h3>
        <div className="comparison-summary-grid">
          <div className="comparison-stat">
            <span className="comparison-stat-value">{overlapping.length}</span>
            <span className="comparison-stat-label">Shared results</span>
          </div>
          <div className="comparison-stat">
            <span className="comparison-stat-value">{uniqueToA.length}</span>
            <span className="comparison-stat-label">Only in {presetAName}</span>
          </div>
          <div className="comparison-stat">
            <span className="comparison-stat-value">{uniqueToB.length}</span>
            <span className="comparison-stat-label">Only in {presetBName}</span>
          </div>
        </div>

        {scoreDiffs.length > 0 && (
          <div className="comparison-score-table">
            <h4>Score comparison for shared results</h4>
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>{presetAName}</th>
                  <th>{presetBName}</th>
                  <th>Diff</th>
                </tr>
              </thead>
              <tbody>
                {scoreDiffs.map((row) => (
                  <tr key={row.title}>
                    <td className="comparison-product-name">{row.title}</td>
                    <td>{row.scoreA}</td>
                    <td>{row.scoreB}</td>
                    <td className={row.diff > 0 ? 'score-positive' : row.diff < 0 ? 'score-negative' : ''}>
                      {row.diff > 0 ? '+' : ''}{row.diff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side-by-side results */}
      <div className="comparison-columns">
        <div className="comparison-column">
          <h3>{presetAName}</h3>
          <AnalysisPanel analysis={resultsA.analysis} meta={resultsA.meta} />
          <div className="comparison-result-list">
            {resultsA.results.map((r, i) => (
              <div key={r.product._id} className="comparison-result-item">
                <span className="comparison-rank">{i + 1}</span>
                <div className="comparison-result-info">
                  <span className="comparison-result-title">{r.product.title}</span>
                  <span className="comparison-result-detail">
                    {r.product.category} &rsaquo; {r.product.type} | {priceFormatter.format(r.product.price)} | Score: {r.score}
                  </span>
                </div>
              </div>
            ))}
            {resultsA.results.length === 0 && (
              <p className="comparison-empty">No results</p>
            )}
          </div>
        </div>

        <div className="comparison-column">
          <h3>{presetBName}</h3>
          <AnalysisPanel analysis={resultsB.analysis} meta={resultsB.meta} />
          <div className="comparison-result-list">
            {resultsB.results.map((r, i) => (
              <div key={r.product._id} className="comparison-result-item">
                <span className="comparison-rank">{i + 1}</span>
                <div className="comparison-result-info">
                  <span className="comparison-result-title">{r.product.title}</span>
                  <span className="comparison-result-detail">
                    {r.product.category} &rsaquo; {r.product.type} | {priceFormatter.format(r.product.price)} | Score: {r.score}
                  </span>
                </div>
              </div>
            ))}
            {resultsB.results.length === 0 && (
              <p className="comparison-empty">No results</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
