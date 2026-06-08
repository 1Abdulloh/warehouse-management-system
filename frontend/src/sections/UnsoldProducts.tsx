import { useState, useEffect } from 'react';
import { unsoldApi } from '../api';

interface Alert {
  id: number;
  store_name: string;
  product_name: string;
  days_unsold: number;
  quantity: number;
  status: string;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  markdown: 'Уценка (−20%)',
  remove: 'Списать',
  ok: 'Всё в порядке',
};

export default function UnsoldProducts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const res = await unsoldApi.list();
    setAlerts(res.data);
  };

  const resolve = async (id: number, action: string) => {
    await unsoldApi.resolve(id, action);
    setMsg(`Решение принято: ${ACTION_LABELS[action]}`);
    load();
  };

  return (
    <div>
      <div className="section-header">
        <h2>Непродаваемые товары</h2>
        <button className="btn-outline" onClick={load}>Обновить</button>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="card">
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
          Товары, которые не продавались 2+ дня. Выберите решение для каждого.
        </p>
        {alerts.length === 0 ? (
          <div className="empty-state">Нет товаров, требующих внимания</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Магазин</th><th>Товар</th><th>Остаток</th><th>Дней без продаж</th><th>Решение</th></tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td>{a.store_name}</td>
                    <td>{a.product_name}</td>
                    <td>{a.quantity}</td>
                    <td>{a.days_unsold}</td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn-outline" onClick={() => resolve(a.id, 'markdown')}>Уценка</button>
                      <button className="btn-outline" onClick={() => resolve(a.id, 'remove')}>Списать</button>
                      <button className="btn-primary" onClick={() => resolve(a.id, 'ok')}>Всё ОК</button>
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
