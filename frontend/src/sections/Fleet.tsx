import { useState, useEffect } from 'react';
import { vehicleApi } from '../api';
import { Vehicle } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';

const emptyForm = () => ({
  name: '', load_capacity_kg: 0, cargo_width_cm: 0, cargo_depth_cm: 0,
  cargo_height_cm: 0, volume_m3: 0, fuel_consumption: 0, status: 'available',
});

export default function Fleet() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const { user } = useApp();
  const isDirector = user?.role === 'director';

  useEffect(() => { load(); }, []);

  const load = async () => {
    const res = await vehicleApi.list();
    setVehicles(res.data);
  };

  const openCreate = () => {
    setEditId(null);
    setForm(emptyForm());
    setShowModal(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditId(v.id);
    setForm({
      name: v.name, load_capacity_kg: v.load_capacity_kg,
      cargo_width_cm: v.cargo_width_cm || 0, cargo_depth_cm: v.cargo_depth_cm || 0,
      cargo_height_cm: v.cargo_height_cm || 0, volume_m3: v.volume_m3 || 0,
      fuel_consumption: v.fuel_consumption || 0, status: v.status,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (editId) await vehicleApi.update(editId, form);
    else await vehicleApi.create(form);
    setShowModal(false);
    load();
  };

  const handleDelete = async (v: Vehicle) => {
    if (!confirm(`Удалить «${v.name}»?`)) return;
    await vehicleApi.delete(v.id);
    load();
  };

  const statusLabel = (s: string) => ({
    available: 'Доступен', in_use: 'В пути', maintenance: 'На обслуживании',
  }[s] || s);

  const statusBadge = (s: string) => ({
    available: 'badge-success', in_use: 'badge-warning', maintenance: 'badge-danger',
  }[s] || 'badge-info');

  return (
    <div>
      <div className="section-header">
        <h2>Автопарк</h2>
        <button className="btn-primary" onClick={openCreate}>+ Добавить машину</button>
      </div>

      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Машина</th><th>Грузоподъёмность</th><th>Багаж (Ш×Г×В см)</th>
              <th>Объём м³</th><th>Расход л/100</th><th>Статус</th><th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => (
              <tr key={v.id}>
                <td>{v.name}</td>
                <td>{v.load_capacity_kg} кг</td>
                <td>{v.cargo_width_cm}×{v.cargo_depth_cm}×{v.cargo_height_cm}</td>
                <td>{v.volume_m3}</td>
                <td>{v.fuel_consumption}</td>
                <td><span className={`badge ${statusBadge(v.status)}`}>{statusLabel(v.status)}</span></td>
                <td>
                  <div className="crud-actions">
                    <button className="btn-outline" onClick={() => openEdit(v)}>Изм.</button>
                    {isDirector && <button className="btn-danger" onClick={() => handleDelete(v)}>Удал.</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {vehicles.length === 0 && <div className="empty-state">Автомобили не добавлены</div>}
      </div>

      {showModal && (
        <Modal title={editId ? 'Редактировать машину' : 'Новый автомобиль'} onClose={() => setShowModal(false)}>
          <div className="form-group">
            <label>Наименование</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Грузоподъёмность (кг)</label>
            <input type="number" value={form.load_capacity_kg} onChange={(e) => setForm({ ...form, load_capacity_kg: +e.target.value })} />
          </div>
          <p style={{ fontSize: 13, fontWeight: 600 }}>Габариты багажника (см)</p>
          <div className="form-row">
            <div className="form-group"><label>Длина</label><input type="number" value={form.cargo_width_cm} onChange={(e) => setForm({ ...form, cargo_width_cm: +e.target.value })} /></div>
            <div className="form-group"><label>Ширина</label><input type="number" value={form.cargo_depth_cm} onChange={(e) => setForm({ ...form, cargo_depth_cm: +e.target.value })} /></div>
            <div className="form-group"><label>Высота</label><input type="number" value={form.cargo_height_cm} onChange={(e) => setForm({ ...form, cargo_height_cm: +e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Объём (м³)</label><input type="number" value={form.volume_m3} onChange={(e) => setForm({ ...form, volume_m3: +e.target.value })} /></div>
            <div className="form-group"><label>Расход (л/100)</label><input type="number" value={form.fuel_consumption} onChange={(e) => setForm({ ...form, fuel_consumption: +e.target.value })} /></div>
          </div>
          <button className="btn-primary" onClick={handleSave}>Сохранить</button>
        </Modal>
      )}
    </div>
  );
}
