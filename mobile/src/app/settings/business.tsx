import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Chip, ErrorBanner, Header, Input, Screen, T } from '@/components/ui';
import { BUSINESS_TYPES, CURRENCIES } from '@/constants/business';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { api, errMsg } from '@/services/api';
import type { Business, User } from '@/services/types';

export default function BusinessSettings() {
  const router = useRouter();
  const { c } = useTheme();
  const { business, user, setSession } = useAuth();
  const [f, setF] = useState({
    name: business?.name ?? '',
    owner_name: user?.owner_name ?? '',
    type: business?.type ?? 'retail',
    currency: business?.currency ?? 'INR',
    city: business?.city ?? '',
    phone: business?.phone ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ user: User; business: Business }>('/api/auth/business', {
        method: 'PUT',
        body: { ...f, city: f.city || null, phone: f.phone || null },
      });
      setSession(r.user, r.business);
      router.back();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Business profile" onBack={() => router.back()} />
      <Input label="Business name" value={f.name} onChangeText={set('name')} />
      <Input label="Owner name" value={f.owner_name} onChangeText={set('owner_name')} />
      <T v="small" color={c.muted} style={{ marginBottom: 8 }}>
        Business type
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {BUSINESS_TYPES.map(([k, label]) => (
          <Chip key={k} label={label} active={f.type === k} onPress={() => set('type')(k)} />
        ))}
      </View>
      <T v="small" color={c.muted} style={{ marginBottom: 8 }}>
        Currency
      </T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
        {CURRENCIES.map((cur) => (
          <Chip key={cur} label={cur} active={f.currency === cur} onPress={() => set('currency')(cur)} />
        ))}
      </ScrollView>
      <Input label="City" value={f.city} onChangeText={set('city')} />
      <Input label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      {error ? <ErrorBanner message={error} /> : null}
      <Button title="Save" icon="checkmark" onPress={save} loading={busy} />
    </Screen>
  );
}
