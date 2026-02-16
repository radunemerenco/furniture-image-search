interface SearchButtonProps {
  onClick: () => void;
  disabled: boolean;
  isSearching: boolean;
}

export function SearchButton({ onClick, disabled, isSearching }: SearchButtonProps) {
  return (
    <div className="search-button-wrapper">
      <button
        type="button"
        className="btn btn-primary btn-full-width"
        onClick={onClick}
        disabled={disabled || isSearching}
      >
        {isSearching ? (
          <>
            <span className="spinner" />
            Searching...
          </>
        ) : (
          'Search'
        )}
      </button>
    </div>
  );
}
