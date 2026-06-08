export interface ReceiptItem {
  product_id?: number;
  product_name?: string;
  quantity: number;
  price: number;
  unit?: string;
}

export interface ReceiptData {
  id?: number;
  receipt_number: string;
  display_number?: string;
  total_amount: number;
  sale_date?: string;
  time?: string;
  cashier_name?: string;
  customer_name?: string;
  is_guest_customer?: boolean;
  items: ReceiptItem[];
}

interface ReceiptViewProps {
  receipt: ReceiptData;
}

export default function ReceiptView({ receipt }: ReceiptViewProps) {
  const dateStr = receipt.sale_date || receipt.time;
  const formattedDate = dateStr ? new Date(dateStr).toLocaleString('ru-RU') : '—';

  return (
    <div className="receipt-view">
      <div className="receipt-header">
        <div className="receipt-number">
          {receipt.display_number || receipt.receipt_number}
        </div>
        <div className="receipt-meta">№ {receipt.receipt_number}</div>
        {receipt.id && <div className="receipt-meta">ID: {receipt.id}</div>}
        <div className="receipt-meta">{formattedDate}</div>
        {receipt.cashier_name && <div className="receipt-meta">Кассир: {receipt.cashier_name}</div>}
        {receipt.customer_name && (
          <div className="receipt-meta">
            Клиент: {receipt.customer_name}
            {receipt.is_guest_customer && <span className="badge badge-warning" style={{ marginLeft: 6 }}>Не зарегистрирован</span>}
          </div>
        )}
      </div>

      <table className="table receipt-table">
        <thead>
          <tr>
            <th>Товар</th>
            <th>Кол-во</th>
            <th>Цена</th>
            <th>Сумма</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, i) => (
            <tr key={i}>
              <td>{item.product_name || `Товар #${item.product_id}`}</td>
              <td>{item.quantity} {item.unit || 'шт'}</td>
              <td>{item.price} ₽</td>
              <td>{(item.price * item.quantity).toLocaleString()} ₽</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="receipt-total">
        <span>ИТОГО:</span>
        <span>{receipt.total_amount.toLocaleString()} ₽</span>
      </div>
    </div>
  );
}
