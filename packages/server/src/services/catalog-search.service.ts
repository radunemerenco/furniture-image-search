import config from '../config.js';
import { getProductsCollection } from '../db.js';
import { AppError } from '../errors.js';
import type { ImageAnalysis, CandidateProduct, Product } from '../types.js';

/**
 * Builds the $text search string from the image analysis.
 * Combines style, material, type, color, and keywords.
 */
function buildSearchText(analysis: ImageAnalysis): string {
  return [
    analysis.style,
    analysis.material,
    analysis.type,
    analysis.color,
    ...analysis.searchKeywords,
  ]
    .filter(Boolean)
    .join(' ');
}

interface LayerResult {
  candidates: CandidateProduct[];
}

/**
 * Executes a single search layer against MongoDB.
 * Returns products with their textScores.
 */
async function executeLayer(
  searchText: string,
  filter: Record<string, unknown>,
  layer: 'tight' | 'medium' | 'broad',
  limit: number,
): Promise<LayerResult> {
  const collection = getProductsCollection();

  const query: Record<string, unknown> = {
    $text: { $search: searchText },
    ...filter,
  };

  try {
    const docs = await collection
      .find(query, {
        projection: {
          score: { $meta: 'textScore' },
          _id: 1,
          title: 1,
          description: 1,
          category: 1,
          type: 1,
          price: 1,
          width: 1,
          height: 1,
          depth: 1,
        },
      })
      .sort({ score: { $meta: 'textScore' } })
      .limit(limit)
      .toArray();

    return {
      candidates: docs.map((doc) => {
        const { score, _id, title, description, category, type, price, width, height, depth } = doc as Product & { score: number };
        return {
          product: {
            _id: String(_id),
            title,
            description,
            category,
            type,
            price,
            width,
            height,
            depth,
          },
          textScore: score,
          layer,
        };
      }),
    };
  } catch (err) {
    // If MongoDB throws, wrap it
    const message = err instanceof Error ? err.message : 'Unknown database error';
    throw new AppError('CATALOG_UNAVAILABLE', `Catalog query failed: ${message}`);
  }
}

/**
 * Executes the layered search strategy.
 *
 * Layer 1 (Tight): $text + category + type filter
 * Layer 2 (Medium): $text + category filter only
 * Layer 3 (Broad): $text only
 *
 * Falls back to broader layers when results are insufficient.
 * Merges results from all executed layers, deduplicating by _id.
 */
export async function searchCatalog(
  analysis: ImageAnalysis,
): Promise<{ candidates: CandidateProduct[]; layersUsed: Array<'tight' | 'medium' | 'broad'> }> {
  const searchText = buildSearchText(analysis);

  if (!searchText.trim()) {
    // No search terms at all -- nothing to search for
    return { candidates: [], layersUsed: [] };
  }

  const seenIds = new Set<string>();
  const allCandidates: CandidateProduct[] = [];
  const layersUsed: Array<'tight' | 'medium' | 'broad'> = [];

  function addResults(results: CandidateProduct[]): void {
    for (const result of results) {
      const id = result.product._id.toString();
      if (!seenIds.has(id)) {
        seenIds.add(id);
        allCandidates.push(result);
      }
    }
  }

  const isKnownCategory = analysis.category && analysis.category !== 'unknown';
  const isKnownType = analysis.type && analysis.type !== 'unknown';

  // Layer 1: Tight (text + category + type)
  if (isKnownCategory && isKnownType) {
    const layer1 = await executeLayer(
      searchText,
      { category: analysis.category, type: analysis.type },
      'tight',
      config.maxCandidates,
    );
    addResults(layer1.candidates);
    layersUsed.push('tight');
  }

  // Layer 2: Medium (text + category)
  // Only fall back if Layer 1 returned fewer than minLayerResults
  if (isKnownCategory && allCandidates.length < config.minLayerResults && allCandidates.length < config.maxCandidates) {
    const remaining = config.maxCandidates - allCandidates.length;
    const layer2 = await executeLayer(
      searchText,
      { category: analysis.category },
      'medium',
      remaining + 5, // Fetch a few extra to account for dedup
    );
    addResults(layer2.candidates);
    layersUsed.push('medium');
  }

  // Layer 3: Broad (text only)
  // Only fall back if we still have fewer than minLayerResults
  if (allCandidates.length < config.minLayerResults && allCandidates.length < config.maxCandidates) {
    const remaining = config.maxCandidates - allCandidates.length;
    const layer3 = await executeLayer(
      searchText,
      {},
      'broad',
      remaining + 5,
    );
    addResults(layer3.candidates);
    layersUsed.push('broad');
  }

  // Cap at maxCandidates
  return {
    candidates: allCandidates.slice(0, config.maxCandidates),
    layersUsed,
  };
}
