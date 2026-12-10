import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { AreaChart, BarChart, Donut } from '@/components/charts';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  GradientCard,
  IconBubble,
  IconName,
  Row,
  SampleDataBanner,
  SectionTitle,
  Skeleton,
  T,
  Screen,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { api, errMsg } from '@/services/api';
import type { Analytics, DashboardSummary } from '@/services/types';
import { greeting, money, shortDate, timeAgo } from '@/utils/format';

type Insights = { headline: string; insights: { title: string; detail: string; type: 'positive' | 'warning' | 'opportunity' }[]; recommendations: string[] };

export default function Home() {
  const { c } = useTheme();
  const router = useRouter();
  const { business, user } = useAuth();
  const summary = useApi<DashboardSummary>('/api/dashboard/summary');
  const analytics = useApi<Analytics>('/api/dashboard/analytics?days=30');
  const [insights, setInsights] = useState<Insights | null>(null);
  const [insightErr, setInsightErr] = useState<string | null>(null);
  const [insightBusy, setInsightBusy] = useState(false);
  const s = summary.data;
  const a = analytics.data;
  const cur = s?.currency ?? business?.currency ?? 'INR';
  const m = (v: number, compact = false) => money(v, cur, compact);

  const genInsights = async () => {
    setInsightBusy(true);
    setInsightErr(null);
    try {
      const r = await api<{ structured: Insights }>('/api/ai/generate', { body: { kind: 'sales_insights' }, timeoutMs: 60000 });
      setInsights(r.structured);
    } catch (e) {
      setInsightErr(errMsg(e));
    } finally {
      setInsightBusy(false);
    }
  };

  const refresh = () => {
    summary.refresh();
    analytics.refresh();
  };

  const quick: { icon: IconName; label: string; onPress: () => void; color: string }[] = [
    { icon: 'add-circle', label: 'New sale', onPress: () => router.push('/sales/new'), color: c.success },
    { icon: 'flash', label: 'Run agent', onPress: () => router.push('/agent'), color: c.accent },
    { icon: 'document-attach', label: 'Documents', onPress: () => router.push('/documents'), color: c.blue },
    { icon: 'receipt', label: 'Expenses', onPress: () => router.push('/sales/expenses'), color: c.warning },
  ];

  return (
    <Screen refreshControl={<RefreshControl refreshing={summary.refreshing} onRefresh={refresh} tintColor={c.primary} />}>
      <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="small" color={c.muted}>
            {greeting()}, {user?.owner_name?.split(' ')[0] || 'there'} 👋
          </T>
          <T v="h2" numberOfLines={1}>
            {business?.name ?? 'Your business'}
          </T>
        </View>
        <Pressable
          onPress={() => router.push('/agent')}
          style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="notifications-outline" size={22} color={c.text} />
          {s && s.low_stock_count + s.out_of_stock_count > 0 ? (
            <View style={{ position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: c.danger }} />
          ) : null}
        </Pressable>
      </Row>

      {s?.is_sample_data ? <SampleDataBanner /> : null}
      {summary.error ? <ErrorBanner message={summary.error} onRetry={summary.reload} /> : null}

      <GradientCard style={{ marginTop: 16 }}>
        <T v="tiny" color="#C7D2FE">
          REVENUE THIS MONTH
        </T>
        {s ? (
          <T v="h1" color="#fff" style={{ fontSize: 34, marginTop: 4 }}>
            {m(s.monthly_revenue)}
          </T>
        ) : (
          <Skeleton h={38} w="60%" style={{ marginTop: 6, backgroundColor: 'rgba(255,255,255,0.15)' }} />
        )}
        <Row style={{ marginTop: 16, gap: 10 }}>
          {[
            ['Today', s ? m(s.today_revenue, true) : '—', `${s?.today_orders ?? 0} orders`],
            ['Net profit', s ? m(s.net_profit, true) : '—', 'this month'],
            ['Orders', s ? String(s.monthly_orders) : '—', 'this month'],
          ].map(([k, v, sub]) => (
            <View key={k} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 14, padding: 10 }}>
              <T v="tiny" color="#C7D2FE">
                {k.toUpperCase()}
              </T>
              <T v="h3" color="#fff" style={{ marginTop: 2 }} numberOfLines={1}>
                {v}
              </T>
              <T v="tiny" color="#A5B4FC">
                {sub}
              </T>
            </View>
          ))}
        </Row>
      </GradientCard>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>
        {quick.map((q) => (
          <Pressable key={q.label} onPress={q.onPress} style={{ alignItems: 'center', width: '23%', gap: 6 }}>
            <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={q.icon} size={24} color={q.color} />
            </View>
            <T v="small" style={{ fontSize: 12 }}>
              {q.label}
            </T>
          </Pressable>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
        <Stat icon="wallet" tone={c.success} label="Total sales" value={s ? m(s.total_sales, true) : null} sub="all time" />
        <Stat icon="trending-down" tone={c.danger} label="Expenses" value={s ? m(s.monthly_expenses, true) : null} sub="this month" />
        <Stat icon="cube" tone={c.blue} label="Products" value={s ? String(s.total_products) : null} sub={s ? `${m(s.stock_value, true)} stock` : ''} />
        <Stat
          icon="warning"
          tone={c.warning}
          label="Low stock"
          value={s ? String(s.low_stock_count + s.out_of_stock_count) : null}
          sub={s ? `${s.out_of_stock_count} out of stock` : ''}
          onPress={() => router.push({ pathname: '/(tabs)/inventory', params: { status: 'low_stock' } })}
        />
      </View>

      <SectionTitle title="AI insights" action={insights ? 'Refresh' : undefined} onAction={genInsights} />
      <Card>
        {insights ? (
          <View style={{ gap: 12 }}>
            <Row style={{ gap: 8 }}>
              <Ionicons name="sparkles" size={18} color={c.accent} />
              <T v="h3" style={{ flex: 1 }}>
                {insights.headline}
              </T>
            </Row>
            {insights.insights.map((i, idx) => (
              <Row key={idx} style={{ alignItems: 'flex-start', gap: 10 }}>
                <IconBubble
                  size={30}
                  name={i.type === 'positive' ? 'trending-up' : i.type === 'warning' ? 'alert' : 'bulb'}
                  color={i.type === 'positive' ? c.success : i.type === 'warning' ? c.warning : c.accent}
                  bg={i.type === 'positive' ? c.successBg : i.type === 'warning' ? c.warningBg : c.primaryBg}
                />
                <View style={{ flex: 1 }}>
                  <T v="small" style={{ fontWeight: '700' }}>
                    {i.title}
                  </T>
                  <T v="small" color={c.muted}>
                    {i.detail}
                  </T>
                </View>
              </Row>
            ))}
            {insights.recommendations.length ? (
              <View style={{ backgroundColor: c.primaryBg, borderRadius: 12, padding: 12, gap: 4 }}>
                <T v="tiny" color={c.primary}>
                  RECOMMENDED ACTIONS
                </T>
                {insights.recommendations.map((r, i) => (
                  <T key={i} v="small">
                    {i + 1}. {r}
                  </T>
                ))}
              </View>
            ) : null}
            <T v="tiny" color={c.faint}>
              Generated by Gemini from your last 30 days of data.
            </T>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Row style={{ gap: 12 }}>
              <IconBubble name="sparkles" />
              <T v="small" color={c.muted} style={{ flex: 1 }}>
                Let Gemini analyse your sales, expenses and stock to find what's working and what needs attention.
              </T>
            </Row>
            {insightErr ? <ErrorBanner message={insightErr} /> : null}
            <Button title="Generate insights" icon="sparkles" onPress={genInsights} loading={insightBusy} small />
          </View>
        )}
      </Card>

      <SectionTitle title="Sales trend" />
      <Card>
        <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <T v="small" color={c.muted}>
            Daily revenue · last 30 days
          </T>
          <Badge label="Tap chart" tone="muted" />
        </Row>
        {a ? (
          <AreaChart data={a.daily_revenue.map((d) => ({ label: shortDate(d.date), value: d.revenue }))} format={(v) => m(v, true)} />
        ) : (
          <Skeleton h={170} />
        )}
      </Card>

      <SectionTitle title="Revenue vs expenses" />
      <Card>
        <Row style={{ gap: 14, marginBottom: 8 }}>
          <Legend color={c.accent} label="Revenue" />
          <Legend color={c.chart[4]} label="Expenses" />
        </Row>
        {a ? (
          <BarChart
            data={a.monthly.map((x) => ({ label: new Date(x.month + '-01').toLocaleDateString('en-IN', { month: 'short' }), a: x.revenue, b: x.expenses }))}
            format={(v) => m(v, true)}
          />
        ) : (
          <Skeleton h={170} />
        )}
      </Card>

      {a && a.category_sales.length ? (
        <>
          <SectionTitle title="Sales by category" />
          <Card>
            <Donut data={a.category_sales.map((x) => ({ label: x.category, value: x.revenue }))} format={(v) => m(v, true)} />
          </Card>
        </>
      ) : null}

      {s && s.top_products.length ? (
        <>
          <SectionTitle title="Top products this month" />
          <Card style={{ gap: 12 }}>
            {s.top_products.map((p, i) => (
              <Row key={p.name} style={{ gap: 12 }}>
                <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: c.primaryBg, alignItems: 'center', justifyContent: 'center' }}>
                  <T v="small" color={c.primary} style={{ fontWeight: '800' }}>
                    {i + 1}
                  </T>
                </View>
                <View style={{ flex: 1 }}>
                  <T v="small" style={{ fontWeight: '600' }} numberOfLines={1}>
                    {p.name}
                  </T>
                  <T v="tiny" color={c.muted}>
                    {p.quantity} sold
                  </T>
                </View>
                <T v="small" style={{ fontWeight: '700' }}>
                  {m(p.revenue)}
                </T>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle title="Recent transactions" action="New sale" onAction={() => router.push('/sales/new')} />
      <Card style={{ paddingVertical: 6 }}>
        {s ? (
          s.recent_transactions.map((t, i) => (
            <Row key={t.id} style={{ gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <IconBubble
                size={36}
                name={t.type === 'sale' ? 'arrow-down' : 'arrow-up'}
                color={t.type === 'sale' ? c.success : c.warning}
                bg={t.type === 'sale' ? c.successBg : c.warningBg}
              />
              <View style={{ flex: 1 }}>
                <T v="small" style={{ fontWeight: '600' }} numberOfLines={1}>
                  {t.items.map((x) => x.name).join(', ')}
                </T>
                <T v="tiny" color={c.muted}>
                  {timeAgo(t.created_at)} · {t.payment_method.toUpperCase()}
                </T>
              </View>
              <T v="small" color={t.type === 'sale' ? c.success : c.text} style={{ fontWeight: '700' }}>
                {t.type === 'sale' ? '+' : '−'}
                {m(t.total)}
              </T>
            </Row>
          ))
        ) : (
          <View style={{ gap: 10, paddingVertical: 8 }}>
            <Skeleton h={36} />
            <Skeleton h={36} />
          </View>
        )}
        {s && !s.recent_transactions.length ? (
          <T v="small" color={c.muted} style={{ paddingVertical: 14, textAlign: 'center' }}>
            No transactions yet. Record your first sale!
          </T>
        ) : null}
      </Card>
    </Screen>
  );
}

function Stat({ icon, tone, label, value, sub, onPress }: { icon: IconName; tone: string; label: string; value: string | null; sub?: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Card style={{ width: '47.8%', padding: 14 }} onPress={onPress}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: tone + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={18} color={tone} />
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={16} color={c.faint} /> : null}
      </Row>
      <T v="small" color={c.muted} style={{ marginTop: 10 }}>
        {label}
      </T>
      {value === null ? <Skeleton h={24} w="70%" style={{ marginTop: 4 }} /> : <T v="h2" style={{ fontSize: 21 }}>{value}</T>}
      {sub ? (
        <T v="tiny" color={c.faint}>
          {sub}
        </T>
      ) : null}
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const { c } = useTheme();
  return (
    <Row style={{ gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <T v="small" color={c.muted}>
        {label}
      </T>
    </Row>
  );
}
