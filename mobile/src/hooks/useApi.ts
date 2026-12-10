import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api, errMsg } from '@/services/api';

/** Fetches `path` whenever the screen gains focus; exposes loading / error / refresh. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!path) return;
      if (isRefresh) setRefreshing(true);
      try {
        setData(await api<T>(path));
        setError(null);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [path],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return { data, setData, error, loading, refreshing, refresh: () => load(true), reload: () => load() };
}
