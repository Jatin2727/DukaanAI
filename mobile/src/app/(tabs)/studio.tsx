import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Share, View } from 'react-native';

import { Alert } from '@/utils/alert';
import { Markdown } from '@/components/Markdown';
import { Badge, Button, Card, Chip, ErrorBanner, IconBubble, IconName, Input, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { api, errMsg } from '@/services/api';
import type { Product } from '@/services/types';
import { timeAgo } from '@/utils/format';

type Tool = { kind: string; title: string; desc: string; icon: IconName; needsProduct?: boolean; data?: boolean };
const TOOLS: Tool[] = [
  { kind: 'product_description', title: 'Product description', desc: 'Catchy copy + highlights', icon: 'pricetag', needsProduct: true },
  { kind: 'whatsapp_message', title: 'WhatsApp message', desc: 'Broadcast to customers', icon: 'logo-whatsapp', needsProduct: true },
  { kind: 'promotional_message', title: 'Promo message', desc: 'Poster or SMS copy', icon: 'megaphone', needsProduct: true },
  { kind: 'social_caption', title: 'Social captions', desc: 'Instagram & Facebook', icon: 'logo-instagram', needsProduct: true },
  { kind: 'offer_suggestions', title: 'Offer ideas', desc: 'Data-driven promotions', icon: 'gift', data: true },
  { kind: 'daily_summary', title: 'Daily summary', desc: "Today vs yesterday", icon: 'today', data: true },
  { kind: 'weekly_report', title: 'Weekly report', desc: 'Full 7-day review', icon: 'stats-chart', data: true },
  { kind: 'business_report', title: 'Monthly report', desc: 'P&L style overview', icon: 'document-text', data: true },
];
const TONES = ['friendly', 'professional', 'festive', 'urgent', 'premium'];
const LANGS = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati', 'Tamil'];

type Offer = { title: string; products: string[]; offer: string; rationale: string; customer_message: string };
type Saved = { id: string; kind: string; title: string; content: string; created_at: string };

export default function Studio() {
  const { c } = useTheme();
  const [tool, setTool] = useState<Tool>(TOOLS[0]);
  const [productId, setProductId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [tone, setTone] = useState('friendly');
  const [lang, setLang] = useState('English');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<string | null>(null);
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [picker, setPicker] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const products = useApi<{ items: Product[] }>('/api/products');
  const saved = useApi<{ items: Saved[] }>('/api/ai/content');
  const product = products.data?.items.find((p) => p.id === productId);

  const pickTool = (t: Tool) => {
    setTool(t);
    setOut(null);
    setOffers(null);
    setError(null);
  };

  const asText = () =>
    out ??
    (offers ?? [])
      .map((o, i) => `${i + 1}. ${o.title}: ${o.offer}\nProducts: ${o.products.join(', ')}\nWhy: ${o.rationale}\nMessage: ${o.customer_message}`)
      .join('\n\n');

  const generate = async () => {
    if (tool.needsProduct && !productId && !prompt.trim()) return setError('Pick a product or describe what to write about.');
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ content: string | null; structured: { offers: Offer[] } | null }>('/api/ai/generate', {
        body: { kind: tool.kind, product_id: tool.needsProduct ? productId : null, prompt: prompt || null, tone, language: lang },
        timeoutMs: 90000,
      });
      setOut(r.content);
      setOffers(r.structured?.offers ?? null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    try {
      await api('/api/ai/content', { body: { kind: tool.kind, title: `${tool.title}${product ? ' · ' + product.name : ''}`.slice(0, 150), content: asText() } });
      saved.reload();
      Alert.alert('Saved', 'Find it under Saved content.');
    } catch (e) {
      Alert.alert('Could not save', errMsg(e));
    }
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <View>
          <T v="h2">AI Studio</T>
          <T v="small" color={c.muted}>
            Marketing & reports, powered by Gemini
          </T>
        </View>
        <Pressable onPress={() => setSavedOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface2, paddingHorizontal: 12, height: 38, borderRadius: 12 }}>
          <Ionicons name="bookmark" size={16} color={c.primary} />
          <T v="small">{saved.data?.items.length ?? 0}</T>
        </Pressable>
      </Row>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
        {TOOLS.map((t) => {
          const active = t.kind === tool.kind;
          return (
            <Pressable
              key={t.kind}
              onPress={() => pickTool(t)}
              style={{ width: '48.4%', backgroundColor: active ? c.primaryBg : c.surface, borderRadius: 16, padding: 12, borderWidth: 1.5, borderColor: active ? c.primary : c.border, gap: 8 }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <IconBubble name={t.icon} size={34} color={active ? '#fff' : c.primary} bg={active ? c.primary : c.primaryBg} />
                {t.data ? <Badge label="Uses data" tone="success" /> : null}
              </Row>
              <View>
                <T v="small" style={{ fontWeight: '700' }}>
                  {t.title}
                </T>
                <T v="tiny" color={c.muted}>
                  {t.desc}
                </T>
              </View>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle title={tool.title} />
      <Card style={{ gap: 4 }}>
        {tool.needsProduct ? (
          <Pressable onPress={() => setPicker(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface2, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border, marginBottom: 12 }}>
            <Ionicons name="cube-outline" size={18} color={c.primary} />
            <T v="small" style={{ flex: 1 }} color={product ? c.text : c.faint}>
              {product ? product.name : 'Choose a product (optional)'}
            </T>
            <Ionicons name="chevron-down" size={16} color={c.faint} />
          </Pressable>
        ) : (
          <Row style={{ gap: 8, marginBottom: 12, backgroundColor: c.successBg, padding: 10, borderRadius: 12 }}>
            <Ionicons name="shield-checkmark" size={16} color={c.success} />
            <T v="small" color={c.success} style={{ flex: 1 }}>
              Uses your real sales, expense and inventory numbers from the server.
            </T>
          </Row>
        )}
        <Input
          label="Extra instructions (optional)"
          value={prompt}
          onChangeText={setPrompt}
          multiline
          placeholder={tool.needsProduct ? 'e.g. Diwali offer: 10% off this weekend' : 'e.g. Focus on reducing expenses'}
        />
        <T v="small" color={c.muted} style={{ marginBottom: 6 }}>
          Tone
        </T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {TONES.map((t) => (
            <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} active={tone === t} onPress={() => setTone(t)} />
          ))}
        </ScrollView>
        <T v="small" color={c.muted} style={{ marginBottom: 6 }}>
          Language
        </T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
          {LANGS.map((l) => (
            <Chip key={l} label={l} active={lang === l} onPress={() => setLang(l)} />
          ))}
        </ScrollView>
        {error ? <ErrorBanner message={error} /> : null}
        <Button title={out || offers ? 'Regenerate' : 'Generate with AI'} icon="sparkles" onPress={generate} loading={busy} />
      </Card>

      {out || offers ? (
        <>
          <SectionTitle title="Result" />
          <Card style={{ gap: 12 }}>
            {out ? <Markdown text={out} /> : null}
            {offers?.map((o, i) => (
              <View key={i} style={{ backgroundColor: c.surface2, borderRadius: 14, padding: 12, gap: 6 }}>
                <Row style={{ justifyContent: 'space-between', gap: 8 }}>
                  <T v="small" style={{ fontWeight: '800', flex: 1 }}>
                    {o.title}
                  </T>
                  <Badge label={o.offer} tone="success" />
                </Row>
                <T v="tiny" color={c.primary}>
                  {o.products.join(' · ')}
                </T>
                <T v="small" color={c.muted}>
                  {o.rationale}
                </T>
                <T v="small" style={{ fontStyle: 'italic' }}>
                  “{o.customer_message}”
                </T>
              </View>
            ))}
            <Row style={{ gap: 8 }}>
              <Button small variant="secondary" title="Copy" icon="copy-outline" onPress={() => Clipboard.setStringAsync(asText())} style={{ flex: 1 }} />
              <Button small variant="secondary" title="Share" icon="share-social-outline" onPress={() => Share.share({ message: asText() })} style={{ flex: 1 }} />
              <Button small variant="secondary" title="Save" icon="bookmark-outline" onPress={save} style={{ flex: 1 }} />
            </Row>
          </Card>
        </>
      ) : null}

      <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
        <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={() => setPicker(false)} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '70%' }}>
          <T v="h3" style={{ marginBottom: 10 }}>
            Choose a product
          </T>
          <ScrollView>
            <Pressable onPress={() => { setProductId(null); setPicker(false); }} style={{ paddingVertical: 12 }}>
              <T v="small" color={c.muted}>
                None (use my instructions only)
              </T>
            </Pressable>
            {products.data?.items.map((p) => (
              <Pressable key={p.id} onPress={() => { setProductId(p.id); setPicker(false); }} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.border, flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="small" style={{ flex: 1 }}>
                  {p.name}
                </T>
                {p.id === productId ? <Ionicons name="checkmark" size={18} color={c.primary} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={savedOpen} transparent animationType="slide" onRequestClose={() => setSavedOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={() => setSavedOpen(false)} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '80%' }}>
          <T v="h3" style={{ marginBottom: 10 }}>
            Saved content
          </T>
          <ScrollView>
            {!saved.data?.items.length ? (
              <T v="small" color={c.muted}>
                Nothing saved yet.
              </T>
            ) : (
              saved.data.items.map((s) => (
                <View key={s.id} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.border, gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T v="small" style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                      {s.title}
                    </T>
                    <T v="tiny" color={c.faint}>
                      {timeAgo(s.created_at)}
                    </T>
                  </Row>
                  <T v="small" color={c.muted} numberOfLines={4}>
                    {s.content}
                  </T>
                  <Row style={{ gap: 16 }}>
                    <Pressable onPress={() => Clipboard.setStringAsync(s.content)}>
                      <T v="tiny" color={c.primary}>COPY</T>
                    </Pressable>
                    <Pressable onPress={() => Share.share({ message: s.content })}>
                      <T v="tiny" color={c.primary}>SHARE</T>
                    </Pressable>
                    <Pressable onPress={async () => { await api(`/api/ai/content/${s.id}`, { method: 'DELETE' }).catch(() => {}); saved.reload(); }}>
                      <T v="tiny" color={c.danger}>DELETE</T>
                    </Pressable>
                  </Row>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}
