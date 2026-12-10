import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Card, Header, Screen, T } from '@/components/ui';
import { useTheme } from '@/context/ThemeContext';

const FAQ: [string, string][] = [
  ['The app says it cannot reach the server', 'Open Profile → Server connection and enter the URL of your DukaanAI backend. For local testing, run the backend with --host 0.0.0.0 and use your computer\'s LAN IP, with the phone on the same Wi-Fi.'],
  ['AI features return "not configured"', 'The backend needs a GEMINI_API_KEY environment variable. Get a key from Google AI Studio and restart the server.'],
  ['How does the assistant know my numbers?', 'It calls backend tools (sales summary, inventory, expenses, documents) and answers only from their results. The tool chips under each answer show what it used.'],
  ['What files can I upload?', 'PDF (with a text layer), TXT, CSV and Excel (.xlsx), up to 10 MB each. Scanned image-only PDFs are not supported yet.'],
  ['Does the agent order anything by itself?', 'No. It prepares purchase order drafts and alerts. Nothing is sent, ordered or paid; you approve or reject each draft yourself.'],
  ['How do I record sales?', 'Home → New sale. Stock levels update automatically and the dashboard reflects it immediately.'],
];

export default function Help() {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <Screen>
      <Header title="Help & support" onBack={() => router.back()} />
      <View style={{ gap: 12, marginTop: 8 }}>
        {FAQ.map(([q, a]) => (
          <Card key={q} style={{ gap: 6 }}>
            <T v="h3" style={{ fontSize: 15 }}>
              {q}
            </T>
            <T v="small" color={c.muted} style={{ lineHeight: 20 }}>
              {a}
            </T>
          </Card>
        ))}
        <T v="small" color={c.muted} style={{ textAlign: 'center', marginTop: 8 }}>
          Found a bug? Open an issue on the project's GitHub repository.
        </T>
      </View>
    </Screen>
  );
}
