export type Business = {
  id: string;
  name: string;
  type: string;
  currency: string;
  phone?: string | null;
  city?: string | null;
  is_demo: boolean;
  created_at: string;
};
export type User = { id: string; email: string; owner_name: string; is_demo: boolean };
export type Session = { access_token: string; user: User; business: Business };

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  purchase_price: number;
  selling_price: number;
  quantity: number;
  min_stock: number;
  unit: string;
  supplier?: string | null;
  supplier_phone?: string | null;
  description?: string | null;
  image?: string | null;
  stock_status: StockStatus;
  margin_pct: number;
  sample?: boolean;
};

export type LineItem = { product_id: string; name: string; quantity: number; unit_price: number; category?: string };
export type Transaction = {
  id: string;
  type: 'sale' | 'purchase';
  total: number;
  payment_method: string;
  customer?: string | null;
  created_at: string;
  items: LineItem[];
};

export type TopProduct = { name: string; quantity: number; revenue: number };
export type DashboardSummary = {
  total_sales: number;
  today_revenue: number;
  today_orders: number;
  monthly_revenue: number;
  monthly_orders: number;
  monthly_gross_profit: number;
  monthly_expenses: number;
  net_profit: number;
  total_products: number;
  low_stock_count: number;
  out_of_stock_count: number;
  stock_value: number;
  top_products: TopProduct[];
  recent_transactions: Transaction[];
  currency: string;
  is_sample_data: boolean;
};
export type Analytics = {
  daily_revenue: { date: string; revenue: number; orders: number }[];
  monthly: { month: string; revenue: number; expenses: number }[];
  category_sales: { category: string; revenue: number }[];
  expenses_by_category: Record<string, number>;
  top_products: TopProduct[];
};

export type ToolStep = {
  index: number;
  tool: string;
  args: Record<string, unknown>;
  status: 'success' | 'error';
  summary: string;
  duration_ms: number;
};
export type ChatMessage = { role: 'user' | 'model'; text: string; tools_used?: string[]; error?: boolean; steps?: ToolStep[] };

export type PurchaseOrder = {
  id: string;
  po_number: string;
  supplier: string;
  items: { product_id: string; name: string; sku: string; quantity: number; unit_cost: number; line_total: number }[];
  total: number;
  currency: string;
  notes?: string | null;
  status: 'pending_approval' | 'approved' | 'rejected';
  task_id?: string;
  created_at: string;
};
export type AgentTask = {
  id: string;
  goal: string;
  status: 'running' | 'awaiting_approval' | 'completed' | 'failed';
  states: { state: string; at: string }[];
  steps: ToolStep[];
  result?: string | null;
  error?: string | null;
  purchase_orders: PurchaseOrder[];
  created_at: string;
};

export type Doc = {
  id: string;
  filename: string;
  file_type: string;
  size_bytes: number;
  status: 'processing' | 'indexed' | 'failed';
  error?: string | null;
  chunk_count: number;
  uploaded_at: string;
};
export type RagSource = { label: string; document_name: string; reference: string; score: number; excerpt: string };
