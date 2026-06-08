import { useState, useEffect } from 'react';
import { storeInventoryApi, saleApi, orgApi, customerApi, productApi } from '../api';
import { Organization } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';
import ReceiptView, { ReceiptData } from '../components/ReceiptView';
import Pagination, { paginate, totalPages, PAGE_SIZE } from '../components/Pagination';

interface StoreProduct {
  id: number;
  product_id: number;
  product_name: string;
  unit: string;
  price: number;
  qr_code?: string;
  quantity: number;
}

interface CartItem {
  product: StoreProduct;
  quantity: number;
}

interface Customer {
  id: number;
  full_name: string;
  phone: string;
}

export default function Sales() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stores, setStores] = useState<Organization[]>([]);
  const [selectedStore, setSelectedStore] = useState(0);
  const [search, setSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [productPage, setProductPage] = useState(1);
  const [error, setError] = useState('');
  const [showCustomerReg, setShowCustomerReg] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [customerForm, setCustomerForm] = useState({ full_name: '', phone: '', email: '', password: '123456' });
  const [selectedCustomerId, setSelectedCustomerId] = useState(0);
  const [isGuest, setIsGuest] = useState(false);
  const [isCredit, setIsCredit] = useState(false);
  const [paidAmount, setPaidAmount] = useState(0);
  const { user } = useApp();

  useEffect(() => {
    orgApi.list().then((o) => {
      const storeList = o.data.filter((s: Organization) => s.org_type === 'store');
      setStores(storeList);
      if (storeList.length) {
        setSelectedStore(storeList[0].id);
        loadStoreProducts(storeList[0].id);
      }
    });
    customerApi.list().then((r) => setCustomers(r.data)).catch(() => {});
  }, []);

  const loadStoreProducts = async (storeId: number) => {
    try {
      const res = await storeInventoryApi.list(storeId);
      setProducts(res.data);
    } catch {
      setProducts([]);
    }
  };

  const onStoreChange = (storeId: number) => {
    setSelectedStore(storeId);
    setCart([]);
    setProductPage(1);
    loadStoreProducts(storeId);
  };

  const filtered = products.filter((p) =>
    p.product_name.toLowerCase().includes(search.toLowerCase()) ||
    p.qr_code?.toLowerCase().includes(search.toLowerCase())
  );

  const pagedProducts = paginate(filtered, productPage);
  const productPages = totalPages(filtered.length);

  const scanQr = async () => {
    if (!qrInput || !selectedStore) return;
    try {
      const res = await productApi.byQr(qrInput, selectedStore);
      const p: StoreProduct = {
        id: res.data.id,
        product_id: res.data.id,
        product_name: res.data.name,
        unit: res.data.unit,
        price: res.data.price,
        qr_code: res.data.qr_code,
        quantity: res.data.store_quantity,
      };
      addToCart(p, 1);
      setQrInput('');
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Товар не найден в магазине');
    }
  };

  const addToCart = (product: StoreProduct, qty = 1) => {
    if (product.quantity <= 0) {
      setError('Этого товара нет в магазине. Дождитесь доставки со склада.');
      return;
    }
    const existing = cart.find((c) => c.product.product_id === product.product_id);
    const newQty = (existing?.quantity || 0) + qty;
    if (newQty > product.quantity) {
      setError(`Недостаточно товара. В магазине: ${product.quantity}`);
      return;
    }
    if (existing) {
      setCart(cart.map((c) => c.product.product_id === product.product_id ? { ...c, quantity: newQty } : c));
    } else {
      setCart([...cart, { product, quantity: qty }]);
    }
    setError('');
  };

  const updateCartQty = (productId: number, qty: number) => {
    const item = cart.find((c) => c.product.product_id === productId);
    if (!item) return;
    if (qty <= 0) {
      removeFromCart(productId);
      return;
    }
    if (qty > item.product.quantity) {
      setError(`Максимум в магазине: ${item.product.quantity}`);
      return;
    }
    setCart(cart.map((c) => c.product.product_id === productId ? { ...c, quantity: qty } : c));
    setError('');
  };

  const removeFromCart = (productId: number) => {
    setCart(cart.filter((c) => c.product.product_id !== productId));
  };

  const clearCart = () => setCart([]);

  const total = cart.reduce((sum, c) => sum + c.product.price * c.quantity, 0);

  const checkout = async () => {
    if (!cart.length || !selectedStore) return;
    setError('');
    try {
      const res = await saleApi.create({
        store_id: selectedStore,
        customer_id: isGuest ? null : (selectedCustomerId || null),
        is_guest_customer: isGuest,
        is_credit: isCredit && !isGuest && !!selectedCustomerId,
        paid_amount: isCredit ? paidAmount : total,
        items: cart.map((c) => ({
          product_id: c.product.product_id,
          quantity: c.quantity,
          price: c.product.price,
        })),
      });
      const data = res.data;
      setReceiptData({
        id: data.id,
        receipt_number: data.receipt_number,
        total_amount: data.total_amount,
        sale_date: data.sale_date,
        cashier_name: data.cashier_name || user?.full_name,
        customer_name: isGuest ? 'Гость (не зарегистрирован)' : (data.customer_name || '—'),
        is_guest_customer: isGuest,
        items: data.items,
      });
      setShowReceipt(true);
      setCart([]);
      loadStoreProducts(selectedStore);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Ошибка продажи');
    }
  };

  const registerCustomer = async () => {
    await customerApi.register({ ...customerForm, store_id: selectedStore });
    setShowCustomerReg(false);
    setCustomerForm({ full_name: '', phone: '', email: '', password: '123456' });
    const res = await customerApi.list();
    setCustomers(res.data);
    setIsGuest(false);
    if (res.data.length) setSelectedCustomerId(res.data[res.data.length - 1].id);
  };

  return (
    <div>
      <div className="section-header">
        <h2>Продажи (Касса)</h2>
        <div className="header-actions">
          <select value={selectedStore} onChange={(e) => onStoreChange(+e.target.value)} style={{ width: 180 }}>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button className="btn-outline" onClick={() => setShowCustomerReg(true)}>Регистрация клиента</button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {products.length === 0 && (
        <div className="alert alert-info">В магазине пока нет товаров. Дождитесь доставки со склада.</div>
      )}

      <div className="sales-grid">
        <div>
          <div className="sales-search-row">
            <input placeholder="Поиск товара..." value={search} onChange={(e) => { setSearch(e.target.value); setProductPage(1); }} />
            <input placeholder="QR-код" value={qrInput} onChange={(e) => setQrInput(e.target.value)} />
            <button className="btn-primary" onClick={scanQr}>Сканировать</button>
          </div>

          <div className="card product-list-card">
            {pagedProducts.map((p) => (
              <div key={p.product_id} className="product-list-item">
                <div>
                  <strong>{p.product_name}</strong>
                  <div className="product-meta">{p.price} ₽ / {p.unit} | В магазине: {p.quantity}</div>
                </div>
                <div className="product-add-row">
                  <input
                    type="number"
                    min={1}
                    max={p.quantity}
                    defaultValue={1}
                    className="qty-input"
                    id={`qty-${p.product_id}`}
                  />
                  <button
                    className="btn-primary"
                    onClick={() => {
                      const el = document.getElementById(`qty-${p.product_id}`) as HTMLInputElement;
                      addToCart(p, Math.max(1, +el.value || 1));
                    }}
                    disabled={p.quantity <= 0}
                  >
                    В корзину
                  </button>
                </div>
              </div>
            ))}
            <Pagination
              page={productPage}
              totalPages={productPages}
              total={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setProductPage}
            />
          </div>
        </div>

        <div className="card cart-card">
          <h3>Текущий чек</h3>

          <div className="cart-customer-row">
            <label className="checkbox-label">
              <input type="checkbox" checked={isGuest} onChange={(e) => { setIsGuest(e.target.checked); if (e.target.checked) setSelectedCustomerId(0); }} />
              Клиент не зарегистрирован
            </label>
            {!isGuest && (
              <select value={selectedCustomerId} onChange={(e) => setSelectedCustomerId(+e.target.value)}>
                <option value={0}>— Без клиента —</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.phone})</option>)}
              </select>
            )}
            {!isGuest && selectedCustomerId > 0 && (
              <div style={{ marginTop: 8, width: '100%' }}>
                <label className="checkbox-label">
                  <input type="checkbox" checked={isCredit} onChange={(e) => { setIsCredit(e.target.checked); if (!e.target.checked) setPaidAmount(0); else setPaidAmount(total); }} />
                  Покупка в долг
                </label>
                {isCredit && (
                  <div className="form-group" style={{ marginTop: 8 }}>
                    <label>Оплачено сейчас (₽)</label>
                    <input type="number" min={0} max={total} value={paidAmount || ''} onChange={(e) => setPaidAmount(+e.target.value)} />
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      В долг: {(total - (paidAmount || 0)).toLocaleString()} ₽
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="empty-state" style={{ padding: 20 }}>Корзина пуста</div>
          ) : (
            <>
              {cart.map((c) => (
                <div key={c.product.product_id} className="cart-item">
                  <div className="cart-item-info">
                    <span>{c.product.product_name}</span>
                    <span className="cart-item-price">{(c.product.price * c.quantity).toLocaleString()} ₽</span>
                  </div>
                  <div className="cart-item-controls">
                    <input
                      type="number"
                      min={1}
                      max={c.product.quantity}
                      value={c.quantity}
                      onChange={(e) => updateCartQty(c.product.product_id, +e.target.value)}
                      className="qty-input"
                    />
                    <span className="cart-unit">{c.product.unit}</span>
                    <button className="btn-danger cart-remove" onClick={() => removeFromCart(c.product.product_id)}>✕</button>
                  </div>
                </div>
              ))}
              <div className="cart-total">
                <span>Итого:</span>
                <span>{total.toLocaleString()} ₽</span>
              </div>
              <div className="cart-actions">
                <button className="btn-outline" onClick={clearCart}>Очистить</button>
                <button className="btn-success" onClick={checkout}>Оформить продажу</button>
              </div>
            </>
          )}
        </div>
      </div>

      {showCustomerReg && (
        <Modal title="Регистрация клиента" onClose={() => setShowCustomerReg(false)}>
          <div className="form-group">
            <label>ФИО</label>
            <input value={customerForm.full_name} onChange={(e) => setCustomerForm({ ...customerForm, full_name: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Телефон</label>
            <input value={customerForm.phone} onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Email (для электронных чеков)</label>
            <input value={customerForm.email} onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Пароль для входа на сайт</label>
            <input type="password" value={customerForm.password} onChange={(e) => setCustomerForm({ ...customerForm, password: e.target.value })} />
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Логин для входа — номер телефона. Клиент сможет зайти на сайт и оставить заявку на товар.
          </p>
          <button className="btn-primary" onClick={registerCustomer}>Зарегистрировать</button>
        </Modal>
      )}

      {showReceipt && receiptData && (
        <Modal title="Товарный чек" onClose={() => setShowReceipt(false)} wide>
          <ReceiptView receipt={receiptData} />
          <button className="btn-primary" style={{ marginTop: 16, width: '100%' }} onClick={() => setShowReceipt(false)}>
            Закрыть
          </button>
        </Modal>
      )}
    </div>
  );
}
