import { useState, useEffect } from 'react';
import { customerOrderApi, orgApi } from '../api';
import { Organization } from '../types';

interface Order {
  id: number;
  customer_name: string;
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

export default function CustomerOrderRequests() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stores, setStores] = useState<Organization[]>([]);
  const [selectedStore, setSelectedStore] = useState(0);

  useEffect(() => { loadStores(); }, []);

  const loadStores = async () => {
    const o = await orgApi.list();
    const storeList = o.data.filter((s: Organization) => s.org_type === 'store');
    setStores(storeList);
    if (storeList.length) {
      setSelectedStore(storeList[0].id);
      loadOrders(storeList[0].id);
    }
  };

  const loadOrders = async (storeId: number) => {
    const res = await customerOrderApi.list(storeId);
    setOrders(res.data);
  };

  const updateStatus = async (id: number, status: string) => {
    await customerOrderApi.updateStatus(id, status);
    loadOrders(selectedStore);
  };

  return (
    <div>
      <div className="section-header">
        <h2>Заявки клиентов</h2>
        <select value={selectedStore} onChange={(e) => { setSelectedStore(+e.target.value); loadOrders(+e.target.value); }} style={{ width: 180 }}>
          {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      <div className="card">
        {orders.length === 0 ? (
          <div className="empty-state">Заявок пока нет</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>№</th><th>Клиент</th><th>Дата</th><th>Товары</th><th>Статус</th><th>Действия</th></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.id}</td>
                    <td>{o.customer_name}</td>
                    <td>{new Date(o.order_date).toLocaleDateString('ru-RU')}</td>
                    <td>{o.items.map((i) => `${i.product_name} ×${i.quantity}`).join(', ')}</td>
                    <td><span className="badge badge-info">{STATUS_LABELS[o.status] || o.status}</span></td>
                    <td>
                      {o.status === 'pending' && (
                        <>
                          <button className="btn-outline" onClick={() => updateStatus(o.id, 'confirmed')}>Подтвердить</button>{' '}
                          <button className="btn-outline" onClick={() => updateStatus(o.id, 'cancelled')}>Отменить</button>
                        </>
                      )}
                      {o.status === 'confirmed' && (
                        <button className="btn-primary" onClick={() => updateStatus(o.id, 'completed')}>Выполнено</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
