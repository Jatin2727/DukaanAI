import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProgressBar } from '@/components/charts';
import { Badge, Chip, EmptyState, ErrorBanner, Row, Skeleton, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import type { Product } from '@/services/types';
import { money } from '@/utils/format';

type Resp = { items: Product[]; count: number; categories: string[] };
const STATUS = [
  ['all', 'All'],
  ['low_stock', 'Low stock'],
  ['out_of_stock', 'Out of stock'],
  ['in_stock', 'In stock'],
] as const;

export default function Inventory() {
  const { c } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ status?: string }>();
  const { business } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string>(params.status ?? 'all');
  const [seenParam, setSeenParam] = useState(params.status);
  if (params.status !== seenParam) {
    setSeenParam(params.status);
    if (params.status) setStatus(params.status);
  }
  const [cat, setCat] = useState<string | null>(null);
  const { data, error, loading, refreshing, refresh, reload } = useApi<Resp>('/api/products');

  const items = useMemo(() => {
    const ql = q.toLowerCase().trim();
    return (data?.items ?? []).filter(
      (p) =>
        (status === 'all' || (status === 'low_stock' ? p.stock_status !== 'in_stock' : p.stock_status === status)) &&
        (!cat || p.category === cat) &&
        (!ql || `${p.name} ${p.sku} ${p.category} ${p.supplier ?? ''}`.toLowerCase().includes(ql)),
    );
  }, [data, q, status, cat]);

  const lowCount = (data?.items ?? []).filter((p) => p.stock_status !== 'in_stock').length;
  const cur = business?.currency ?? 'INR';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <T v="h2">Inventory</T>
            <T v="small" color={c.muted}>
              {data ? `${data.count} products · ${lowCount} need attention` : 'Loading…'}
            </T>
          </View>
          <Pressable onPress={() => router.push('/inventory/edit')}>
            <LinearGradient colors={c.gradient} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 42, borderRadius: 14 }}>
              <Ionicons name="add" size={20} color="#fff" />
              <T v="small" color="#fff" style={{ fontWeight: '700' }}>
                Add
              </T>
            </LinearGradient>
          </Pressable>
        </Row>
        <Row style={{ marginTop: 14, backgroundColor: c.surface2, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: c.border }}>
          <Ionicons name="search" size={18} color={c.faint} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search name, SKU, supplier…"
            placeholderTextColor={c.faint}
            style={{ flex: 1, color: c.text, height: 46, marginLeft: 8, fontSize: 15 }}
          />
          {q ? (
            <Pressable onPress={() => setQ('')}>
              <Ionicons name="close-circle" size={18} color={c.faint} />
            </Pressable>
          ) : null}
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, flexGrow: 0 }}>
          {STATUS.map(([k, label]) => (
            <Chip key={k} label={label} active={status === k} onPress={() => setStatus(k)} />
          ))}
        </ScrollView>
        {data?.categories.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8, flexGrow: 0 }}>
            <Chip label="All categories" active={!cat} onPress={() => setCat(null)} icon="pricetags-outline" />
            {data.categories.map((x) => (
              <Chip key={x} label={x} active={cat === x} onPress={() => setCat(cat === x ? null : x)} />
            ))}
          </ScrollView>
        ) : null}
        {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      </View>

      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 10 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} />}
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: 10 }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} h={84} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon="cube-outline"
              title={data?.count ? 'No matching products' : 'No products yet'}
              body={data?.count ? 'Try another search or filter.' : 'Add your first product to start tracking stock.'}
            />
          )
        }
        renderItem={({ item: p }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/inventory/edit', params: { id: p.id } })}
            style={({ pressed }) => ({ backgroundColor: c.surface, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.85 : 1 })}
          >
            <Row style={{ gap: 12 }}>
              {p.image ? (
                <Image source={{ uri: p.image }} style={{ width: 52, height: 52, borderRadius: 14 }} />
              ) : (
                <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: c.primaryBg, alignItems: 'center', justifyContent: 'center' }}>
                  <T v="h3" color={c.primary}>
                    {p.name.slice(0, 1)}
                  </T>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <T v="small" style={{ fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
                  {p.name}
                </T>
                <T v="tiny" color={c.muted}>
                  {p.sku} · {p.category}
                </T>
                <Row style={{ gap: 8, marginTop: 2 }}>
                  <T v="small" style={{ fontWeight: '700' }}>
                    {money(p.selling_price, cur)}
                  </T>
                  <T v="tiny" color={c.success}>
                    {p.margin_pct}% margin
                  </T>
                </Row>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Badge
                  label={p.stock_status === 'in_stock' ? 'In stock' : p.stock_status === 'low_stock' ? 'Low' : 'Out'}
                  tone={p.stock_status === 'in_stock' ? 'success' : p.stock_status === 'low_stock' ? 'warning' : 'danger'}
                />
                <T v="small" style={{ fontWeight: '700' }}>
                  {p.quantity} <T v="tiny" color={c.muted}>{p.unit}</T>
                </T>
              </View>
            </Row>
            <View style={{ marginTop: 10 }}>
              <ProgressBar
                value={p.quantity / Math.max(p.min_stock * 3, 1)}
                color={p.stock_status === 'in_stock' ? c.success : p.stock_status === 'low_stock' ? c.warning : c.danger}
              />
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
