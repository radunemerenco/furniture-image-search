export function LoadingState() {
  return (
    <div className="loading-state" role="status" aria-label="Searching">
      <div className="loading-spinner" />
      <p>Analyzing your image and searching for matches...</p>
    </div>
  );
}
