/** Minimal Markdown renderer for AI output: headings, bullets, numbered lists, **bold**, `code`. */
import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

function inline(text: string, color: string, accent: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[S\d+\])/g).filter(Boolean);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <Text key={i} style={{ fontWeight: '800', color }}>{p.slice(2, -2)}</Text>;
    if (p.startsWith('`') && p.endsWith('`')) return <Text key={i} style={{ fontFamily: 'monospace', color: accent }}>{p.slice(1, -1)}</Text>;
    if (/^\[S\d+\]$/.test(p)) return <Text key={i} style={{ color: accent, fontWeight: '700', fontSize: 12 }}>{p}</Text>;
    return <Text key={i}>{p.replace(/\*([^*]+)\*/g, '$1')}</Text>;
  });
}

export function Markdown({ text, color }: { text: string; color?: string }) {
  const { c } = useTheme();
  const fg = color ?? c.text;
  const lines = text.replace(/\r/g, '').split('\n');
  return (
    <View style={{ gap: 4 }}>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
        const h = line.match(/^(#{1,4})\s+(.*)$/);
        if (h)
          return (
            <Text key={i} style={{ color: fg, fontWeight: '800', fontSize: h[1].length <= 2 ? 17 : 15, marginTop: 6 }}>
              {inline(h[2], fg, c.primary)}
            </Text>
          );
        const b = line.match(/^\s*[-*•]\s+(.*)$/);
        if (b)
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: line.search(/\S/) > 1 ? 14 : 0 }}>
              <Text style={{ color: c.primary, fontSize: 15, lineHeight: 22 }}>•</Text>
              <Text style={{ color: fg, fontSize: 15, lineHeight: 22, flex: 1 }}>{inline(b[1], fg, c.primary)}</Text>
            </View>
          );
        const n = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (n)
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ color: c.primary, fontSize: 15, lineHeight: 22, fontWeight: '700' }}>{n[1]}.</Text>
              <Text style={{ color: fg, fontSize: 15, lineHeight: 22, flex: 1 }}>{inline(n[2], fg, c.primary)}</Text>
            </View>
          );
        return (
          <Text key={i} style={{ color: fg, fontSize: 15, lineHeight: 22 }}>
            {inline(line, fg, c.primary)}
          </Text>
        );
      })}
    </View>
  );
}
