import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Card, Header, Screen, T } from '@/components/ui';
import { useTheme } from '@/context/ThemeContext';

const SECTIONS: [string, string][] = [
  ['What we store', 'Your account (email, hashed password), business profile, products, transactions, expenses, uploaded documents and AI conversations. Data is stored in the DukaanAI backend database you or your provider operate.'],
  ['How AI is used', "Questions, document excerpts and business figures needed to answer a request are sent to Google's Gemini API from the server. The Gemini API key never leaves the server and is never stored in the app."],
  ['Isolation', 'Every record is tied to your business. Queries, document search and AI tools are always filtered to your business, so other businesses cannot read your data.'],
  ['Agent safety', 'The AI agent can only create drafts and in-app alerts. It cannot place orders, pay, send messages or delete data. Purchase orders require your explicit approval.'],
  ['Security', 'Passwords are hashed with bcrypt, sessions use signed tokens stored in secure device storage, requests are validated and rate-limited, and uploads are type- and size-restricted. Use HTTPS for any deployed server.'],
  ['Demo mode', 'Demo businesses contain generated sample data only and are automatically deleted after 24 hours.'],
  ['Your choices', 'You can delete products, documents, saved content and conversations at any time. Contact the operator of your DukaanAI server to delete your account.'],
];

export default function Privacy() {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <Screen>
      <Header title="Privacy policy" onBack={() => router.back()} />
      <View style={{ gap: 12, marginTop: 8 }}>
        {SECTIONS.map(([h, b]) => (
          <Card key={h} style={{ gap: 6 }}>
            <T v="h3">{h}</T>
            <T v="small" color={c.muted} style={{ lineHeight: 20 }}>
              {b}
            </T>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
