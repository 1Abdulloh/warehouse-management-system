import { useState, useEffect } from 'react';
import { customerOrderApi, storeInventoryApi } from '../api';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';

interface StoreProduct {
  product_id: number;
  product_name: string;
  unit: string;
  price: number;
  quantity: number;
}

interface CartItem {
  product: StoreProduct;
  quantity: number;
}

interface CustomerOrder {
  id: number;
  order_date: string;
  items: Array<{ product_name: string; quantity: number; price: number }>;
  comment?: string;
  status: string;
  created_at: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Ожидает',
  confirmed: 'Подтверждена',
  completed: 'Выполнена',
  cancelled: 'Отменена',
};

export default function CustomerOrders() {
  const { user } = useApp();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [orderDate, setOrderDate] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const storeId = user?.store_id;

  useEffect(() => {
    loadOrders();
    if (storeId) {
      storeInventoryApi.public(storeId).then((r) => setProducts(r.data)).catch(() => {});
    }
  }, [storeId]);

  const loadOrders = async () => {
    const res = await customerOrderApi.list();
    setOrders(res.data);
  };

  const addToCart = (product: StoreProduct) => {
    const existing = cart.find((c) => c.product.product_id === product.product_id);
    if (existing) {
      setCart(cart.map((c) =>
        c.product.product_id === product.product_id ? { ...c, quantity: c.quantity + 1 } : c
      ));
    } else {
      setCart([...cart, { product, quantity: 1 }]);
    }
  };

  const submitOrder = async () => {
    if (!orderDate || !cart.length) {
      setError('Выберите дату и добавьте товары');
      return;
    }
    setError('');
    try {
      await customerOrderApi.create({
        order_date: orderDate,
        items: cart.map((c) => ({
          product_id: c.product.product_id,
          product_name: c.product.product_name,
          quantity: c.quantity,
          price: c.product.price,
        })),
        comment,
      });
      setSuccess('Заявка отправлена!');
      setShowForm(false);
      setCart([]);
      setComment('');
      setOrderDate('');
      loadOrders();
    } catch {
      setError('Ошибка отправки заявки');
    }
  };

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDate = tomorrow.toISOString().split('T')[0];

  return (
    <div>
      <div className="section-header">
        <h2>Мои заявки</h2>
        <button className="btn-primary" onClick={() => setShowForm(true)}>Новая заявка</button>
      </div>

      {success && <div className="alert alert-success">{success}</div>}
      {error && !showForm && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {orders.length === 0 ? (
          <div className="empty-state">У вас пока нет заявок</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>№</th><th>Дата получения</th><th>Товары</th><th>Статус</th><th>Создана</th></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.id}</td>
                    <td>{new Date(o.order_date).toLocaleDateString('ru-RU')}</td>
                    <td>{o.items.map((i) => `${i.product_name} ×${i.quantity}`).join(', ')}</td>
                    <td><span className="badge badge-info">{STATUS_LABELS[o.status] || o.status}</span></td>
                    <td>{new Date(o.created_at).toLocaleDateString('ru-RU')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <Modal title="Новая заявка на товары" onClose={() => setShowForm(false)} wide>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label>Дата получения товара</label>
            <input type="date" value={orderDate} min={minDate} onChange={(e) => setOrderDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Комментарий (необязательно)</label>
            <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Пожелания..." />
          </div>

          <h4 style={{ margin: '16px 0 8px' }}>Выберите товары</h4>
          <div style={{ maxHeight: 200, overflow: 'auto', marginBottom: 12 }}>
            {products.map((p) => (
              <div key={p.product_id} className="product-list-item" style={{ padding: '8px 0' }}>
                <span>{p.product_name} — {p.price} ₽ / {p.unit}</span>
                <button className="btn-outline" onClick={() => addToCart(p)}>+</button>
              </div>
            ))}
          </div>

          {cart.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <strong>Корзина:</strong>
              {cart.map((c) => (
                <div key={c.product.product_id}>{c.product.product_name} × {c.quantity}</div>
              ))}
            </div>
          )}

          <button className="btn-primary" onClick={submitOrder} disabled={!cart.length || !orderDate}>
            Отправить заявку
          </button>
        </Modal>
      )}
    </div>
  );
}
