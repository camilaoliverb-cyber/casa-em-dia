export type Household = { id: string; name: string };
export type Member = { household_id: string; user_id: string; display_name: string; email: string; notify_push?: boolean; notify_email?: boolean };
export type Invite = { email: string; household_id: string; display_name: string };
export type Category = { id: string; name: string; color: string; sort: number; archived: boolean };
export type Card = {
  id: string;
  name: string;
  holder_user_id: string | null;
  closing_day: number | null;
  due_day: number | null;
  /** Meses entre o fechamento e o vencimento (0 = mesmo mês). Vazio = deduzido pelos dias. */
  due_offset?: number | null;
  credit_limit: number | null;
  color: string;
  archived: boolean;
};
export type Method = 'card' | 'pix' | 'cash' | 'debit' | 'boleto';
export type Purchase = {
  id: string;
  description: string;
  amount: number;
  purchase_date: string;
  category_id: string | null;
  method: Method;
  card_id: string | null;
  installments_count: number;
  first_due_date?: string | null;
  /** Pix/dinheiro para pagar depois (aparece como conta a pagar) */
  pay_later?: boolean;
  bought_by: string | null;
  scope: 'casa' | 'pessoal';
  notes: string | null;
  created_by: string | null;
  created_at: string;
};
export type Installment = {
  id: string;
  purchase_id: string;
  number: number;
  amount: number;
  due_date: string;
  card_id: string | null;
  paid_at: string | null;
};
export type StatementPayment = {
  id: string;
  card_id: string;
  due_date: string;
  paid_at: string;
  paid_by: string | null;
  amount: number | null;
};
export type RecurringBill = {
  id: string;
  name: string;
  category_id: string | null;
  due_day: number;
  expected_amount: number;
  active: boolean;
  start_month: string;
};
export type Bill = {
  id: string;
  recurring_bill_id: string | null;
  description: string;
  category_id: string | null;
  due_date: string;
  amount: number;
  paid_at: string | null;
  paid_by: string | null;
  skipped: boolean;
  created_by: string | null;
  source?: string | null;
};
export type ShoppingItem = { id: string; name: string; quantity: string | null; qty: number; unit_price: number | null; checked: boolean; created_by: string | null; created_at: string };

export const METHOD_LABEL: Record<Method, string> = {
  card: 'Cartão',
  pix: 'Pix',
  cash: 'Dinheiro',
  debit: 'Débito',
  boleto: 'Boleto / carnê',
};
