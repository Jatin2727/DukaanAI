/**
 * API client. The Gemini key never lives here: the app only talks to the DukaanAI backend,
 * authenticated with a short-lived JWT stored in the device's secure storage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'dukaanai.token';
const SERVER_KEY = 'dukaanai.server';

export const DEFAULT_API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000').replace(/\/+$/, '');

// Tokens live in the OS keystore on Android/iOS. The web preview (dev only) falls back to localStorage.
const secure = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

let token: string | null = null;
let baseUrl: string = DEFAULT_API_URL;
let onUnauthorized: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function initApi() {
  token = await secure.get(TOKEN_KEY);
  // A saved server override only applies to the build it was made in: when a new build ships with a
  // different built-in server (e.g. local Wi-Fi testing -> the cloud backend), the old override is dropped.
  const saved = await AsyncStorage.getItem(SERVER_KEY);
  if (saved) {
    let entry: { url?: string; base?: string } | null = null;
    try {
      entry = JSON.parse(saved);
    } catch {
      entry = null; // legacy plain-string value from an older build
    }
    if (entry?.url && entry.base === DEFAULT_API_URL) baseUrl = entry.url;
    else await AsyncStorage.removeItem(SERVER_KEY);
  }
  return token;
}

export async function setToken(t: string | null) {
  token = t;
  if (t) await secure.set(TOKEN_KEY, t);
  else await secure.del(TOKEN_KEY);
}

export function getBaseUrl() {
  return baseUrl;
}

export async function setBaseUrl(url: string | null) {
  baseUrl = (url || DEFAULT_API_URL).trim().replace(/\/+$/, '');
  if (url) await AsyncStorage.setItem(SERVER_KEY, JSON.stringify({ url: baseUrl, base: DEFAULT_API_URL }));
  else await AsyncStorage.removeItem(SERVER_KEY);
}

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

type Opts = { method?: string; body?: unknown; form?: FormData; timeoutMs?: number; auth?: boolean };

export async function api<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 75000);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(baseUrl + path, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: controller.signal,
    });
  } catch (e: any) {
    throw new ApiError(
      e?.name === 'AbortError'
        ? 'The server took too long to respond.'
        : `Can't reach the DukaanAI server at ${baseUrl}. Check your connection or the server address in Settings.`,
      0,
    );
  } finally {
    clearTimeout(timer);
  }
  let data: any = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError(data?.detail || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong';
}

/** Fire-and-forget health request so a sleeping cloud server starts waking up early. */
export function wakeServer() {
  fetch(`${getBaseUrl()}/api/health`).catch(() => undefined);
}
