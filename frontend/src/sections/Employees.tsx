import { useState, useEffect } from 'react';
import { employeeApi, roleApi, orgApi, penaltyApi } from '../api';
import { Employee, Role, Organization } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';
import PasswordInput from '../components/PasswordInput';
import { emptyEmployeeForm } from '../utils/helpers';
import '../components/Modal.css';

export default function Employees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [extraKey, setExtraKey] = useState('');
  const [extraValue, setExtraValue] = useState('');
  const [newRole, setNewRole] = useState({ name: '', display_name: '' });
  const [penaltyForm, setPenaltyForm] = useState({ employee_id: 0, comment: '', penalty_points: 1 });
  const [form, setForm] = useState(emptyEmployeeForm());
  const { user } = useApp();
  const isDirector = user?.role === 'director';
  const canAdd = ['director', 'deputy_director', 'warehouse_manager', 'store_manager'].includes(user?.role || '');
  const canPenalize = ['director', 'deputy_director', 'warehouse_manager', 'store_manager'].includes(user?.role || '');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const [e, r, o] = await Promise.all([employeeApi.list(), roleApi.list(), orgApi.list()]);
    setEmployees(e.data);
    setRoles(r.data);
    setOrgs(o.data);
  };

  const openCreate = () => {
    setEditId(null);
    setError('');
    setShowExtra(false);
    setForm(emptyEmployeeForm(roles[0]?.id || 0));
    setShowModal(true);
  };

  const openEdit = (emp: Employee) => {
    setEditId(emp.id);
    setError('');
    setShowExtra(false);
    setForm({
      full_name: emp.full_name, role_id: emp.role_id, phone: emp.phone,
      organization_id: emp.organization_id || 0, workplace_other: emp.workplace_other || '',
      salary: emp.salary, email: emp.email, address: emp.address || '',
      login: emp.login, password: '', extra_info: emp.extra_info || {},
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    setError('');
    try {
      const data = { ...form, organization_id: form.organization_id || null };
      if (editId) {
        const upd: Record<string, unknown> = { ...data };
        if (!upd.password) delete upd.password;
        await employeeApi.update(editId, upd);
      } else {
        await employeeApi.create(data);
      }
      setShowModal(false);
      load();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof msg === 'string' ? msg : 'Ошибка сохранения. Проверьте уникальность логина.');
    }
  };

  const handleDelete = async (emp: Employee) => {
    if (!confirm(`Удалить ${emp.full_name}?`)) return;
    await employeeApi.delete(emp.id);
    load();
  };

  const handleBlock = async (emp: Employee) => {
    await employeeApi.update(emp.id, { is_blocked: !emp.is_blocked });
    load();
  };

  const handleFire = async (emp: Employee) => {
    if (confirm(`Уволить ${emp.full_name}?`)) {
      await employeeApi.update(emp.id, { is_active: false });
      load();
    }
  };

  const addExtraInfo = () => {
    if (extraKey && extraValue) {
      setForm({ ...form, extra_info: { ...form.extra_info, [extraKey]: extraValue } });
      setExtraKey('');
      setExtraValue('');
    }
  };

  const createRole = async () => {
    await roleApi.create({ ...newRole, permissions: ['dashboard', 'vacation'] });
    setShowRoleModal(false);
    load();
  };

  const submitPenalty = async () => {
    await penaltyApi.create(penaltyForm);
    setShowPenaltyModal(false);
    load();
  };

  return (
    <div>
      <div className="section-header">
        <h2>Сотрудники</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {canPenalize && (
            <button className="btn-outline" onClick={() => { setPenaltyForm({ employee_id: employees[0]?.id || 0, comment: '', penalty_points: 1 }); setShowPenaltyModal(true); }}>
              Штраф / замечание
            </button>
          )}
          {isDirector && (
            <button className="btn-outline" onClick={() => setShowRoleModal(true)}>+ Новая должность</button>
          )}
          {canAdd && (
            <button className="btn-primary add-employee-btn" onClick={openCreate}>+ Добавить</button>
          )}
        </div>
      </div>

      <div className="roles-bar card" style={{ marginBottom: 16, padding: '12px 16px' }}>
        <strong>Должности: </strong>
        {roles.map((r) => (
          <span key={r.id} className="badge badge-info" style={{ margin: '0 4px' }}>{r.display_name}</span>
        ))}
      </div>

      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>ФИО</th><th>Должность</th><th>Телефон</th><th>Место работы</th>
              <th>Зарплата</th><th>Логин</th>
              {isDirector && <th>Пароль</th>}
              <th>Штраф балл</th><th>Статус</th><th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => (
              <tr key={e.id}>
                <td>{e.full_name}</td>
                <td>{e.role_name}</td>
                <td>{e.phone}</td>
                <td>{e.organization_name || e.workplace_other || '—'}</td>
                <td>{e.salary.toLocaleString()} ₽</td>
                <td>{e.login}</td>
                {isDirector && <td><code style={{ fontSize: 11 }}>{e.password_plain || '—'}</code></td>}
                <td>{e.penalty_points || 0}</td>
                <td>
                  {e.is_blocked ? <span className="badge badge-danger">Заблокирован</span> :
                   !e.is_active ? <span className="badge badge-warning">Уволен</span> :
                   <span className="badge badge-success">Активен</span>}
                </td>
                <td>
                  {isDirector ? (
                    <div className="crud-actions">
                      <button className="btn-outline" onClick={() => openEdit(e)}>Изм.</button>
                      <button className="btn-danger" onClick={() => handleDelete(e)}>Удал.</button>
                      <button className="btn-outline" onClick={() => handleBlock(e)}>
                        {e.is_blocked ? 'Разблок.' : 'Блок.'}
                      </button>
                      <button className="btn-danger" onClick={() => handleFire(e)}>Уволить</button>
                    </div>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Только директор</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <Modal title={editId ? 'Редактировать сотрудника' : 'Добавить сотрудника'} onClose={() => setShowModal(false)} wide>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label>ФИО *</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Должность *</label>
              <select value={form.role_id} onChange={(e) => setForm({ ...form, role_id: +e.target.value })}>
                {roles.map((r) => <option key={r.id} value={r.id}>{r.display_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Телефон *</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Место работы</label>
              <select value={form.organization_id} onChange={(e) => setForm({ ...form, organization_id: +e.target.value })}>
                <option value={0}>Другое</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
            {!form.organization_id && (
              <div className="form-group">
                <label>Другое (указать)</label>
                <input value={form.workplace_other} onChange={(e) => setForm({ ...form, workplace_other: e.target.value })} />
              </div>
            )}
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Зарплата</label>
              <input type="number" value={form.salary} onChange={(e) => setForm({ ...form, salary: +e.target.value })} />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label>Адрес</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Логин *</label>
              <input value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} />
            </div>
            <div className="form-group">
              <label>{editId ? 'Новый пароль' : 'Пароль *'}</label>
              <PasswordInput value={form.password} onChange={(v) => setForm({ ...form, password: v })} required={!editId} />
            </div>
          </div>
          <button type="button" className="btn-outline" style={{ marginBottom: 12 }} onClick={() => setShowExtra(!showExtra)}>
            {showExtra ? '− Скрыть доп. информацию' : '+ Дополнительная информация'}
          </button>
          {showExtra && (
            <div>
              {Object.entries(form.extra_info).map(([k, v]) => (
                <div key={k} style={{ fontSize: 13, marginBottom: 4 }}>{k}: {v}</div>
              ))}
              <div className="form-row">
                <input placeholder="Поле (напр. Стаж)" value={extraKey} onChange={(e) => setExtraKey(e.target.value)} />
                <input placeholder="Значение (напр. 5 лет)" value={extraValue} onChange={(e) => setExtraValue(e.target.value)} />
              </div>
              <button type="button" className="btn-outline" onClick={addExtraInfo} style={{ marginTop: 8 }}>Добавить поле</button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button className="btn-primary" onClick={handleSave}>Сохранить</button>
          </div>
        </Modal>
      )}

      {showRoleModal && (
        <Modal title="Новая должность" onClose={() => setShowRoleModal(false)}>
          <div className="form-group">
            <label>Системное имя</label>
            <input value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Отображаемое название</label>
            <input value={newRole.display_name} onChange={(e) => setNewRole({ ...newRole, display_name: e.target.value })} />
          </div>
          <button className="btn-primary" onClick={createRole}>Создать</button>
        </Modal>
      )}

      {showPenaltyModal && (
        <Modal title="Штраф / замечание" onClose={() => setShowPenaltyModal(false)}>
          <div className="form-group">
            <label>Сотрудник</label>
            <select value={penaltyForm.employee_id} onChange={(e) => setPenaltyForm({ ...penaltyForm, employee_id: +e.target.value })}>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Комментарий / жалоба</label>
            <textarea value={penaltyForm.comment} onChange={(e) => setPenaltyForm({ ...penaltyForm, comment: e.target.value })} rows={3} />
          </div>
          <div className="form-group">
            <label>Штрафные баллы</label>
            <input type="number" min={1} value={penaltyForm.penalty_points} onChange={(e) => setPenaltyForm({ ...penaltyForm, penalty_points: +e.target.value })} />
          </div>
          <button className="btn-danger" onClick={submitPenalty}>Отправить</button>
        </Modal>
      )}

      <style>{`.add-employee-btn { font-size: 16px; padding: 10px 24px; font-weight: 600; }`}</style>
    </div>
  );
}
