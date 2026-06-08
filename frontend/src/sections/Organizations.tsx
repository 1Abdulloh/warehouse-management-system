import { useState, useEffect } from 'react';
import { orgApi } from '../api';
import { Organization, WarehouseZone } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';
import { emptyOrgForm } from '../utils/helpers';
import '../components/Modal.css';

export default function Organizations() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showZonesModal, setShowZonesModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyOrgForm());
  const [zones, setZones] = useState<WarehouseZone[]>([]);
  const [newZone, setNewZone] = useState<WarehouseZone>({ name: '', surface_area: 0, volume: 0, zone_type: 'standard' });
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const { user } = useApp();
  const isDirector = user?.role === 'director';

  useEffect(() => { load(); }, []);

  const load = async () => {
    const res = await orgApi.list();
    setOrgs(res.data);
  };

  const openCreate = () => {
    setEditId(null);
    setForm(emptyOrgForm());
    setShowModal(true);
  };

  const openEdit = (o: Organization) => {
    setEditId(o.id);
    setForm({
      org_type: o.org_type, name: o.name, address: o.address,
      store_id: o.store_id || '', working_hours: o.working_hours || '',
      surface_area: o.surface_area || 0, volume: o.volume || 0,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (editId) await orgApi.update(editId, form);
    else await orgApi.create(form);
    setShowModal(false);
    load();
  };

  const handleDelete = async (o: Organization) => {
    if (!confirm(`Удалить «${o.name}»?`)) return;
    await orgApi.delete(o.id);
    load();
  };

  const openZones = (o: Organization) => {
    setWarehouseId(o.id);
    setZones(o.zones || []);
    setShowZonesModal(true);
  };

  const addZone = () => {
    if (!newZone.name) return;
    setZones([...zones, { ...newZone }]);
    setNewZone({ name: '', surface_area: 0, volume: 0, zone_type: 'standard' });
  };

  const saveZones = async () => {
    if (warehouseId) {
      await orgApi.updateZones(warehouseId, zones);
      setShowZonesModal(false);
      load();
    }
  };

  const typeLabel = (t: string) => ({ warehouse: 'Склад', store: 'Магазин', office: 'Офис' }[t] || t);

  return (
    <div>
      <div className="section-header">
        <h2>Организации</h2>
        {isDirector && (
          <button className="btn-primary" onClick={openCreate}>+ Добавить организацию</button>
        )}
      </div>

      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Тип</th><th>Название</th><th>Адрес</th><th>ID / Детали</th>
              {isDirector && <th>Действия</th>}
            </tr>
          </thead>
          <tbody>
            {orgs.map((o) => (
              <tr key={o.id}>
                <td><span className="badge badge-info">{typeLabel(o.org_type)}</span></td>
                <td>{o.name}</td>
                <td>{o.address}</td>
                <td>
                  {o.store_id && `ID: ${o.store_id}`}
                  {o.surface_area ? ` | ${o.surface_area} м²` : ''}
                  {o.working_hours ? ` | ${o.working_hours}` : ''}
                  {o.zones && o.zones.length > 0 ? ` | ${o.zones.length} зон` : ''}
                </td>
                {isDirector && (
                  <td>
                    <div className="crud-actions">
                      <button className="btn-outline" onClick={() => openEdit(o)}>Изм.</button>
                      {o.org_type === 'warehouse' && (
                        <button className="btn-outline" onClick={() => openZones(o)}>Зоны</button>
                      )}
                      <button className="btn-danger" onClick={() => handleDelete(o)}>Удал.</button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <Modal title={editId ? 'Редактировать организацию' : 'Новая организация'} onClose={() => setShowModal(false)}>
          <div className="form-group">
            <label>Тип</label>
            <select value={form.org_type} onChange={(e) => setForm({ ...form, org_type: e.target.value })} disabled={!!editId}>
              <option value="store">Магазин</option>
              <option value="warehouse">Склад</option>
              <option value="office">Офис</option>
            </select>
          </div>
          <div className="form-group">
            <label>Название</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Адрес</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          {form.org_type === 'store' && (
            <div className="form-group">
              <label>ID магазина</label>
              <input value={form.store_id} onChange={(e) => setForm({ ...form, store_id: e.target.value })} />
            </div>
          )}
          {form.org_type === 'warehouse' && (
            <div className="form-row">
              <div className="form-group">
                <label>Площадь (м²)</label>
                <input type="number" value={form.surface_area || ''} onChange={(e) => setForm({ ...form, surface_area: +e.target.value })} />
              </div>
              <div className="form-group">
                <label>Объём (м³)</label>
                <input type="number" value={form.volume || ''} onChange={(e) => setForm({ ...form, volume: +e.target.value })} />
              </div>
            </div>
          )}
          {form.org_type === 'office' && (
            <div className="form-group">
              <label>Рабочее время</label>
              <input value={form.working_hours} onChange={(e) => setForm({ ...form, working_hours: e.target.value })} />
            </div>
          )}
          <button className="btn-primary" onClick={handleSave}>Сохранить</button>
        </Modal>
      )}

      {showZonesModal && (
        <Modal title="Карта склада — зоны" onClose={() => setShowZonesModal(false)} wide>
          {zones.map((z, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <span><strong>{z.name}</strong> — {z.surface_area} м², {z.volume} м³ ({z.zone_type})</span>
              <button className="btn-danger" style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => setZones(zones.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <div className="form-row" style={{ marginTop: 12 }}>
            <input placeholder="Название зоны" value={newZone.name} onChange={(e) => setNewZone({ ...newZone, name: e.target.value })} />
            <input type="number" placeholder="м²" value={newZone.surface_area || ''} onChange={(e) => setNewZone({ ...newZone, surface_area: +e.target.value })} />
            <input type="number" placeholder="м³" value={newZone.volume || ''} onChange={(e) => setNewZone({ ...newZone, volume: +e.target.value })} />
            <select value={newZone.zone_type} onChange={(e) => setNewZone({ ...newZone, zone_type: e.target.value })}>
              <option value="standard">Стандартная</option>
              <option value="refrigerator">Холодильник</option>
              <option value="cold">Холодная зона</option>
            </select>
            <button className="btn-primary" onClick={addZone}>+ Зона</button>
          </div>
          <button className="btn-success" style={{ marginTop: 16 }} onClick={saveZones}>Сохранить карту склада</button>
        </Modal>
      )}
    </div>
  );
}
