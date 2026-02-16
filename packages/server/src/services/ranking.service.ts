import config from '../config.js';
import type { ImageAnalysis, CandidateProduct, RankedResult } from '../types.js';

/**
 * Ranks candidate products using textScore + heuristic boosts.
 * Returns the top maxResults, sorted by score descending, normalized to 0-100.
 */
export function rankResults(
  candidates: CandidateProduct[],
  analysis: ImageAnalysis,
): RankedResult[] {
  if (candidates.length === 0) return [];

  // Step 1: Compute raw boosted scores
  const scored = candidates.map((candidate) => {
    const { product, textScore } = candidate;
    let score = textScore * config.textSearchWeight;
    const matchReasons: string[] = [];

    // Category boost
    if (
      product.category.toLowerCase() === analysis.category.toLowerCase() &&
      analysis.category !== 'unknown'
    ) {
      score *= config.categoryBoost;
      matchReasons.push(`Category match: ${product.category}`);
    }

    // Type boost
    if (
      product.type.toLowerCase() === analysis.type.toLowerCase() &&
      analysis.type !== 'unknown'
    ) {
      score *= config.typeBoost;
      matchReasons.push(`Type match: ${product.type}`);
    }

    // Match reason for style (if style appears in title or description)
    if (
      analysis.style &&
      (product.title.toLowerCase().includes(analysis.style.toLowerCase()) ||
       product.description.toLowerCase().includes(analysis.style.toLowerCase()))
    ) {
      matchReasons.push(`Style match: ${analysis.style}`);
    }

    // Match reason for material
    if (
      analysis.material &&
      (product.title.toLowerCase().includes(analysis.material.toLowerCase()) ||
       product.description.toLowerCase().includes(analysis.material.toLowerCase()))
    ) {
      matchReasons.push(`Material match: ${analysis.material}`);
    }

    // Match reason for color
    if (
      analysis.color &&
      (product.title.toLowerCase().includes(analysis.color.toLowerCase()) ||
       product.description.toLowerCase().includes(analysis.color.toLowerCase()))
    ) {
      matchReasons.push(`Color match: ${analysis.color}`);
    }

    // If no specific match reasons, add a generic one
    if (matchReasons.length === 0) {
      matchReasons.push('Text search relevance');
    }

    return { product, rawScore: score, matchReasons };
  });

  // Step 2: Normalize to 0-100
  const maxScore = Math.max(...scored.map((s) => s.rawScore));
  if (maxScore === 0) {
    // All scores are 0 -- set everything to 0 to avoid division by zero
    return scored
      .slice(0, config.maxResults)
      .map(({ product, matchReasons }) => ({
        product,
        score: 0,
        matchReasons,
      }));
  }

  // Step 3: Sort by raw score descending, normalize, take top N, and apply threshold
  return scored
    .sort((a, b) => b.rawScore - a.rawScore)
    .slice(0, config.maxResults)
    .map(({ product, rawScore, matchReasons }) => ({
      product,
      score: Math.round((rawScore / maxScore) * 100),
      matchReasons,
    }))
    .filter((result) => result.score >= config.minScoreThreshold);
}
