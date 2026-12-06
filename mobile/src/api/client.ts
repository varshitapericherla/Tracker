// Base URL of the backend.
// - Browser / emulator on this PC: http://localhost:8080
// - Real phone with Expo Go: set EXPO_PUBLIC_API_URL in mobile/.env to your PC's
//   Wi-Fi IP, e.g. EXPO_PUBLIC_API_URL=http://192.168.1.20:8080
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Called by AuthProvider so every request carries the login token. */
export function setAuthToken(token: string | null) {
  authToken = token;
}

export const getAuthToken = () => authToken;

/** Called when the server says the token is no longer valid (e.g. expired). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const sentToken = authToken;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(sentToken ? { Authorization: `Bearer ${sentToken}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }

  // Only a rejected *current* login means "signed out" (not an old request racing a sign-in).
  if (res.status === 401 && sentToken && sentToken === authToken) onUnauthorized?.();
  if (!res.ok) {
    // Backend errors are problem+json: { title, detail, errors? }
    let message = `Something went wrong (${res.status})`;
    try {
      const body = await res.json();
      message = body.detail ?? body.title ?? message;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const get = <T>(path: string) => api<T>(path);

/** For non-JSON responses such as the CSV export. */
export async function getText(path: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }
  if (!res.ok) throw new ApiError(res.status, `Something went wrong (${res.status})`);
  return res.text();
}
export const send = <T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) =>
  api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface Pong {
  status: string;
  app: string;
  time: string;
}

export const ping = () => get<Pong>('/api/ping');
