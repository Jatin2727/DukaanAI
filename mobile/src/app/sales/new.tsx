import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Button, Card, Chip, ErrorBanner, Header, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { api, errMsg } from '@/services/api';
import type { Product } from '@/services/types';
import { money } from '@/utils/format';

const METHODS = ['upi', 'cash', 'card', 'credit'] as const;

export default function NewSale() {
  const router = useRouter();
  const { c } = useTheme();
  const { business } = useAuth();
  const products = useApi<{ items: Product[] }>('/api/products');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<(typeof METHODS)[number]>('upi');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cur = business?.currency ?? 'INR';

  const list = useMemo(
    () => (products.data?.items ?? []).filter((p) => p.quantity > 0 && (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 30),
    [products.data, q],
  );
  const byId = useMemo(() => Object.fromEntries((products.data?.items ?? []).map((p) => [p.id, p])), [products.data]);
  const total = Object.entries(cart).reduce((s, [id, n]) => s + (byId[id]?.selling_price ?? 0) * n, 0);
  const add = (p: Product, d: number) =>
    setCart((cart) => {
      const n = Math.max(0, Math.min((cart[p.id] ?? 0) + d, p.quantity));
      const next = { ...cart, [p.id]: n };
      if (!n) delete next[p.id];
      return next;
    });

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/api/transactions', {
        body: { type: 'sale', payment_method: method, items: Object.entries(cart).map(([product_id, quantity]) => ({ product_id, quantity })) },
      });
      router.back();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="New sale" subtitle="Stock updates automatically" onBack={() => router.back()} />
      <Row style={{ backgroundColor: c.surface2, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: c.border, marginTop: 6 }}>
        <Ionicons name="search" size={18} color={c.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search products" placeholderTextColor={c.faint} style={{ flex: 1, color: c.text, height: 46, marginLeft: 8 }} />
      </Row>
      <View style={{ gap: 8, marginTop: 12 }}>
        {list.map((p) => (
          <Card key={p.id} style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T v="small" style={{ fontWeight: '600' }} numberOfLines={1}>
                {p.name}
              </T>
              <T v="tiny" color={c.muted}>
                {money(p.selling_price, cur)} · {p.quantity} in stock
              </T>
            </View>
            {cart[p.id] ? (
              <Row style={{ gap: 10 }}>
                <Qty icon="remove" onPress={() => add(p, -1)} />
                <T v="h3">{cart[p.id]}</T>
                <Qty icon="add" onPress={() => add(p, 1)} />
              </Row>
            ) : (
              <Qty icon="add" onPress={() => add(p, 1)} />
            )}
          </Card>
        ))}
      </View>
      <SectionTitle title="Payment" />
      <Row>
        {METHODS.map((m) => (
          <Chip key={m} label={m.toUpperCase()} active={method === m} onPress={() => setMethod(m)} />
        ))}
      </Row>
      <Card style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>
          <T v="tiny" color={c.muted}>
            TOTAL · {Object.values(cart).reduce((a, b) => a + b, 0)} items
          </T>
          <T v="h2">{money(total, cur)}</T>
        </View>
        <Button title="Record sale" icon="checkmark" onPress={submit} loading={busy} disabled={!total} />
      </Card>
      {error ? <ErrorBanner message={error} /> : null}
    </Screen>
  );
}

function Qty({ icon, onPress }: { icon: 'add' | 'remove'; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.primaryBg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={18} color={c.primary} />
    </Pressable>
  );
}
