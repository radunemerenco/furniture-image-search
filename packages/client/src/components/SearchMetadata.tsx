import type { SearchResponse } from '../types';

interface SearchMetadataProps {
  meta: SearchResponse['meta'];
}

function formatTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function SearchMetadata({ meta }: SearchMetadataProps) {
  const layerCount = meta.queryLayers.length;
  const layerText = layerCount === 1 ? '1 search layer' : `${layerCount} search layers`;

  return (
    <div className="search-metadata">
      Found {meta.totalCandidates} candidates across {layerText} in {formatTime(meta.searchTime)}
    </div>
  );
}
