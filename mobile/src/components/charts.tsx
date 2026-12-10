/** Lightweight SVG charts (react-native-svg). Chosen over react-native-gifted-charts, whose
 * peer dependencies conflict with React Native 0.88 / Expo SDK 58. */
import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { T } from './ui';

function useWidth(initial = 300): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(initial);
  return [w, (e) => setW(e.nativeEvent.layout.width)];
}

export function AreaChart({
  data,
  height = 170,
  format,
  labelEvery = 7,
}: {
  data: { label: string; value: number }[];
  height?: number;
  format?: (v: number) => string;
  labelEvery?: number;
}) {
  const { c } = useTheme();
  const [w, onLayout] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  if (!data.length) return null;
  const padB = 22;
  const padT = 26;
  const max = Math.max(...data.map((d) => d.value), 1);
  const h = height - padB - padT;
  const step = data.length > 1 ? w / (data.length - 1) : w;
  const pts = data.map((d, i) => [i * step, padT + h - (d.value / max) * h] as const);
  let line = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    line += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  const area = `${line} L ${w} ${padT + h} L 0 ${padT + h} Z`;
  const s = sel ?? data.length - 1;
  return (
    <View onLayout={onLayout}>
      <Svg width={w} height={height}>
        <Defs>
          <LinearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.primary} stopOpacity={0.45} />
            <Stop offset="1" stopColor={c.primary} stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="al" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={c.blue} />
            <Stop offset="1" stopColor={c.accent} />
          </LinearGradient>
        </Defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <Line key={f} x1={0} x2={w} y1={padT + h * f} y2={padT + h * f} stroke={c.border} strokeDasharray="4 6" strokeWidth={1} />
        ))}
        <Path d={area} fill="url(#ag)" />
        <Path d={line} stroke="url(#al)" strokeWidth={3} fill="none" strokeLinecap="round" />
        <Line x1={pts[s][0]} x2={pts[s][0]} y1={padT} y2={padT + h} stroke={c.faint} strokeWidth={1} />
        <Circle cx={pts[s][0]} cy={pts[s][1]} r={6} fill={c.accent} stroke={c.surface} strokeWidth={3} />
        <SvgText
          x={Math.min(Math.max(pts[s][0], 40), w - 40)}
          y={14}
          fill={c.text}
          fontSize={12}
          fontWeight="700"
          textAnchor="middle"
        >
          {`${data[s].label}: ${format ? format(data[s].value) : data[s].value}`}
        </SvgText>
        {data.map((d, i) =>
          (i % labelEvery === 0 && data.length - 1 - i >= labelEvery / 2) || i === data.length - 1 ? (
            <SvgText key={i} x={Math.min(Math.max(i * step, 16), w - 16)} y={height - 4} fill={c.faint} fontSize={10} textAnchor="middle">
              {d.label}
            </SvgText>
          ) : null,
        )}
      </Svg>
      <Pressable
        style={{ position: 'absolute', left: 0, top: 0, width: w, height }}
        onPressIn={(e) => setSel(Math.max(0, Math.min(data.length - 1, Math.round(e.nativeEvent.locationX / step))))}
      />
    </View>
  );
}

export function BarChart({
  data,
  height = 170,
  format,
}: {
  data: { label: string; a: number; b?: number }[];
  height?: number;
  format?: (v: number) => string;
}) {
  const { c } = useTheme();
  const [w, onLayout] = useWidth();
  const padB = 22;
  const padT = 18;
  const max = Math.max(...data.flatMap((d) => [d.a, d.b ?? 0]), 1);
  const h = height - padB - padT;
  const group = w / Math.max(data.length, 1);
  const bw = Math.min(16, group / 3);
  return (
    <View onLayout={onLayout}>
      <Svg width={w} height={height}>
        <Defs>
          <LinearGradient id="bg1" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.accent} />
            <Stop offset="1" stopColor={c.primary} />
          </LinearGradient>
        </Defs>
        {data.map((d, i) => {
          const x = i * group + group / 2;
          const ha = (d.a / max) * h;
          const hb = ((d.b ?? 0) / max) * h;
          return (
            <G key={i}>
              <Rect x={x - bw - 2} y={padT + h - ha} width={bw} height={Math.max(ha, 2)} rx={5} fill="url(#bg1)" />
              {d.b !== undefined ? <Rect x={x + 2} y={padT + h - hb} width={bw} height={Math.max(hb, 2)} rx={5} fill={c.chart[4]} opacity={0.85} /> : null}
              <SvgText x={x} y={height - 4} fill={c.faint} fontSize={10} textAnchor="middle">
                {d.label}
              </SvgText>
              {i === data.length - 1 && format ? (
                <SvgText x={x - bw / 2} y={padT + h - ha - 5} fill={c.text} fontSize={10} fontWeight="700" textAnchor="middle">
                  {format(d.a)}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

export function Donut({
  data,
  size = 140,
  format,
}: {
  data: { label: string; value: number }[];
  size?: number;
  format?: (v: number) => string;
}) {
  const { c } = useTheme();
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = size / 2 - 12;
  const circ = 2 * Math.PI * r;
  const offsets = data.reduce<number[]>((acc, d, i) => [...acc, (acc[i - 1] ?? 0) + (i ? (data[i - 1].value / total) * circ : 0)], []);
  const [sel, setSel] = useState<number | null>(null);
  const shown = sel !== null ? data[sel] : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <G>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface2} strokeWidth={18} fill="none" />
            {data.map((d, i) => {
              const len = (d.value / total) * circ;
              const el = (
                <Circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={c.chart[i % c.chart.length]}
                  strokeWidth={sel === i ? 22 : 18}
                  fill="none"
                  strokeDasharray={`${Math.max(len - 3, 0.1)} ${circ}`}
                  strokeDashoffset={-offsets[i]}
                  strokeLinecap="butt"
                />
              );
              return el;
            })}
          </G>
        </Svg>
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
          <T v="tiny" color={c.muted}>
            {shown ? shown.label.slice(0, 12) : 'TOTAL'}
          </T>
          <T v="h3">{format ? format(shown ? shown.value : total) : String(shown ? shown.value : total)}</T>
        </View>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        {data.slice(0, 6).map((d, i) => (
          <Pressable key={d.label} onPress={() => setSel(sel === i ? null : i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c.chart[i % c.chart.length] }} />
            <T v="small" style={{ flex: 1 }} numberOfLines={1}>
              {d.label}
            </T>
            <T v="small" color={c.muted}>
              {Math.round((d.value / total) * 100)}%
            </T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%`, height: 6, borderRadius: 3, backgroundColor: color ?? c.primary }} />
    </View>
  );
}
