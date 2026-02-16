import type { ApiKeyStatus, SearchResponse, ErrorResponse, SupportedProvider, AdminConfig, AdminConfigEditable, FeedbackEntry } from './types';

const API_BASE = '/api';

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorBody: ErrorResponse;
    try {
      errorBody = await response.json() as ErrorResponse;
    } catch {
      throw new ApiError('NETWORK_ERROR', `Server returned ${response.status}`, response.status);
    }
    throw new ApiError(
      errorBody.error.code,
      errorBody.error.message,
      response.status,
    );
  }
  return response.json() as Promise<T>;
}

// --- API Key endpoints ---

export async function checkApiKey(): Promise<ApiKeyStatus> {
  const res = await fetch(`${API_BASE}/config/api-key`);
  return handleResponse<ApiKeyStatus>(res);
}

export async function setApiKey(provider: SupportedProvider, apiKey: string): Promise<ApiKeyStatus> {
  const res = await fetch(`${API_BASE}/config/api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, apiKey }),
  });
  return handleResponse<ApiKeyStatus>(res);
}

export async function clearApiKey(): Promise<ApiKeyStatus> {
  const res = await fetch(`${API_BASE}/config/api-key`, {
    method: 'DELETE',
  });
  return handleResponse<ApiKeyStatus>(res);
}

// --- Admin config endpoints ---

export async function getConfig(): Promise<AdminConfig> {
  const res = await fetch(`${API_BASE}/config`);
  return handleResponse<AdminConfig>(res);
}

export async function updateConfig(
  updates: Partial<AdminConfigEditable>,
): Promise<AdminConfig> {
  const res = await fetch(`${API_BASE}/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  return handleResponse<AdminConfig>(res);
}

// --- Feedback endpoint ---

export async function submitFeedback(feedback: {
  productId: string;
  searchSessionId: string;
  relevance: 'positive' | 'negative';
  resultRank: number;
  resultScore: number;
}): Promise<FeedbackEntry> {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feedback),
  });
  return handleResponse<FeedbackEntry>(res);
}

// --- Search endpoint ---

export async function searchByImage(
  image: File,
  prompt?: string,
  configOverrides?: Partial<AdminConfigEditable>,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const formData = new FormData();
  formData.append('image', image);
  if (prompt && prompt.trim()) {
    formData.append('prompt', prompt.trim());
  }
  if (configOverrides) {
    formData.append('config', JSON.stringify(configOverrides));
  }

  const res = await fetch(`${API_BASE}/search`, {
    method: 'POST',
    body: formData,
    signal,
  });
  return handleResponse<SearchResponse>(res);
}
