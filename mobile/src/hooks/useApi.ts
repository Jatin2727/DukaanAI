import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { api, errMsg } from '@/services/api';

/** Fetches `path` whenever the screen gains focus; exposes loading / error / refresh. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const pathRef = useRef(path);
  pathRef.current = path;

  const load = useCallback(async (isRefresh = false) => {
    if (!pathRef.current) return;
    isRefresh ? setRefreshing(true) : setLoading((l) => l && true);
    try {
      const d = await api<T>(pathRef.current);
      setData(d);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, path]),
  );

  return { data, setData, error, loading, refreshing, refresh: () => load(true), reload: () => load() };
}
