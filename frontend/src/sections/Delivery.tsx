import { useState, useEffect } from 'react';
import { deliveryApi, orgApi, vehicleApi } from '../api';
import { Delivery, Organization, Vehicle } from '../types';
import { useApp } from '../context/AppContext';

export default function DeliverySection() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [stores, setStores] = useState<Organization[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const { user } = useApp();

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const [d, o, v] = await Promise.all([deliveryApi.list(), orgApi.list(), vehicleApi.list()]);
      setDeliveries(d.data);
      setStores(o.data.filter((s: Organization) => s.org_type === 'store'));
      setVehicles(v.data);
    } catch {
      setError('Не удалось загрузить доставки');
    }
  };

  const visibleDeliveries = user?.role === 'driver'
    ? deliveries.filter((d) => d.driver_id === user.id)
    : user?.role === 'loader'
      ? deliveries.filter((d) => d.loader_id === user.id)
      : deliveries;

  const pending = visibleDeliveries.filter((d) => d.status === 'pending');
  const inTransit = visibleDeliveries.filter((d) => d.status === 'in_transit');
  const completed = visibleDeliveries.filter((d) => d.status === 'completed');

  const handleDepart = async (id: number) => {
    setError('');
    setMsg('');
    try {
      await deliveryApi.depart(id);
      setMsg('Груз принят. Доставьте товар и нажмите «Я доставил товар».');
      load();
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Не удалось принять груз');
    }
  };

  const handleComplete = async (id: number) => {
    setError('');
    setMsg('');
    try {
      await deliveryApi.complete(id);
      setMsg('Доставка завершена. Ожидайте новое назначение.');
      load();
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Не удалось завершить доставку');
    }
  };

  const handleReceive = async (id: number) => {
    setError('');
    try {
      await deliveryApi.receive(id);
      setMsg('Получение подтверждено. Товар добавлен в магазин.');
      load();
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Ошибка подтверждения');
    }
  };

  const getStoreName = (id?: number) => stores.find((s) => s.id === id)?.name || `#${id}`;
  const getVehicleName = (id?: number) => vehicles.find((v) => v.id === id)?.name || '—';

  const isMyDelivery = (d: Delivery) => {
    if (user?.role === 'driver') return d.driver_id === user.id;
    if (user?.role === 'loader') return d.loader_id === user.id;
    return true;
  };

  const DeliveryCard = ({ d }: { d: Delivery }) => (
    <div className="card" style={{ marginBottom: 8, padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <strong>Доставка #{d.id}</strong>
        <span className={`badge ${d.status === 'completed' ? 'badge-success' : d.status === 'in_transit' ? 'badge-warning' : 'badge-info'}`}>
          {d.status === 'pending' ? 'Ожидает' : d.status === 'in_transit' ? 'В пути' : 'Выполнена'}
        </span>
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
        → {getStoreName(d.to_org_id)} | {getVehicleName(d.vehicle_id)}
      </div>
      {d.items?.length > 0 && (
        <ul style={{ fontSize: 12, marginTop: 6, paddingLeft: 18 }}>
          {d.items.map((it, i) => (
            <li key={i}>{it.name || `Товар #${it.product_id}`} — {it.quantity} шт.</li>
          ))}
        </ul>
      )}
      {d.departure_time && <div style={{ fontSize: 12 }}>Отправление: {new Date(d.departure_time).toLocaleString('ru-RU')}</div>}
      {d.arrival_time && <div style={{ fontSize: 12 }}>Прибытие: {new Date(d.arrival_time).toLocaleString('ru-RU')}</div>}
      <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {d.status === 'pending' && user?.role === 'driver' && isMyDelivery(d) && (
          <button className="btn-primary" style={{ fontSize: 12, padding: '4px 12px' }} onClick={() => handleDepart(d.id)}>Принять груз</button>
        )}
        {d.status === 'in_transit' && user?.role === 'driver' && isMyDelivery(d) && (
          <button className="btn-success" style={{ fontSize: 12, padding: '4px 12px' }} onClick={() => handleComplete(d.id)}>Я доставил товар</button>
        )}
        {d.status === 'completed' && !d.store_received && ['store_manager', 'director', 'deputy_director'].includes(user?.role || '') && (
          <button className="btn-primary" style={{ fontSize: 12, padding: '4px 12px' }} onClick={() => handleReceive(d.id)}>Подтвердить получение</button>
        )}
      </div>
    </div>
  );

  return (
    <div>
      <div className="section-header"><h2>Доставка</h2></div>

      {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}
      {msg && <div className="alert alert-success" style={{ marginBottom: 12 }}>{msg}</div>}

      {user?.role === 'driver' && pending.length === 0 && inTransit.length === 0 && (
        <div className="card empty-state" style={{ marginBottom: 16, padding: 20 }}>
          У вас нет активных задач. Ожидайте назначения от руководителя склада.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        <div>
          <h3 style={{ marginBottom: 12 }}>Ожидают ({pending.length})</h3>
          {pending.map((d) => <DeliveryCard key={d.id} d={d} />)}
          {pending.length === 0 && <div className="empty-state" style={{ padding: 20 }}>Нет</div>}
        </div>
        <div>
          <h3 style={{ marginBottom: 12 }}>В пути ({inTransit.length})</h3>
          {inTransit.map((d) => <DeliveryCard key={d.id} d={d} />)}
          {inTransit.length === 0 && <div className="empty-state" style={{ padding: 20 }}>Нет</div>}
        </div>
        <div>
          <h3 style={{ marginBottom: 12 }}>Выполнены ({completed.length})</h3>
          {completed.map((d) => <DeliveryCard key={d.id} d={d} />)}
          {completed.length === 0 && <div className="empty-state" style={{ padding: 20 }}>Нет</div>}
        </div>
      </div>
    </div>
  );
}
