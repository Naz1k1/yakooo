import type { MutationRequest, MutationResult, SnapshotResponse } from '../types/planner';

const STORAGE_KEY_BASE_URL = 'yakooo.web.backendUrl';

/** 后端请求异常，保留 HTTP 状态码与服务端返回的友好提示。 */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** 读取自定义后端地址；为空时走同源 `/api`（开发模式由 Vite 代理至 localhost:8080）。 */
export function getSavedBackendUrl(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_BASE_URL)?.trim() ?? '';
  } catch {
    return '';
  }
}

/** 保存或清空自定义后端地址。 */
export function saveBackendUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '');
  try {
    if (normalized) {
      localStorage.setItem(STORAGE_KEY_BASE_URL, normalized);
    } else {
      localStorage.removeItem(STORAGE_KEY_BASE_URL);
    }
  } catch {
    // 忽略隐私模式等存储受限情况
  }
  return normalized;
}

/** 生成用于同步幂等的 UUID v4。 */
export function createOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function resolveUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  return cleanBase ? `${cleanBase}${path}` : path;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (!text) {
      return `请求失败（HTTP ${response.status}）`;
    }
    const json = JSON.parse(text) as { message?: string; error?: string; detail?: string };
    return json.message || json.detail || json.error || `请求失败（HTTP ${response.status}）`;
  } catch {
    return `请求失败（HTTP ${response.status}）`;
  }
}

export async function checkHealth(baseUrl = ''): Promise<boolean> {
  const response = await fetch(resolveUrl(baseUrl, '/api/health'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    return false;
  }
  const data = (await response.json()) as { status?: string };
  return data.status === 'UP';
}

export async function fetchSnapshot(baseUrl = ''): Promise<SnapshotResponse> {
  const response = await fetch(resolveUrl(baseUrl, '/api/v1/sync/snapshot'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorMessage(response));
  }
  return (await response.json()) as SnapshotResponse;
}

export async function sendMutation(request: MutationRequest, baseUrl = ''): Promise<MutationResult> {
  const response = await fetch(resolveUrl(baseUrl, '/api/v1/sync/mutations'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorMessage(response));
  }
  return (await response.json()) as MutationResult;
}
