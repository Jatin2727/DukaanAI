export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  faint: string;
  primary: string;
  accent: string;
  blue: string;
  success: string;
  warning: string;
  danger: string;
  successBg: string;
  warningBg: string;
  dangerBg: string;
  primaryBg: string;
  overlay: string;
  gradient: [string, string];
  gradientAlt: [string, string];
  heroGradient: [string, string, string];
  chart: string[];
};

export const dark: Palette = {
  bg: '#0A0F1F',
  surface: '#121A33',
  surface2: '#1A2446',
  border: '#24305A',
  text: '#EEF1FF',
  muted: '#9AA4C7',
  faint: '#5F6A92',
  primary: '#6366F1',
  accent: '#8B5CF6',
  blue: '#3B82F6',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  successBg: 'rgba(34,197,94,0.14)',
  warningBg: 'rgba(245,158,11,0.14)',
  dangerBg: 'rgba(239,68,68,0.14)',
  primaryBg: 'rgba(99,102,241,0.16)',
  overlay: 'rgba(5,8,20,0.7)',
  gradient: ['#6366F1', '#8B5CF6'],
  gradientAlt: ['#3B82F6', '#8B5CF6'],
  heroGradient: ['#1E1B4B', '#312E81', '#4C1D95'],
  chart: ['#818CF8', '#A78BFA', '#60A5FA', '#34D399', '#FBBF24', '#F472B6', '#94A3B8'],
};

export const light: Palette = {
  bg: '#F4F6FF',
  surface: '#FFFFFF',
  surface2: '#EEF1FB',
  border: '#E1E6F5',
  text: '#0F1530',
  muted: '#5B6488',
  faint: '#98A0BF',
  primary: '#4F46E5',
  accent: '#7C3AED',
  blue: '#2563EB',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  successBg: 'rgba(22,163,74,0.10)',
  warningBg: 'rgba(217,119,6,0.10)',
  dangerBg: 'rgba(220,38,38,0.10)',
  primaryBg: 'rgba(79,70,229,0.10)',
  overlay: 'rgba(15,21,48,0.45)',
  gradient: ['#4F46E5', '#7C3AED'],
  gradientAlt: ['#2563EB', '#7C3AED'],
  heroGradient: ['#312E81', '#4338CA', '#6D28D9'],
  chart: ['#6366F1', '#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#64748B'],
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const font = {
  h1: { fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.5 },
  h2: { fontSize: 22, fontWeight: '800' as const, letterSpacing: -0.3 },
  h3: { fontSize: 17, fontWeight: '700' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  small: { fontSize: 13, fontWeight: '500' as const },
  tiny: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.4 },
};
