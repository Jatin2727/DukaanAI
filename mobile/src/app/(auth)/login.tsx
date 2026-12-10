import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { Button, ErrorBanner, Header, Input, Screen, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { errMsg } from '@/services/api';

export default function Login() {
  const router = useRouter();
  const { c } = useTheme();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Header title="Welcome back" subtitle="Log in to your DukaanAI account" onBack={() => router.back()} />
        <T color={c.muted} style={{ marginVertical: 16 }}>
          Pick up right where you left off.
        </T>
        <Input label="Email" icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@shop.com" />
        <Input label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" placeholder="••••••••" onSubmitEditing={submit} />
        {error ? <ErrorBanner message={error} /> : null}
        <Button title="Log in" onPress={submit} loading={busy} style={{ marginTop: 8 }} />
        <Pressable onPress={() => router.replace('/(auth)/register')} style={{ alignSelf: 'center', marginTop: 20 }}>
          <T v="small" color={c.muted}>
            New here? <T v="small" color={c.primary}>Create an account</T>
          </T>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}
