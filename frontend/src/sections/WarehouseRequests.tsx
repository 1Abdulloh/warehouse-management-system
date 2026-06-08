import { useState, useEffect } from 'react';
import { storeRequestApi, employeeApi, vehicleApi, deliveryApi, orgApi, productApi } from '../api';
import { Employee, Vehicle, Organization, Product } from '../types';
import Modal from '../components/Modal';

interface StoreRequest {
  id: number;
  store_id: number;
  items: Array<{ product_id: number; quantity: number; name?: string }>;
  status: string;
  warehouse_response?: string;
  created_at: string;
}

const isLoader = (e: Employee) => e.role === 'loader' || e.role_name?.includes('Грузчик');
const isDriver = (e: Employee) => e.role === 'driver' || e.role_name?.includes('Водитель');
const isActive = (e: Employee) => e.is_active && !e.is_blocked;

export default function WarehouseRequests() {
  const [requests, setRequests] = useState<StoreRequest[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [stores, setStores] = useState<Organization[]>([]);
  const [showFulfill, setShowFulfill] = useState(false);
  const [showRespond, setShowRespond] = useState(false);
  const [selectedReq, setSelectedReq] = useState<StoreRequest | null>(null);
  const [respondComment, setRespondComment] = useState('');
  const [fulfillForm, setFulfillForm] = useState({ loader_id: 0, driver_id: 0, vehicle_id: 0, warehouse_comment: '' });
  const [fulfillError, setFulfillError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const [r, e, v, o, p] = await Promise.all([
      storeRequestApi.list(), employeeApi.list(), vehicleApi.list(), orgApi.list(), productApi.list(),
    ]);
    setRequests(r.data);
    setEmployees(e.data);
    setVehicles(v.data);
    setProducts(p.data);
    setStores(o.data.filter((s: Organization) => s.org_type === 'store'));
  };

  const getStoreName = (id: number) => stores.find((s) => s.id === id)?.name || `Магазин #${id}`;
  const getProduct = (id: number) => products.find((p) => p.id === id);

  const loaders = employees.filter((e) => isLoader(e) && isActive(e));
  const drivers = employees.filter((e) => isDriver(e) && isActive(e));
  const availableVehicles = vehicles.filter((v) => v.status === 'available');

  const openRespond = (req: StoreRequest) => {
    setSelectedReq(req);
    setRespondComment('');
    setShowRespond(true);
  };

  const openFulfill = (req: StoreRequest) => {
    setSelectedReq(req);
    setFulfillError('');
    setFulfillForm({
      loader_id: loaders[0]?.id || 0,
      driver_id: drivers[0]?.id || 0,
      vehicle_id: availableVehicles[0]?.id || 0,
      warehouse_comment: '',
    });
    setShowFulfill(true);
  };

  const submitRespond = async () => {
    if (!selectedReq) return;
    await storeRequestApi.respond(selectedReq.id, { comment: respondComment, status: 'processed' });
    setShowRespond(false);
    setMsg('Ответ отправлен руководителю магазина');
    load();
  };

  const validateBeforeFulfill = (): string | null => {
    if (loaders.length === 0) {
      return 'Нет свободных грузчиков. Добавьте сотрудников с ролью «Грузчик» в разделе Сотрудники.';
    }
    if (drivers.length === 0) {
      return 'Нет свободных водителей. Добавьте сотрудников с ролью «Водитель» в разделе Сотрудники.';
    }
    if (availableVehicles.length === 0) {
      return 'Нет свободных машин. Добавьте транспорт в Автопарк или дождитесь возвращения машины.';
    }
    if (!fulfillForm.loader_id || !fulfillForm.driver_id || !fulfillForm.vehicle_id) {
      return 'Выберите грузчика, водителя и автомобиль.';
    }
    return null;
  };

  const submitFulfill = async () => {
    if (!selectedReq) return;
    const localErr = validateBeforeFulfill();
    if (localErr) {
      setFulfillError(localErr);
      return;
    }
    setFulfillError('');
    try {
      if (selectedReq.items?.length) {
        const rec = await deliveryApi.recommend(selectedReq.items);
        const best = rec.data.best_vehicle;
        const selected = rec.data.recommendations?.find(
          (r: { vehicle_id: number; fits: boolean }) => r.vehicle_id === fulfillForm.vehicle_id
        );
        if (!best) {
          setFulfillError(
            `Ни одна свободная машина не вмещает заказ (вес ~${rec.data.total_weight?.toFixed(1)} кг). ` +
            'Уменьшите количество товара в заявке или добавьте машину побольше.'
          );
          return;
        }
        if (selected && !selected.fits) {
          setFulfillError(selected.message || 'Выбранная машина слишком мала для этого заказа.');
          return;
        }
      }
      await storeRequestApi.fulfill(selectedReq.id, fulfillForm);
      setShowFulfill(false);
      setMsg(`Заказ #${selectedReq.id} принят. Назначены грузчик и водитель.`);
      load();
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setFulfillError(typeof detail === 'string' ? detail : 'Не удалось создать доставку');
    }
  };

  const renderItemsTable = (items: StoreRequest['items']) => {
    if (!items?.length) return null;
    return (
      <div className="table-wrap" style={{ marginTop: 10 }}>
        <table className="table" style={{ fontSize: 13 }}>
          <thead>
            <tr>
              <th>Наименование</th>
              <th>Зона</th>
              <th>На складе</th>
              <th>Заказано</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const p = getProduct(it.product_id);
              return (
                <tr key={i}>
                  <td>{p?.name || `Товар #${it.product_id}`}</td>
                  <td>{p?.storage_zone || '—'}</td>
                  <td>{p != null ? `${p.quantity} ${p.unit}` : '—'}</td>
                  <td><strong>{it.quantity} {p?.unit || 'шт.'}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const inDelivery = requests.filter((r) => r.status === 'in_delivery' || r.status === 'processed');

  return (
    <div>
      <div className="section-header">
        <h2>Заявки от магазинов</h2>
      </div>

      {msg && <div className="alert alert-success" style={{ marginBottom: 16 }}>{msg}</div>}

      <h3 style={{ marginBottom: 12 }}>Новые заявки ({pending.length})</h3>
      {pending.length === 0 ? (
        <div className="card empty-state" style={{ marginBottom: 24 }}>Нет новых заявок</div>
      ) : (
        pending.map((req) => (
          <div key={req.id} className="card" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <strong>Заявка #{req.id}</strong> — {getStoreName(req.store_id)}
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {new Date(req.created_at).toLocaleString('ru-RU')} | Позиций: {req.items?.length || 0}
                </div>
                {renderItemsTable(req.items)}
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button className="btn-outline" onClick={() => openRespond(req)}>Ответить</button>
                <button className="btn-primary" onClick={() => openFulfill(req)}>Принять и назначить</button>
              </div>
            </div>
          </div>
        ))
      )}

      <h3 style={{ marginBottom: 12, marginTop: 24 }}>В обработке ({inDelivery.length})</h3>
      {inDelivery.map((req) => (
        <div key={req.id} className="card" style={{ marginBottom: 8, padding: 12, fontSize: 14 }}>
          <strong>#{req.id}</strong> {getStoreName(req.store_id)} — <span className="badge badge-info">{req.status}</span>
          {req.warehouse_response && <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>{req.warehouse_response}</div>}
          {renderItemsTable(req.items)}
        </div>
      ))}

      {showRespond && selectedReq && (
        <Modal title={`Ответ на заявку #${selectedReq.id}`} onClose={() => setShowRespond(false)}>
          <div className="form-group">
            <label>Комментарий для магазина</label>
            <textarea value={respondComment} onChange={(e) => setRespondComment(e.target.value)} rows={4} />
          </div>
          <button className="btn-primary" onClick={submitRespond}>Отправить ответ</button>
        </Modal>
      )}

      {showFulfill && selectedReq && (
        <Modal title={`Принять заявку #${selectedReq.id}`} onClose={() => setShowFulfill(false)} wide>
          {fulfillError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{fulfillError}</div>}

          <p style={{ marginBottom: 12, color: 'var(--text-secondary)' }}>
            Назначьте грузчика, водителя и машину для доставки в {getStoreName(selectedReq.store_id)}
          </p>

          {renderItemsTable(selectedReq.items)}

          <div className="form-group" style={{ marginTop: 16 }}>
            <label>Грузчик *</label>
            <select value={fulfillForm.loader_id} onChange={(e) => setFulfillForm({ ...fulfillForm, loader_id: +e.target.value })}>
              {loaders.length === 0 && <option value={0}>— Нет свободных грузчиков —</option>}
              {loaders.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Водитель *</label>
            <select value={fulfillForm.driver_id} onChange={(e) => setFulfillForm({ ...fulfillForm, driver_id: +e.target.value })}>
              {drivers.length === 0 && <option value={0}>— Нет свободных водителей —</option>}
              {drivers.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Автомобиль * (только свободные)</label>
            <select value={fulfillForm.vehicle_id} onChange={(e) => setFulfillForm({ ...fulfillForm, vehicle_id: +e.target.value })}>
              {availableVehicles.length === 0 && <option value={0}>— Нет свободных машин —</option>}
              {availableVehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.name} ({v.load_capacity_kg} кг{v.volume_m3 ? `, ${v.volume_m3} м³` : ''})</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Комментарий</label>
            <textarea value={fulfillForm.warehouse_comment} onChange={(e) => setFulfillForm({ ...fulfillForm, warehouse_comment: e.target.value })} rows={2} />
          </div>
          <button className="btn-success" onClick={submitFulfill}>
            Подтвердить и создать доставку
          </button>
        </Modal>
      )}
    </div>
  );
}
