import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ErrorBanner, IconName, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { errMsg, wakeServer } from '@/services/api';

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'chatbubbles', title: 'Ask your business anything', body: 'Gemini answers from your real sales & stock data.' },
  { icon: 'document-text', title: 'Chat with your documents', body: 'Invoices, price lists and policies, searchable with RAG.' },
  { icon: 'flash', title: 'Agents that do the work', body: 'Reorder lists & purchase drafts, always with your approval.' },
  { icon: 'color-wand', title: 'Marketing in seconds', body: 'WhatsApp offers, captions and product descriptions.' },
];

export default function Welcome() {
  const router = useRouter();
  const { startDemo } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A free cloud server sleeps when idle; start waking it while the user reads this screen.
  useEffect(() => {
    wakeServer();
  }, []);

  const demo = async (type: 'grocery' | 'medical') => {
    setBusy(type);
    setError(null);
    try {
      await startDemo(type);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <LinearGradient colors={['#0A0F1F', '#1E1B4B', '#3B0764']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 40 }}>
          {/* Long-press the logo to reach Server settings (for testing against a local backend). */}
          <Pressable
            onLongPress={() => router.push('/settings/server')}
            delayLongPress={800}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, alignSelf: 'flex-start' }}
          >
            <LinearGradient colors={['#6366F1', '#8B5CF6']} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="storefront" size={24} color="#fff" />
            </LinearGradient>
            <T v="h2" color="#fff">
              Dukaan<T v="h2" color="#A78BFA">AI</T>
            </T>
          </Pressable>

          <T v="h1" color="#fff" style={{ fontSize: 36, lineHeight: 42, marginTop: 36 }}>
            Your Intelligent{'\n'}Business Co-Pilot
          </T>
          <T color="#C7CBEA" style={{ marginTop: 12, lineHeight: 22 }}>
            Run your shop smarter: live dashboards, inventory, and AI that actually knows your numbers.
          </T>

          <View style={{ marginTop: 28, gap: 12 }}>
            {FEATURES.map((f) => (
              <View
                key={f.title}
                style={{ flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(139,92,246,0.25)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={f.icon} size={20} color="#C4B5FD" />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="h3" color="#fff" style={{ fontSize: 15 }}>
                    {f.title}
                  </T>
                  <T v="small" color="#AEB4D8">
                    {f.body}
                  </T>
                </View>
              </View>
            ))}
          </View>

          {error ? <ErrorBanner message={error} /> : null}

          <View style={{ marginTop: 28, gap: 12 }}>
            <Button title="Create your business account" icon="rocket" onPress={() => router.push('/(auth)/register')} />
            <Button title="I already have an account" variant="secondary" onPress={() => router.push('/(auth)/login')} />
          </View>

          <T v="tiny" color="#8F96C2" style={{ textAlign: 'center', marginTop: 26, marginBottom: 10 }}>
            OR EXPLORE WITH SAMPLE DATA
          </T>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {(
              [
                ['grocery', 'Kirana / Grocery', 'basket'],
                ['medical', 'Medical Store', 'medkit'],
              ] as const
            ).map(([type, label, icon]) => (
              <Pressable
                key={type}
                onPress={() => demo(type)}
                disabled={!!busy}
                style={({ pressed }) => ({
                  flex: 1,
                  alignItems: 'center',
                  gap: 6,
                  padding: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: 'rgba(167,139,250,0.4)',
                  backgroundColor: pressed ? 'rgba(167,139,250,0.18)' : 'rgba(167,139,250,0.08)',
                })}
              >
                <Ionicons name={icon} size={24} color="#C4B5FD" />
                <T v="small" color="#fff">
                  {busy === type ? 'Setting up…' : label}
                </T>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}
