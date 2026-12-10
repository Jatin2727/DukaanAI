import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, Share, View } from 'react-native';

import { Alert } from '@/utils/alert';
import { Markdown } from '@/components/Markdown';
import { Badge, Button, Card, ErrorBanner, GradientCard, Header, Input, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useApi } from '@/hooks/useApi';
import { api, errMsg } from '@/services/api';
import type { AgentTask, PurchaseOrder } from '@/services/types';
import { money, timeAgo, TOOL_LABELS } from '@/utils/format';

type Preset = { id: string; title: string; goal: string };
type Alert_ = { id: string; message: string; products: { name: string; quantity: number }[]; read: boolean; created_at: string };

const PHASES = ['Understanding your request', 'Planning the steps', 'Calling business tools', 'Checking thresholds & suppliers', 'Writing the report'];

export default function Agent() {
  const router = useRouter();
  const { c } = useTheme();
  const presets = useApi<{ items: Preset[] }>('/api/agent/presets');
  const tasks = useApi<{ items: AgentTask[] }>('/api/agent/tasks');
  const alerts = useApi<{ items: Alert_[] }>('/api/alerts');
  const [goal, setGoal] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<AgentTask | null>(null);

  const run = async (g?: string) => {
    const text = (g ?? goal).trim();
    if (!text) return;
    setRunning(true);
    setError(null);
    setCurrent(null);
    try {
      const t = await api<AgentTask>('/api/agent/run', { body: { goal: text }, timeoutMs: 180000 });
      setCurrent(t);
      tasks.reload();
      alerts.reload();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setRunning(false);
    }
  };

  const decide = (task: AgentTask, po: PurchaseOrder, decision: 'approve' | 'reject') =>
    Alert.alert(
      decision === 'approve' ? 'Approve purchase order?' : 'Reject purchase order?',
      decision === 'approve'
        ? `${po.po_number} for ${po.supplier} (${money(po.total, po.currency)}) will be marked approved. Nothing is sent or paid automatically; you can share it with the supplier yourself.`
        : `${po.po_number} will be discarded.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: decision === 'approve' ? 'Approve' : 'Reject',
          style: decision === 'approve' ? 'default' : 'destructive',
          onPress: async () => {
            try {
              const t = await api<AgentTask>('/api/agent/approve', { body: { task_id: task.id, purchase_order_id: po.id, decision } });
              if (current?.id === t.id) setCurrent(t);
              tasks.reload();
            } catch (e) {
              Alert.alert('Error', errMsg(e));
            }
          },
        },
      ],
    );

  return (
    <Screen>
      <Header title="AI Business Agent" subtitle="Multi-step tasks with your approval" onBack={() => router.back()} />
      <GradientCard style={{ marginTop: 6 }}>
        <Row style={{ gap: 10 }}>
          <Ionicons name="flash" size={22} color="#FDE68A" />
          <T v="h3" color="#fff" style={{ flex: 1 }}>
            Tell the agent what to get done
          </T>
        </Row>
        <T v="small" color="#C7D2FE" style={{ marginTop: 6 }}>
          It picks tools, reads your real data and prepares drafts. It never orders, pays or messages anyone. You approve every purchase order.
        </T>
      </GradientCard>

      <View style={{ marginTop: 14 }}>
        <Input value={goal} onChangeText={setGoal} multiline placeholder="e.g. Check my inventory and prepare a reorder list" />
        <Button title="Run agent" icon="play" onPress={() => run()} loading={running} disabled={!goal.trim()} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {presets.data?.items.map((p) => (
          <Pressable
            key={p.id}
            disabled={running}
            onPress={() => {
              setGoal(p.goal);
              run(p.goal);
            }}
            style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', gap: 6, alignItems: 'center' }}
          >
            <Ionicons name="flash-outline" size={13} color={c.primary} />
            <T v="small" style={{ fontSize: 12 }}>
              {p.title}
            </T>
          </Pressable>
        ))}
      </View>

      {error ? <ErrorBanner message={error} /> : null}
      {running ? <RunningCard /> : null}
      {current ? (
        <>
          <SectionTitle title="Latest run" />
          <TaskCard task={current} onDecide={decide} expanded />
        </>
      ) : null}

      {alerts.data?.items.filter((a) => !a.read).length ? (
        <>
          <SectionTitle title="Alerts" />
          {alerts.data.items
            .filter((a) => !a.read)
            .slice(0, 3)
            .map((a) => (
              <Card key={a.id} style={{ marginBottom: 10, gap: 6, borderColor: c.warning }}>
                <Row style={{ gap: 8 }}>
                  <Ionicons name="warning" size={18} color={c.warning} />
                  <T v="small" style={{ fontWeight: '700', flex: 1 }}>
                    {a.message}
                  </T>
                  <Pressable
                    onPress={async () => {
                      await api(`/api/alerts/${a.id}/read`, { method: 'POST' }).catch(() => {});
                      alerts.reload();
                    }}
                  >
                    <T v="tiny" color={c.primary}>
                      DISMISS
                    </T>
                  </Pressable>
                </Row>
                <T v="tiny" color={c.muted}>
                  {a.products.slice(0, 6).map((p) => `${p.name} (${p.quantity})`).join(' · ')}
                </T>
              </Card>
            ))}
        </>
      ) : null}

      <SectionTitle title="Task history" />
      {tasks.data?.items.filter((t) => t.id !== current?.id).length ? (
        tasks.data.items
          .filter((t) => t.id !== current?.id)
          .map((t) => <TaskCard key={t.id} task={t} onDecide={decide} />)
      ) : (
        <T v="small" color={c.muted}>
          No previous runs yet.
        </T>
      )}
    </Screen>
  );
}

function RunningCard() {
  const { c } = useTheme();
  const [phase, setPhase] = useState(0);
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const t = setInterval(() => setPhase((p) => Math.min(p + 1, PHASES.length - 1)), 2200);
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1200, useNativeDriver: true }));
    a.start();
    return () => {
      clearInterval(t);
      a.stop();
    };
  }, [spin]);
  return (
    <Card style={{ marginTop: 14, gap: 10 }}>
      <Row style={{ gap: 10 }}>
        <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
          <Ionicons name="sync" size={20} color={c.primary} />
        </Animated.View>
        <T v="h3">Agent is working…</T>
      </Row>
      {PHASES.map((p, i) => (
        <Row key={p} style={{ gap: 8 }}>
          <Ionicons name={i < phase ? 'checkmark-circle' : i === phase ? 'ellipse' : 'ellipse-outline'} size={16} color={i <= phase ? c.primary : c.faint} />
          <T v="small" color={i <= phase ? c.text : c.faint}>
            {p}
          </T>
        </Row>
      ))}
    </Card>
  );
}

function TaskCard({ task, onDecide, expanded }: { task: AgentTask; onDecide: (t: AgentTask, p: PurchaseOrder, d: 'approve' | 'reject') => void; expanded?: boolean }) {
  const { c } = useTheme();
  const { business } = useAuth();
  const [open, setOpen] = useState(!!expanded);
  const tone = task.status === 'completed' ? 'success' : task.status === 'awaiting_approval' ? 'warning' : task.status === 'failed' ? 'danger' : 'primary';
  const label = { completed: 'Completed', awaiting_approval: 'Needs approval', failed: 'Failed', running: 'Running' }[task.status];
  return (
    <Card style={{ marginBottom: 12, gap: 10 }}>
      <Pressable onPress={() => setOpen((o) => !o)}>
        <Row style={{ gap: 10, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <T v="small" style={{ fontWeight: '700' }} numberOfLines={open ? undefined : 2}>
              {task.goal}
            </T>
            <T v="tiny" color={c.muted}>
              {timeAgo(task.created_at)} · {task.steps.length} tool calls
            </T>
          </View>
          <Badge label={label} tone={tone} />
        </Row>
      </Pressable>
      {open ? (
        <>
          <View style={{ backgroundColor: c.surface2, borderRadius: 12, padding: 10, gap: 6 }}>
            <T v="tiny" color={c.muted}>
              TOOL EXECUTION LOG
            </T>
            {task.steps.length === 0 ? (
              <T v="tiny" color={c.faint}>
                No tools were called.
              </T>
            ) : (
              task.steps.map((s) => (
                <Row key={s.index} style={{ gap: 8, alignItems: 'flex-start' }}>
                  <Ionicons name={s.status === 'success' ? 'checkmark-circle' : 'close-circle'} size={15} color={s.status === 'success' ? c.success : c.danger} />
                  <View style={{ flex: 1 }}>
                    <T v="tiny" style={{ fontWeight: '700' }}>
                      {s.index}. {TOOL_LABELS[s.tool] ?? s.tool} <T v="tiny" color={c.faint}>· {s.duration_ms}ms</T>
                    </T>
                    <T v="tiny" color={c.muted} numberOfLines={2}>
                      {s.summary}
                    </T>
                  </View>
                </Row>
              ))
            )}
          </View>
          {task.error ? <ErrorBanner message={task.error} /> : null}
          {task.result ? <Markdown text={task.result} /> : null}
          {task.purchase_orders.map((po) => (
            <View key={po.id} style={{ borderWidth: 1, borderColor: po.status === 'pending_approval' ? c.warning : c.border, borderRadius: 14, padding: 12, gap: 8 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T v="small" style={{ fontWeight: '800' }}>
                    {po.po_number}
                  </T>
                  <T v="tiny" color={c.muted}>
                    {po.supplier}
                  </T>
                </View>
                <Badge
                  label={po.status === 'pending_approval' ? 'Pending approval' : po.status === 'approved' ? 'Approved' : 'Rejected'}
                  tone={po.status === 'pending_approval' ? 'warning' : po.status === 'approved' ? 'success' : 'muted'}
                />
              </Row>
              {po.items.map((it) => (
                <Row key={it.product_id} style={{ justifyContent: 'space-between' }}>
                  <T v="tiny" style={{ flex: 1 }} numberOfLines={1}>
                    {it.name} × {it.quantity}
                  </T>
                  <T v="tiny" color={c.muted}>
                    {money(it.line_total, po.currency)}
                  </T>
                </Row>
              ))}
              <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 }}>
                <T v="small" style={{ fontWeight: '700' }}>
                  Total
                </T>
                <T v="small" style={{ fontWeight: '800' }}>
                  {money(po.total, po.currency)}
                </T>
              </Row>
              {po.status === 'pending_approval' ? (
                <Row style={{ gap: 8 }}>
                  <Button small title="Reject" variant="danger" icon="close" onPress={() => onDecide(task, po, 'reject')} style={{ flex: 1 }} />
                  <Button small title="Approve" icon="checkmark" onPress={() => onDecide(task, po, 'approve')} style={{ flex: 1 }} />
                </Row>
              ) : po.status === 'approved' ? (
                <Button
                  small
                  variant="secondary"
                  title="Share with supplier"
                  icon="share-social-outline"
                  onPress={() =>
                    Share.share({
                      message:
                        `Purchase Order ${po.po_number}\nFrom: ${business?.name}\nTo: ${po.supplier}\n\n` +
                        po.items.map((i) => `- ${i.name} (${i.sku}) x ${i.quantity}`).join('\n') +
                        `\n\nEstimated total: ${money(po.total, po.currency)}`,
                    })
                  }
                />
              ) : null}
            </View>
          ))}
        </>
      ) : null}
    </Card>
  );
}
