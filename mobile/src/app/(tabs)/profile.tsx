import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { Alert } from '@/utils/alert';
import { ProgressBar } from '@/components/charts';
import { Badge, Card, GradientCard, IconBubble, IconName, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ThemePref, useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { getBaseUrl } from '@/services/api';

type Usage = { ai_enabled: boolean; model: string; total_requests: number; total_tokens: number; today_requests: number; daily_quota: number; by_feature: Record<string, { requests: number; tokens: number }> };

export default function Profile() {
  const { c, pref, setPref } = useTheme();
  const router = useRouter();
  const { user, business, logout } = useAuth();
  const usage = useApi<Usage>('/api/ai/usage');
  const u = usage.data;

  const confirmLogout = () =>
    Alert.alert(business?.is_demo ? 'Leave demo?' : 'Log out?', business?.is_demo ? 'Demo data is discarded when you leave.' : undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: logout },
    ]);

  return (
    <Screen>
      <T v="h2" style={{ marginTop: 12 }}>
        Profile
      </T>
      <GradientCard style={{ marginTop: 14 }}>
        <Row style={{ gap: 14 }}>
          <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}>
            <T v="h2" color="#fff">
              {(business?.name ?? 'D').slice(0, 1)}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="h3" color="#fff" numberOfLines={1}>
              {business?.name}
            </T>
            <T v="small" color="#C7D2FE" numberOfLines={1}>
              {user?.owner_name} · {business?.type} · {business?.currency}
            </T>
            {business?.is_demo ? (
              <View style={{ marginTop: 6 }}>
                <Badge label="DEMO · SAMPLE DATA" tone="warning" />
              </View>
            ) : null}
          </View>
        </Row>
      </GradientCard>

      <SectionTitle title="AI usage" />
      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: 8 }}>
            <Ionicons name="hardware-chip" size={18} color={c.primary} />
            <T v="small" style={{ fontWeight: '700' }}>
              {u?.ai_enabled ? u.model : 'AI not configured on server'}
            </T>
          </Row>
          <Badge label={u?.ai_enabled ? 'Online' : 'Offline'} tone={u?.ai_enabled ? 'success' : 'danger'} />
        </Row>
        <ProgressBar value={u ? u.today_requests / u.daily_quota : 0} />
        <T v="tiny" color={c.muted}>
          {u ? `${u.today_requests} / ${u.daily_quota} AI requests today · ${u.total_requests} total · ${u.total_tokens.toLocaleString()} tokens` : 'Loading…'}
        </T>
        {u && Object.keys(u.by_feature).length ? (
          <Row style={{ flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(u.by_feature).map(([k, v]) => (
              <Badge key={k} label={`${k}: ${v.requests}`} tone="muted" />
            ))}
          </Row>
        ) : null}
      </Card>

      <SectionTitle title="Appearance" />
      <Card style={{ flexDirection: 'row', padding: 6, gap: 6 }}>
        {(['light', 'dark', 'system'] as ThemePref[]).map((p) => (
          <Pressable
            key={p}
            onPress={() => setPref(p)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: pref === p ? c.primary : 'transparent', gap: 4 }}
          >
            <Ionicons name={p === 'light' ? 'sunny' : p === 'dark' ? 'moon' : 'phone-portrait'} size={18} color={pref === p ? '#fff' : c.muted} />
            <T v="tiny" color={pref === p ? '#fff' : c.muted}>
              {p.toUpperCase()}
            </T>
          </Pressable>
        ))}
      </Card>

      <SectionTitle title="Business" />
      <Card style={{ paddingVertical: 4 }}>
        <Item icon="storefront-outline" label="Business profile" onPress={() => router.push('/settings/business')} />
        <Item icon="flash-outline" label="AI agent & purchase orders" onPress={() => router.push('/agent')} />
        <Item icon="document-text-outline" label="Documents & knowledge base" onPress={() => router.push('/documents')} />
        <Item icon="receipt-outline" label="Expenses" onPress={() => router.push('/sales/expenses')} last />
      </Card>

      <SectionTitle title="App" />
      <Card style={{ paddingVertical: 4 }}>
        <Item icon="server-outline" label="Server connection" value={getBaseUrl().replace(/^https?:\/\//, '')} onPress={() => router.push('/settings/server')} />
        <Item icon="help-buoy-outline" label="Help & support" onPress={() => router.push('/settings/help')} />
        <Item icon="shield-checkmark-outline" label="Privacy policy" onPress={() => router.push('/settings/privacy')} last />
      </Card>

      <Card onPress={confirmLogout} style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBubble name="log-out-outline" color={c.danger} bg={c.dangerBg} size={36} />
        <T style={{ fontWeight: '700' }} color={c.danger}>
          {business?.is_demo ? 'Exit demo' : 'Log out'}
        </T>
      </Card>
      <T v="tiny" color={c.faint} style={{ textAlign: 'center', marginTop: 20 }}>
        DukaanAI v{Constants.expoConfig?.version ?? '1.0.0'} · {user?.email}
      </T>
    </Screen>
  );
}

function Item({ icon, label, value, onPress, last }: { icon: IconName; label: string; value?: string; onPress: () => void; last?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      <Ionicons name={icon} size={20} color={c.muted} />
      <T v="small" style={{ flex: 1, fontSize: 14 }}>
        {label}
      </T>
      {value ? (
        <T v="tiny" color={c.faint} numberOfLines={1} style={{ maxWidth: 140 }}>
          {value}
        </T>
      ) : null}
      <Ionicons name="chevron-forward" size={16} color={c.faint} />
    </Pressable>
  );
}
