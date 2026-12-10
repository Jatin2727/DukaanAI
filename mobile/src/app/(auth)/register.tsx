import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Button, Chip, ErrorBanner, Header, Input, Screen, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { BUSINESS_TYPES, CURRENCIES } from '@/constants/business';
import { errMsg } from '@/services/api';


export default function Register() {
  const router = useRouter();
  const { c } = useTheme();
  const { register } = useAuth();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ owner_name: '', email: '', password: '', business_name: '', business_type: 'grocery', currency: 'INR', city: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  const next = () => {
    if (!f.owner_name.trim() || !/^\S+@\S+\.\S+$/.test(f.email)) return setError('Enter your name and a valid email.');
    if (f.password.length < 8) return setError('Password must be at least 8 characters.');
    setError(null);
    setStep(1);
  };
  const submit = async () => {
    if (!f.business_name.trim()) return setError('Enter your business name.');
    setBusy(true);
    setError(null);
    try {
      await register({ ...f, email: f.email.trim(), city: f.city || undefined, phone: f.phone || undefined });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Header
          title={step === 0 ? 'Create account' : 'Your business'}
          subtitle={`Step ${step + 1} of 2`}
          onBack={() => (step === 0 ? router.back() : setStep(0))}
        />
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }}>
          {[0, 1].map((i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.primary : c.surface2 }} />
          ))}
        </View>
        {step === 0 ? (
          <>
            <Input label="Your name" icon="person-outline" value={f.owner_name} onChangeText={set('owner_name')} placeholder="e.g. Ramesh Sharma" />
            <Input label="Email" icon="mail-outline" value={f.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" placeholder="you@shop.com" />
            <Input label="Password" icon="lock-closed-outline" value={f.password} onChangeText={set('password')} secureTextEntry placeholder="At least 8 characters" />
            {error ? <ErrorBanner message={error} /> : null}
            <Button title="Continue" icon="arrow-forward" onPress={next} />
          </>
        ) : (
          <>
            <Input label="Business name" icon="storefront-outline" value={f.business_name} onChangeText={set('business_name')} placeholder="e.g. Sharma General Store" />
            <T v="small" color={c.muted} style={{ marginBottom: 8 }}>
              Business type
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {BUSINESS_TYPES.map(([k, label]) => (
                <Chip key={k} label={label} active={f.business_type === k} onPress={() => set('business_type')(k)} />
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
            <Input label="City (optional)" icon="location-outline" value={f.city} onChangeText={set('city')} placeholder="e.g. Pune" />
            <Input label="Phone (optional)" icon="call-outline" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
            {error ? <ErrorBanner message={error} /> : null}
            <Button title="Create my business" icon="checkmark-circle" onPress={submit} loading={busy} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
