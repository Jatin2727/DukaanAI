import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Alert } from '@/utils/alert';
import { Donut } from '@/components/charts';
import { Button, Card, Chip, ErrorBanner, Header, Input, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { api, errMsg } from '@/services/api';
import { money, shortDate } from '@/utils/format';

type Expense = { id: string; category: string; amount: number; note?: string; date: string };
type Resp = { items: Expense[]; summary: { total_expenses: number; by_category: Record<string, number> } };
const CATS = ['Rent', 'Salaries', 'Electricity', 'Transport', 'Packaging', 'Maintenance', 'Marketing', 'Other'];

export default function Expenses() {
  const router = useRouter();
  const { c } = useTheme();
  const { business } = useAuth();
  const { data, error, reload } = useApi<Resp>('/api/expenses?limit=100');
  const [cat, setCat] = useState('Other');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cur = business?.currency ?? 'INR';

  const add = async () => {
    const a = Number(amount);
    if (!a || a <= 0) return setErr('Enter a valid amount.');
    setBusy(true);
    setErr(null);
    try {
      await api('/api/expenses', { body: { category: cat, amount: a, note: note || null } });
      setAmount('');
      setNote('');
      reload();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const del = (e: Expense) =>
    Alert.alert('Delete expense?', `${e.category} · ${money(e.amount, cur)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => api(`/api/expenses/${e.id}`, { method: 'DELETE' }).then(reload).catch((x) => setErr(errMsg(x))) },
    ]);

  const cats = Object.entries(data?.summary.by_category ?? {});
  return (
    <Screen>
      <Header title="Expenses" subtitle={data ? `${money(data.summary.total_expenses, cur)} this month` : undefined} onBack={() => router.back()} />
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {cats.length ? (
        <Card style={{ marginTop: 6 }}>
          <Donut data={cats.map(([label, value]) => ({ label, value }))} format={(v) => money(v, cur, true)} />
        </Card>
      ) : null}
      <SectionTitle title="Add expense" />
      <Card>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {CATS.map((x) => (
            <Chip key={x} label={x} active={cat === x} onPress={() => setCat(x)} />
          ))}
        </ScrollView>
        <Input label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Input label="Note (optional)" value={note} onChangeText={setNote} />
        {err ? <ErrorBanner message={err} /> : null}
        <Button title="Add expense" icon="add" onPress={add} loading={busy} small />
      </Card>
      <SectionTitle title="Recent" />
      <Card style={{ paddingVertical: 4 }}>
        {data?.items.map((e, i) => (
          <Pressable key={e.id} onLongPress={() => del(e)}>
            <Row style={{ paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, gap: 10 }}>
              <View style={{ flex: 1 }}>
                <T v="small" style={{ fontWeight: '600' }}>
                  {e.category}
                </T>
                <T v="tiny" color={c.muted}>
                  {shortDate(e.date)}
                  {e.note ? ` · ${e.note}` : ''}
                </T>
              </View>
              <T v="small" color={c.danger} style={{ fontWeight: '700' }}>
                −{money(e.amount, cur)}
              </T>
            </Row>
          </Pressable>
        ))}
        {data && !data.items.length ? (
          <T v="small" color={c.muted} style={{ paddingVertical: 14, textAlign: 'center' }}>
            No expenses recorded.
          </T>
        ) : null}
      </Card>
      <T v="tiny" color={c.faint} style={{ textAlign: 'center', marginTop: 8 }}>
        Long-press an expense to delete it.
      </T>
    </Screen>
  );
}
