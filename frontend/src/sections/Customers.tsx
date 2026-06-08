import { useState, useEffect } from 'react';
import { customerApi, orgApi } from '../api';
import { Organization } from '../types';

interface Customer {
  id: number;
  full_name: string;
  phone: string;
  email?: string;
  store_id?: number;
  registered_at?: string;
}

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stores, setStores] = useState<Organization[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const [c, o] = await Promise.all([customerApi.list(), orgApi.list()]);
    setCustomers(c.data);
    setStores(o.data.filter((s: Organization) => s.org_type === 'store'));
  };

  const getStoreName = (id?: number) => stores.find((s) => s.id === id)?.name || '—';

  const filtered = customers.filter((c) =>
    c.full_name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone.includes(search) ||
    (c.email || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="section-header">
        <h2>Постоянные клиенты</h2>
        <input
          placeholder="Поиск по имени, телефону, email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 320 }}
        />
      </div>

      <div className="card">
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
          Зарегистрированные клиенты. Регистрация — в разделе «Продажи».
          Клиенты могут войти на сайт (вкладка «Покупатель») по номеру телефона и паролю.
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>№</th>
                <th>ФИО</th>
                <th>Телефон</th>
                <th>Email</th>
                <th>Магазин</th>
                <th>Дата регистрации</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.full_name}</td>
                  <td>{c.phone}</td>
                  <td>{c.email || '—'}</td>
                  <td>{getStoreName(c.store_id)}</td>
                  <td>{c.registered_at ? new Date(c.registered_at).toLocaleDateString('ru-RU') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <div className="empty-state">Клиентов не найдено</div>}
      </div>
    </div>
  );
}
