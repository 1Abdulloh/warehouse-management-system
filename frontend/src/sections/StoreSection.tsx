import { useState, useEffect } from 'react';
import { orgApi, storeRequestApi, saleApi, damageApi, productApi } from '../api';
import { Organization, Product } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';
import { X } from 'lucide-react';

export default function StoreSection() {
  const [stores, setStores] = useState<Organization[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedStore, setSelectedStore] = useState<number>(0);
  const [todayStats, setTodayStats] = useState({ count: 0, total: 0 });
  const [showRequest, setShowRequest] = useState(false);
  const [showDamage, setShowDamage] = useState(false);
  const [requestItems, setRequestItems] = useState<Array<{ product_id: number; quantity: number }>>([]);
  const [damageForm, setDamageForm] = useState({ product_id: 0, quantity: 1, comment: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const { user } = useApp();

  useEffect(() => { load(); }, []);

  const load = async () => {
    const [o, p] = await Promise.all([orgApi.list(), productApi.list()]);
    const storeList = o.data.filter((s: Organization) => s.org_type === 'store');
    setStores(storeList);
    setProducts(p.data);
    if (storeList.length && !selectedStore) {
      setSelectedStore(storeList[0].id);
      loadStats(storeList[0].id);
    }
  };

  const loadStats = async (storeId: number) => {
    try {
      const res = await saleApi.today(storeId);
      setTodayStats(res.data);
    } catch { /* ignore */ }
  };

  const submitRequest = async () => {
    if (!requestItems.length) {
      setError('Добавьте хотя бы один товар');
      return;
    }
    const invalid = requestItems.some((it) => it.quantity < 1);
    if (invalid) {
      setError('Количество каждого товара должно быть не менее 1');
      return;
    }
    try {
      await storeRequestApi.create({ store_id: selectedStore, items: requestItems });
      setShowRequest(false);
      setRequestItems([]);
      setMsg('Заявка отправлена руководителю склада. Проверьте Dashboard → Сообщения.');
      setError('');
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail || 'Ошибка отправки заявки');
    }
  };

  const openDamage = () => {
    setDamageForm({ product_id: products[0]?.id || 0, quantity: 1, comment: '' });
    setError('');
    setShowDamage(true);
  };

  const submitDamage = async () => {
    if (!damageForm.product_id) {
      setError('Выберите товар');
      return;
    }
    if (damageForm.quantity <= 0) {
      setError('Укажите количество больше 0');
      return;
    }
    try {
      await damageApi.create({ ...damageForm, store_id: selectedStore });
      setShowDamage(false);
      setMsg('Сообщение о браке отправлено. Проверьте Dashboard → Сообщения.');
      setError('');
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail || 'Ошибка отправки');
    }
  };

  const addRequestItem = () => {
    setRequestItems([...requestItems, { product_id: products[0]?.id || 0, quantity: 1 }]);
  };

  const orderAllProducts = () => {
    setRequestItems(products.map((p) => ({ product_id: p.id, quantity: 1 })));
    setError('');
  };

  const removeRequestItem = (index: number) => {
    setRequestItems(requestItems.filter((_, i) => i !== index));
  };

  const getProductName = (id: number) => products.find((p) => p.id === id)?.name || `#${id}`;

  return (
    <div>
      <div className="section-header">
        <h2>Магазин</h2>
        <select value={selectedStore} onChange={(e) => { setSelectedStore(+e.target.value); loadStats(+e.target.value); }} style={{ width: 200 }}>
          {stores.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.store_id})</option>)}
        </select>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {error && !showDamage && !showRequest && <div className="alert alert-error">{error}</div>}

      <div className="store-stats-grid">
        <div className="card">
          <h4>Продажи сегодня</h4>
          <div className="stat-big">{todayStats.count}</div>
          <div style={{ color: 'var(--text-secondary)' }}>На сумму {todayStats.total.toLocaleString()} ₽</div>
        </div>
        <div className="card">
          <h4>Заявка на склад</h4>
          <p className="card-desc">Отправить заявку руководителю склада</p>
          <button className="btn-primary" onClick={() => { setShowRequest(true); setRequestItems([]); setError(''); }}>Создать заявку</button>
        </div>
        <div className="card">
          <h4>Брак / Порча</h4>
          <p className="card-desc">Сообщить руководству о браке</p>
          <button className="btn-danger" onClick={openDamage}>Сообщить о браке</button>
        </div>
      </div>

      {showRequest && (
        <Modal title="Заявка на товары" onClose={() => setShowRequest(false)}>
          {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}

          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            <button className="btn-outline" type="button" onClick={orderAllProducts}>
              Заказать все товары (по 1)
            </button>
            <button className="btn-outline" type="button" onClick={addRequestItem}>+ Добавить товар</button>
          </div>

          {requestItems.length === 0 ? (
            <div className="empty-state" style={{ padding: 16, marginBottom: 12 }}>
              Нажмите «Заказать все товары» или «+ Добавить товар»
            </div>
          ) : (
            requestItems.map((item, i) => (
              <div key={i} className="request-item-row" style={{ marginBottom: 8 }}>
                <select
                  value={item.product_id}
                  onChange={(e) => {
                    const items = [...requestItems];
                    items[i].product_id = +e.target.value;
                    setRequestItems(items);
                  }}
                >
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) => {
                    const items = [...requestItems];
                    items[i].quantity = Math.max(1, +e.target.value || 1);
                    setRequestItems(items);
                  }}
                  style={{ width: 80 }}
                />
                <span style={{ fontSize: 13, color: 'var(--text-secondary)', flex: 1 }}>
                  {getProductName(item.product_id)}
                </span>
                <button
                  type="button"
                  className="btn-danger"
                  style={{ padding: '4px 8px' }}
                  onClick={() => removeRequestItem(i)}
                  title="Удалить"
                >
                  <X size={16} />
                </button>
              </div>
            ))
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button className="btn-primary" onClick={submitRequest} disabled={!requestItems.length}>Отправить</button>
            <button className="btn-outline" onClick={() => setShowRequest(false)}>Отмена</button>
          </div>
        </Modal>
      )}

      {showDamage && (
        <Modal title="Сообщение о браке" onClose={() => setShowDamage(false)}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label>Товар</label>
            <select value={damageForm.product_id} onChange={(e) => setDamageForm({ ...damageForm, product_id: +e.target.value })}>
              <option value={0}>— Выберите товар —</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Количество</label>
            <input type="number" min={1} value={damageForm.quantity} onChange={(e) => setDamageForm({ ...damageForm, quantity: +e.target.value })} />
          </div>
          <div className="form-group">
            <label>Комментарий</label>
            <textarea value={damageForm.comment} onChange={(e) => setDamageForm({ ...damageForm, comment: e.target.value })} rows={3} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary" onClick={submitDamage}>Отправить</button>
            <button className="btn-outline" onClick={() => setShowDamage(false)}>Отмена</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
