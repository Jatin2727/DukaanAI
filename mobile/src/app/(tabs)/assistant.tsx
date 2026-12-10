import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Markdown } from '@/components/Markdown';
import { Row, T } from '@/components/ui';
import { useTheme } from '@/context/ThemeContext';
import { api, errMsg } from '@/services/api';
import type { ChatMessage, ToolStep } from '@/services/types';
import { timeAgo, TOOL_LABELS } from '@/utils/format';

const SUGGESTIONS = [
  'What were my total sales this month?',
  'Which product generated the highest revenue?',
  'Which products are running low?',
  "Summarize today's business performance.",
  'What were my highest expenses?',
  'Generate a weekly business report.',
];

type Conv = { id: string; title: string; message_count: number; updated_at: string };

export default function Assistant() {
  const { c } = useTheme();
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [cid, setCid] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [convs, setConvs] = useState<Conv[]>([]);
  const list = useRef<FlatList>(null);

  const send = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: msg }]);
    setBusy(true);
    try {
      const r = await api<{ conversation_id: string; reply: string; tools_used: string[]; steps: ToolStep[] }>('/api/ai/chat', {
        body: { message: msg, conversation_id: cid },
        timeoutMs: 90000,
      });
      setCid(r.conversation_id);
      setMessages((m) => [...m, { role: 'model', text: r.reply, tools_used: r.tools_used, steps: r.steps }]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'model', text: errMsg(e), error: true }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 80);
  }, [messages, busy]);

  const openHistory = async () => {
    setHistoryOpen(true);
    try {
      setConvs((await api<{ items: Conv[] }>('/api/ai/conversations')).items);
    } catch {
      setConvs([]);
    }
  };
  const loadConv = async (id: string) => {
    setHistoryOpen(false);
    try {
      const r = await api<{ messages: ChatMessage[] }>(`/api/ai/conversations/${id}`);
      setMessages(r.messages);
      setCid(id);
    } catch (e) {
      setMessages([{ role: 'model', text: errMsg(e), error: true }]);
    }
  };
  const newChat = () => {
    setMessages([]);
    setCid(null);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Row style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 12, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <LinearGradient colors={c.gradient} style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="sparkles" size={20} color="#fff" />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <T v="h3">AI Business Assistant</T>
            <T v="tiny" color={c.success}>
              ● Gemini · uses your live data
            </T>
          </View>
          <HeaderBtn icon="flash-outline" onPress={() => router.push('/agent')} />
          <HeaderBtn icon="time-outline" onPress={openHistory} />
          <HeaderBtn icon="create-outline" onPress={newChat} />
        </Row>

        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={{ padding: 16, paddingBottom: 24, flexGrow: 1 }}
          ListEmptyComponent={<Empty onPick={send} />}
          renderItem={({ item }) => <Bubble m={item} />}
          ListFooterComponent={busy ? <Typing /> : undefined}
          keyboardShouldPersistTaps="handled"
        />

        {messages.length > 0 && !busy ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            {SUGGESTIONS.slice(0, 4).map((s) => (
              <Pressable key={s} onPress={() => send(s)} style={{ backgroundColor: c.surface2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8, borderWidth: 1, borderColor: c.border }}>
                <T v="small" style={{ fontSize: 12 }}>
                  {s}
                </T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <Row style={{ padding: 12, gap: 10, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface }}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about sales, stock, expenses, documents…"
            placeholderTextColor={c.faint}
            multiline
            maxLength={4000}
            style={{ flex: 1, color: c.text, backgroundColor: c.surface2, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, maxHeight: 120, fontSize: 15 }}
          />
          <Pressable onPress={() => send()} disabled={busy || !input.trim()} style={{ opacity: busy || !input.trim() ? 0.5 : 1 }}>
            <LinearGradient colors={c.gradient} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-up" size={22} color="#fff" />
            </LinearGradient>
          </Pressable>
        </Row>
      </KeyboardAvoidingView>

      <Modal visible={historyOpen} transparent animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={() => setHistoryOpen(false)} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '70%' }}>
          <T v="h3" style={{ marginBottom: 12 }}>
            Conversation history
          </T>
          <ScrollView>
            {convs.length === 0 ? (
              <T v="small" color={c.muted}>
                No saved conversations yet.
              </T>
            ) : (
              convs.map((cv) => (
                <Pressable key={cv.id} onPress={() => loadConv(cv.id)} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.border }}>
                  <T v="small" style={{ fontWeight: '600' }} numberOfLines={1}>
                    {cv.title}
                  </T>
                  <T v="tiny" color={c.muted}>
                    {cv.message_count} messages · {timeAgo(cv.updated_at)}
                  </T>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function HeaderBtn({ icon, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={18} color={c.text} />
    </Pressable>
  );
}

function Empty({ onPick }: { onPick: (s: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 20 }}>
      <View style={{ alignItems: 'center', marginBottom: 24 }}>
        <LinearGradient colors={c.gradient} style={{ width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="sparkles" size={34} color="#fff" />
        </LinearGradient>
        <T v="h2" style={{ marginTop: 16 }}>
          How can I help today?
        </T>
        <T v="small" color={c.muted} style={{ textAlign: 'center', marginTop: 6, paddingHorizontal: 20 }}>
          I look up your real sales, inventory, expenses and uploaded documents before answering. No made-up numbers.
        </T>
      </View>
      <View style={{ gap: 10 }}>
        {SUGGESTIONS.map((s) => (
          <Pressable
            key={s}
            onPress={() => onPick(s)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: pressed ? c.surface2 : c.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border })}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={c.primary} />
            <T v="small" style={{ flex: 1 }}>
              {s}
            </T>
            <Ionicons name="arrow-forward" size={16} color={c.faint} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  const { c } = useTheme();
  const [showSteps, setShowSteps] = useState(false);
  if (m.role === 'user')
    return (
      <View style={{ alignSelf: 'flex-end', maxWidth: '85%', marginBottom: 12 }}>
        <LinearGradient colors={c.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 }}>
          <T color="#fff">{m.text}</T>
        </LinearGradient>
      </View>
    );
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '92%', marginBottom: 14 }}>
      <View
        style={{
          backgroundColor: m.error ? c.dangerBg : c.surface,
          borderRadius: 18,
          borderBottomLeftRadius: 4,
          padding: 14,
          borderWidth: 1,
          borderColor: m.error ? 'transparent' : c.border,
        }}
      >
        {m.error ? (
          <Row style={{ gap: 8, alignItems: 'flex-start' }}>
            <Ionicons name="alert-circle" size={18} color={c.danger} />
            <T v="small" color={c.danger} style={{ flex: 1 }}>
              {m.text}
            </T>
          </Row>
        ) : (
          <Markdown text={m.text} />
        )}
      </View>
      {!m.error ? (
        <Row style={{ gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
          {m.tools_used && m.tools_used.length ? (
            <Pressable onPress={() => setShowSteps((v) => !v)}>
              <Row style={{ gap: 4, backgroundColor: c.primaryBg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Ionicons name="construct" size={11} color={c.primary} />
                <T v="tiny" color={c.primary}>
                  {m.tools_used.map((t) => TOOL_LABELS[t] ?? t).join(' · ')}
                </T>
              </Row>
            </Pressable>
          ) : null}
          <Pressable onPress={() => Clipboard.setStringAsync(m.text)} hitSlop={8}>
            <Row style={{ gap: 4 }}>
              <Ionicons name="copy-outline" size={12} color={c.faint} />
              <T v="tiny" color={c.faint}>
                Copy
              </T>
            </Row>
          </Pressable>
        </Row>
      ) : null}
      {showSteps && m.steps ? (
        <View style={{ marginTop: 6, gap: 4 }}>
          {m.steps.map((s) => (
            <T key={s.index} v="tiny" color={c.muted}>
              {s.status === 'success' ? '✓' : '✗'} {TOOL_LABELS[s.tool] ?? s.tool} · {s.summary} · {s.duration_ms}ms
            </T>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Typing() {
  const { c } = useTheme();
  const dots = [useRef(new Animated.Value(0.3)).current, useRef(new Animated.Value(0.3)).current, useRef(new Animated.Value(0.3)).current];
  useEffect(() => {
    const anims = dots.map((d, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(d, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(d, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ]),
      ),
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Row style={{ gap: 10, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', gap: 5, backgroundColor: c.surface, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: c.border }}>
        {dots.map((d, i) => (
          <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, opacity: d }} />
        ))}
      </View>
      <T v="tiny" color={c.muted}>
        Checking your business data…
      </T>
    </Row>
  );
}
