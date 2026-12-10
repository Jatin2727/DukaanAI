import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Alert } from '@/utils/alert';
import { Markdown } from '@/components/Markdown';
import { Badge, Button, Card, EmptyState, ErrorBanner, Header, IconBubble, Input, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { api, errMsg } from '@/services/api';
import type { Doc, RagSource } from '@/services/types';
import { bytes, timeAgo } from '@/utils/format';

const TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/comma-separated-values',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];
const ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { pdf: 'document-text', txt: 'document', csv: 'grid', xlsx: 'grid' };

export default function Documents() {
  const router = useRouter();
  const { c } = useTheme();
  const docs = useApi<{ items: Doc[] }>('/api/rag/documents');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{ answer: string; sources: RagSource[]; grounded: boolean } | null>(null);
  const processing = docs.data?.items.some((d) => d.status === 'processing');

  useEffect(() => {
    if (!processing) return;
    const t = setInterval(docs.reload, 2500);
    return () => clearInterval(t);
  }, [processing]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async () => {
    setError(null);
    const r = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 10 * 1024 * 1024) return setError('File too large (max 10 MB).');
    const form = new FormData();
    form.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } as unknown as Blob);
    setUploading(true);
    try {
      await api('/api/rag/upload', { form, timeoutMs: 120000 });
      docs.reload();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setUploading(false);
    }
  };

  const remove = (d: Doc) =>
    Alert.alert('Delete document?', `${d.filename} and its search index will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/api/rag/documents/${d.id}`, { method: 'DELETE' });
            docs.reload();
          } catch (e) {
            setError(errMsg(e));
          }
        },
      },
    ]);

  const ask = async () => {
    if (!q.trim()) return;
    setAsking(true);
    setAnswer(null);
    setError(null);
    try {
      setAnswer(await api('/api/rag/query', { body: { question: q.trim() }, timeoutMs: 90000 }));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setAsking(false);
    }
  };

  const indexed = docs.data?.items.filter((d) => d.status === 'indexed').length ?? 0;

  return (
    <Screen refreshControl={<RefreshControl refreshing={docs.refreshing} onRefresh={docs.refresh} tintColor={c.primary} />}>
      <Header title="Knowledge base" subtitle={`${docs.data?.items.length ?? 0} documents · ${indexed} indexed`} onBack={() => router.back()} />

      <Pressable
        onPress={upload}
        disabled={uploading}
        style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.primary, borderRadius: 20, padding: 22, alignItems: 'center', gap: 8, backgroundColor: c.primaryBg, marginTop: 8 }}
      >
        <Ionicons name={uploading ? 'cloud-upload' : 'cloud-upload-outline'} size={32} color={c.primary} />
        <T v="h3">{uploading ? 'Uploading…' : 'Upload a document'}</T>
        <T v="small" color={c.muted} style={{ textAlign: 'center' }}>
          Invoices, price lists, supplier catalogs, policies · PDF, TXT, CSV, XLSX · max 10 MB
        </T>
      </Pressable>
      {error ? <ErrorBanner message={error} /> : null}
      {docs.error ? <ErrorBanner message={docs.error} onRetry={docs.reload} /> : null}

      <SectionTitle title="Ask your documents" />
      <Card>
        <Input value={q} onChangeText={setQ} placeholder="e.g. What was the purchase price of Fortune oil in my invoice?" multiline icon="search" />
        <Button title="Ask" icon="sparkles" onPress={ask} loading={asking} disabled={!indexed} small />
        {!indexed ? (
          <T v="tiny" color={c.faint} style={{ marginTop: 8, textAlign: 'center' }}>
            Upload and index a document first.
          </T>
        ) : null}
        {answer ? (
          <View style={{ marginTop: 14, gap: 10 }}>
            <Row style={{ gap: 6 }}>
              <Badge label={answer.grounded ? 'Grounded answer' : 'Not found in documents'} tone={answer.grounded ? 'success' : 'warning'} />
            </Row>
            <Markdown text={answer.answer} />
            {answer.sources.length ? (
              <View style={{ gap: 8 }}>
                <T v="tiny" color={c.muted}>
                  SOURCES
                </T>
                {answer.sources.map((s) => (
                  <View key={s.label} style={{ backgroundColor: c.surface2, borderRadius: 12, padding: 10, gap: 4 }}>
                    <Row style={{ gap: 6 }}>
                      <T v="tiny" color={c.primary}>
                        [{s.label}]
                      </T>
                      <T v="tiny" style={{ flex: 1 }} numberOfLines={1}>
                        {s.document_name} · {s.reference}
                      </T>
                      <T v="tiny" color={c.faint}>
                        {Math.round(s.score * 100)}%
                      </T>
                    </Row>
                    <T v="tiny" color={c.muted} numberOfLines={3}>
                      {s.excerpt}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>

      <SectionTitle title="Documents" />
      {docs.data && !docs.data.items.length ? (
        <EmptyState icon="folder-open-outline" title="No documents yet" body="Upload files and DukaanAI will extract, chunk, embed and index them for retrieval." />
      ) : (
        <View style={{ gap: 10 }}>
          {docs.data?.items.map((d) => (
            <Card key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
              <IconBubble name={ICONS[d.file_type] ?? 'document'} />
              <View style={{ flex: 1, gap: 3 }}>
                <T v="small" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {d.filename}
                </T>
                <T v="tiny" color={c.muted}>
                  {bytes(d.size_bytes)} · {timeAgo(d.uploaded_at)}
                  {d.status === 'indexed' ? ` · ${d.chunk_count} chunks` : ''}
                </T>
                {d.error ? (
                  <T v="tiny" color={c.danger} numberOfLines={2}>
                    {d.error}
                  </T>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 8 }}>
                <Badge
                  label={d.status === 'indexed' ? 'Indexed' : d.status === 'processing' ? 'Processing' : 'Failed'}
                  tone={d.status === 'indexed' ? 'success' : d.status === 'processing' ? 'primary' : 'danger'}
                />
                <Pressable onPress={() => remove(d)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={c.faint} />
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
