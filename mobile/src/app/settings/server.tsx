import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Button, Card, ErrorBanner, Header, Input, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/context/ThemeContext';
import { api, DEFAULT_API_URL, errMsg, getBaseUrl, setBaseUrl } from '@/services/api';
import { Ionicons } from '@expo/vector-icons';

export default function ServerSettings() {
  const router = useRouter();
  const { c } = useTheme();
  const [url, setUrl] = useState(getBaseUrl());
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const test = async (save: boolean) => {
    const clean = url.trim().replace(/\/+$/, '');
    if (!/^https?:\/\/.+/.test(clean)) return setStatus({ ok: false, msg: 'Enter a full URL starting with http:// or https://' });
    setBusy(true);
    const prev = getBaseUrl();
    await setBaseUrl(clean);
    try {
      const h = await api<{ status: string; ai_enabled: boolean; model: string | null }>('/api/health', { auth: false, timeoutMs: 8000 });
      setStatus({ ok: true, msg: `Connected · AI ${h.ai_enabled ? `enabled (${h.model})` : 'NOT configured on server'}` });
      if (!save) await setBaseUrl(prev === DEFAULT_API_URL ? null : prev);
      else router.back();
    } catch (e) {
      await setBaseUrl(prev === DEFAULT_API_URL ? null : prev);
      setStatus({ ok: false, msg: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Server connection" subtitle="Where the DukaanAI backend runs" onBack={() => router.back()} />
      <Card style={{ marginVertical: 12, gap: 6 }}>
        <T v="small" color={c.muted}>
          The app talks only to your DukaanAI backend. Gemini keys stay on the server. Use your deployed HTTPS URL, or for local testing your computer’s LAN address (e.g. http://192.168.1.20:8000).
        </T>
        <T v="tiny" color={c.faint}>
          Built-in default: {DEFAULT_API_URL}
        </T>
      </Card>
      <Input label="Backend URL" icon="server-outline" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" autoCorrect={false} />
      {status ? (
        status.ok ? (
          <Row style={{ gap: 8, backgroundColor: c.successBg, padding: 12, borderRadius: 12, marginBottom: 12 }}>
            <Ionicons name="checkmark-circle" size={18} color={c.success} />
            <T v="small" color={c.success} style={{ flex: 1 }}>
              {status.msg}
            </T>
          </Row>
        ) : (
          <ErrorBanner message={status.msg} />
        )
      ) : null}
      <Row style={{ gap: 10 }}>
        <Button title="Test" variant="secondary" onPress={() => test(false)} loading={busy} style={{ flex: 1 }} />
        <Button title="Save" icon="checkmark" onPress={() => test(true)} loading={busy} style={{ flex: 1 }} />
      </Row>
      <Button
        title="Reset to default"
        variant="ghost"
        onPress={async () => {
          await setBaseUrl(null);
          setUrl(DEFAULT_API_URL);
          setStatus(null);
        }}
        style={{ marginTop: 8 }}
      />
    </Screen>
  );
}
