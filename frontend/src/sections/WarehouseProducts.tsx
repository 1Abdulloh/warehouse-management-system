import { useState, useEffect } from 'react';
import { productApi, categoryApi, orgApi } from '../api';
import { Product, Category, Organization } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';
import Pagination, { paginate, totalPages, PAGE_SIZE } from '../components/Pagination';

const emptyProductForm = () => ({
  name: '', category_id: 0, unit: 'шт', quantity: 0,
  width_cm: 0, depth_cm: 0, height_cm: 0, weight_kg: 0,
  expiry_from: '', expiry_to: '', storage_zone: '', needs_refrigeration: false, price: 0,
  extra_packaging: { count: 0, volume_m3: 0, weight_kg: 0 },
  extra_pallet: { count: 0, volume_m3: 0, weight_kg: 0 },
});

export default function WarehouseProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [filterCat, setFilterCat] = useState<number | ''>('');
  const [showModal, setShowModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [catForm, setCatForm] = useState({ name: '', parent_id: 0 });
  const [form, setForm] = useState(emptyProductForm());
  const [importMsg, setImportMsg] = useState('');
  const [page, setPage] = useState(1);
  const { user } = useApp();
  const isDirector = user?.role === 'director';

  const handleImportJson = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      const data = JSON.parse(text);
      const res = await productApi.importJson(data);
      setImportMsg(`Импортировано: ${res.data.created} из ${res.data.total}. Ошибок: ${res.data.errors?.length || 0}`);
      load();
    };
    input.click();
  };

  const handleExportJson = async () => {
    const res = await productApi.exportJson();
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'products_export.json';
    a.click();
  };

  useEffect(() => { load(); }, []);

  const load = async () => {
    const [p, c, o] = await Promise.all([productApi.list(), categoryApi.list(), orgApi.list()]);
    setProducts(p.data);
    setCategories(c.data);
    setOrgs(o.data);
  };

  const warehouse = orgs.find((o) => o.org_type === 'warehouse');
  const zones = warehouse?.zones || [];
  const rootCategories = categories.filter((c) => !c.parent_id);

  const filtered = filterCat
    ? products.filter((p) => p.category_id === filterCat || categories.some((c) => c.parent_id === filterCat && c.id === p.category_id))
    : products;
  const paged = paginate(filtered, page);
  const pages = totalPages(filtered.length);

  const openCreate = () => {
    setEditId(null);
    setShowExtra(false);
    setForm(emptyProductForm());
    setShowModal(true);
  };

  const openEdit = (p: Product) => {
    setEditId(p.id);
    setShowExtra(false);
    setForm({
      name: p.name, category_id: p.category_id || 0, unit: p.unit, quantity: p.quantity,
      width_cm: p.width_cm || 0, depth_cm: p.depth_cm || 0, height_cm: p.height_cm || 0,
      weight_kg: p.weight_kg || 0, expiry_from: p.expiry_from || '', expiry_to: p.expiry_to || '',
      storage_zone: p.storage_zone || '', needs_refrigeration: p.needs_refrigeration, price: p.price,
      extra_packaging: (p.extra_packaging || { count: 0, volume_m3: 0, weight_kg: 0 }) as { count: number; volume_m3: number; weight_kg: number },
      extra_pallet: (p.extra_pallet || { count: 0, volume_m3: 0, weight_kg: 0 }) as { count: number; volume_m3: number; weight_kg: number },
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    const payload = {
      ...form,
      category_id: form.category_id || null,
      expiry_from: form.expiry_from || null,
      expiry_to: form.expiry_to || null,
    };
    if (editId) await productApi.update(editId, payload);
    else await productApi.create(payload);
    setShowModal(false);
    load();
  };

  const handleDelete = async (p: Product) => {
    if (!confirm(`Удалить «${p.name}»?`)) return;
    await productApi.delete(p.id);
    load();
  };

  const handleCreateCategory = async () => {
    await categoryApi.create({ name: catForm.name, parent_id: catForm.parent_id || null });
    setShowCatModal(false);
    setCatForm({ name: '', parent_id: 0 });
    load();
  };

  const getCategoryName = (id?: number) => categories.find((c) => c.id === id)?.name || '—';

  return (
    <div>
      <div className="section-header">
        <h2>Склад — Товары</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-outline" onClick={() => setShowCatModal(true)}>+ Добавить раздел</button>
          <button className="btn-outline" onClick={handleImportJson}>Импорт JSON</button>
          <button className="btn-outline" onClick={handleExportJson}>Экспорт JSON</button>
          <button className="btn-primary" onClick={openCreate}>+ Добавить товар</button>
        </div>
      </div>

      {importMsg && <div className="alert alert-success" style={{ marginBottom: 12 }}>{importMsg}</div>}

      <div className="card" style={{ marginBottom: 16, padding: '12px 16px' }}>
        <strong>Категории: </strong>
        <button type="button" className="badge badge-info" style={{ cursor: 'pointer', margin: '0 4px', border: 'none', opacity: !filterCat ? 1 : 0.6 }} onClick={() => { setFilterCat(''); setPage(1); }}>Все</button>
        {rootCategories.map((c) => (
          <button key={c.id} type="button" className="badge badge-info" style={{ cursor: 'pointer', margin: '0 4px', border: 'none', opacity: filterCat === c.id ? 1 : 0.6 }} onClick={() => { setFilterCat(c.id); setPage(1); }}>{c.name}</button>
        ))}
      </div>

      <div className="card">
        <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Наименование</th><th>Категория</th><th>Ед.</th><th>На складе</th>
              <th>Зона</th><th>QR-код</th><th>Цена</th><th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{getCategoryName(p.category_id)}</td>
                <td>{p.unit}</td>
                <td>{p.quantity}</td>
                <td>{p.storage_zone || '—'}</td>
                <td><code style={{ fontSize: 11 }}>{p.qr_code}</code></td>
                <td>{p.price} ₽</td>
                <td>
                  <div className="crud-actions">
                    <button className="btn-outline" onClick={() => openEdit(p)}>Изм.</button>
                    {isDirector && <button className="btn-danger" onClick={() => handleDelete(p)}>Удал.</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <Pagination page={page} totalPages={pages} total={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        {filtered.length === 0 && <div className="empty-state">Товары не найдены</div>}
      </div>

      {showModal && (
        <Modal title={editId ? 'Редактировать товар' : 'Новый товар'} onClose={() => setShowModal(false)} wide>
          <div className="form-group">
            <label>Наименование *</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Категория</label>
              <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: +e.target.value })}>
                <option value={0}>—</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Един. измерения</label>
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                <option value="шт">шт</option><option value="кг">кг</option><option value="л">л</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Остаток на складе</label>
              <input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: +e.target.value })} />
            </div>
            <div className="form-group">
              <label>Цена</label>
              <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: +e.target.value })} />
            </div>
          </div>
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Габариты (см)</p>
          <div className="form-row">
            <div className="form-group"><label>Длина</label><input type="number" value={form.width_cm} onChange={(e) => setForm({ ...form, width_cm: +e.target.value })} /></div>
            <div className="form-group"><label>Ширина</label><input type="number" value={form.depth_cm} onChange={(e) => setForm({ ...form, depth_cm: +e.target.value })} /></div>
            <div className="form-group"><label>Высота</label><input type="number" value={form.height_cm} onChange={(e) => setForm({ ...form, height_cm: +e.target.value })} /></div>
          </div>
          <div className="form-group">
            <label>Вес (кг)</label>
            <input type="number" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: +e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group"><label>Срок годности от</label><input type="date" value={form.expiry_from} onChange={(e) => setForm({ ...form, expiry_from: e.target.value })} /></div>
            <div className="form-group"><label>Срок годности до</label><input type="date" value={form.expiry_to} onChange={(e) => setForm({ ...form, expiry_to: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Зона хранения</label>
              <select value={form.storage_zone} onChange={(e) => setForm({ ...form, storage_zone: e.target.value })}>
                <option value="">—</option>
                {zones.map((z: { name: string }) => <option key={z.name} value={z.name}>{z.name}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 24 }}>
              <input type="checkbox" checked={form.needs_refrigeration} onChange={(e) => setForm({ ...form, needs_refrigeration: e.target.checked })} />
              <label>Хранить в холодильнике</label>
            </div>
          </div>
          <button type="button" className="btn-outline" onClick={() => setShowExtra(!showExtra)}>
            {showExtra ? '− Скрыть доп. информацию' : '+ Дополнительная информация'}
          </button>
          {showExtra && (
            <div style={{ marginTop: 12 }}>
              <h4>В упаковке</h4>
              <div className="form-row">
                <input type="number" placeholder="Кол-во" onChange={(e) => setForm({ ...form, extra_packaging: { ...form.extra_packaging, count: +e.target.value } })} />
                <input type="number" placeholder="Объём м³" onChange={(e) => setForm({ ...form, extra_packaging: { ...form.extra_packaging, volume_m3: +e.target.value } })} />
                <input type="number" placeholder="Вес кг" onChange={(e) => setForm({ ...form, extra_packaging: { ...form.extra_packaging, weight_kg: +e.target.value } })} />
              </div>
              <h4 style={{ marginTop: 12 }}>В поддоне</h4>
              <div className="form-row">
                <input type="number" placeholder="Кол-во" onChange={(e) => setForm({ ...form, extra_pallet: { ...form.extra_pallet, count: +e.target.value } })} />
                <input type="number" placeholder="Объём м³" onChange={(e) => setForm({ ...form, extra_pallet: { ...form.extra_pallet, volume_m3: +e.target.value } })} />
                <input type="number" placeholder="Вес кг" onChange={(e) => setForm({ ...form, extra_pallet: { ...form.extra_pallet, weight_kg: +e.target.value } })} />
              </div>
            </div>
          )}
          {!editId && <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 12 }}>QR-код будет сгенерирован автоматически</p>}
          <button className="btn-primary" style={{ marginTop: 16 }} onClick={handleSave}>Сохранить</button>
        </Modal>
      )}

      {showCatModal && (
        <Modal title="Добавить раздел (категорию)" onClose={() => setShowCatModal(false)}>
          <div className="form-group">
            <label>Название раздела</label>
            <input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Родительская категория (необязательно)</label>
            <select value={catForm.parent_id} onChange={(e) => setCatForm({ ...catForm, parent_id: +e.target.value })}>
              <option value={0}>— Корневая —</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <button className="btn-primary" onClick={handleCreateCategory}>Создать</button>
        </Modal>
      )}
    </div>
  );
}
