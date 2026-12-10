const SYMBOLS: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ' };

export function money(v: number, currency = 'INR', compact = false) {
  const sym = SYMBOLS[currency] ?? currency + ' ';
  if (compact && Math.abs(v) >= 1000) {
    if (currency === 'INR') {
      if (Math.abs(v) >= 1e7) return `${sym}${(v / 1e7).toFixed(2)}Cr`;
      if (Math.abs(v) >= 1e5) return `${sym}${(v / 1e5).toFixed(2)}L`;
    }
    if (Math.abs(v) >= 1e6) return `${sym}${(v / 1e6).toFixed(1)}M`;
    return `${sym}${(v / 1e3).toFixed(1)}K`;
  }
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return sym + v.toLocaleString(locale, { maximumFractionDigits: 0 });
  } catch {
    return sym + Math.round(v).toString();
  }
}

export function timeAgo(iso: string) {
  const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z');
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return d.toLocaleDateString();
}

export function shortDate(iso: string) {
  const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export const TOOL_LABELS: Record<string, string> = {
  get_sales_summary: 'Sales summary',
  get_inventory_status: 'Inventory status',
  get_low_stock_products: 'Low-stock scan',
  search_products: 'Product search',
  get_expenses: 'Expenses',
  generate_business_report: 'Business report data',
  create_purchase_order_draft: 'Purchase order draft',
  create_low_stock_alert: 'Low-stock alert',
  search_documents: 'Document search (RAG)',
};
