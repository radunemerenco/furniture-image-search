import { useState, useRef, useCallback, useEffect } from 'react';
import type { DragEvent, ChangeEvent } from 'react';

interface ImageUploadProps {
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
  disabled: boolean;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return 'Unsupported file type. Please upload a JPEG, PNG, or WebP image.';
  }
  if (file.size > MAX_SIZE) {
    return `File is too large (${formatFileSize(file.size)}). Maximum size is 5 MB.`;
  }
  return null;
}

export function ImageUpload({ selectedFile, onFileSelect, disabled }: ImageUploadProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Create/revoke object URL for preview
  useEffect(() => {
    if (selectedFile) {
      const url = URL.createObjectURL(selectedFile);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [selectedFile]);

  const handleFile = useCallback(
    (file: File) => {
      setError(null);
      const validationError = validateFile(file);
      if (validationError) {
        setError(validationError);
        return;
      }
      onFileSelect(file);
    },
    [onFileSelect],
  );

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      if (disabled) return;

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleFile(files[0]);
      }
    },
    [disabled, handleFile],
  );

  const handleInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        handleFile(files[0]);
      }
      // Reset the input so re-selecting the same file triggers change
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [handleFile],
  );

  const handleClick = useCallback(() => {
    if (!disabled && !selectedFile) {
      fileInputRef.current?.click();
    }
  }, [disabled, selectedFile]);

  const handleRemove = useCallback(() => {
    onFileSelect(null);
    setError(null);
  }, [onFileSelect]);

  const dropzoneClasses = [
    'upload-dropzone',
    isDragOver ? 'drag-over' : '',
    selectedFile ? 'has-file' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="image-upload">
      <div
        className={dropzoneClasses}
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
        aria-label={selectedFile ? 'Image selected' : 'Upload a furniture image'}
      >
        {selectedFile && previewUrl ? (
          <div className="upload-preview">
            <img src={previewUrl} alt="Selected furniture" />
            <div className="upload-preview-info">
              <div className="upload-preview-name">{selectedFile.name}</div>
              <div className="upload-preview-size">{formatFileSize(selectedFile.size)}</div>
              <button
                type="button"
                className="btn btn-secondary upload-preview-remove"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemove();
                }}
                disabled={disabled}
              >
                Remove
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="upload-icon">&#128247;</div>
            <div className="upload-dropzone-text">
              <strong>Click to browse</strong> or drag and drop a furniture image
            </div>
            <div className="upload-dropzone-hint">JPEG, PNG, or WebP -- up to 5 MB</div>
          </>
        )}
      </div>

      {error && <div className="upload-error">{error}</div>}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
    </div>
  );
}
