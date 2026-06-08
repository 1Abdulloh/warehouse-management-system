import { useState, useEffect } from 'react';
import { vacationApi } from '../api';
import { Vacation } from '../types';
import { useApp } from '../context/AppContext';
import Modal from '../components/Modal';

export default function VacationSection() {
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ start_date: '', end_date: '', reason: '' });
  const [successMsg, setSuccessMsg] = useState('');
  const { user } = useApp();

  useEffect(() => { load(); }, []);

  const load = async () => {
    const res = await vacationApi.list();
    setVacations(res.data);
  };

  const submit = async () => {
    const { start_date, end_date } = form;
    await vacationApi.create(form);
    setShowForm(false);
    setForm({ start_date: '', end_date: '', reason: '' });
    setSuccessMsg(`Заявка на отпуск с ${start_date} по ${end_date} успешно отправлена! Проверьте Dashboard — там появится уведомление.`);
    load();
  };

  const handleDecision = async (id: number, status: string) => {
    const comment = prompt('Комментарий (необязательно):') || '';
    await vacationApi.update(id, { status, manager_comment: comment });
    load();
  };

  const statusBadge = (s: string) => ({
    pending: 'badge-warning', approved: 'badge-success', rejected: 'badge-danger',
  }[s] || 'badge-info');

  const statusLabel = (s: string) => ({
    pending: 'Ожидает', approved: 'Одобрено', rejected: 'Отклонено',
  }[s] || s);

  const canApprove = ['director', 'deputy_director', 'store_manager', 'warehouse_manager'].includes(user?.role || '');
  const canSubmit = user?.user_type === 'employee';

  return (
    <div>
      <div className="section-header">
        <h2>Отпуск</h2>
        {canSubmit && (
          <button className="btn-primary" onClick={() => { setForm({ start_date: '', end_date: '', reason: '' }); setShowForm(true); }}>
            Подать заявку
          </button>
        )}
      </div>

      {successMsg && <div className="alert alert-success" style={{ marginBottom: 16 }}>{successMsg}</div>}

      {!canSubmit && user?.role === 'director' && (
        <div className="alert alert-info" style={{ marginBottom: 16 }}>
          Директор просматривает заявки сотрудников. Для отпуска создайте заявку от имени сотрудника через их аккаунт.
        </div>
      )}

      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Сотрудник</th><th>С</th><th>По</th><th>Причина</th><th>Статус</th><th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {vacations.map((v) => (
              <tr key={v.id}>
                <td>{v.employee_name}</td>
                <td>{v.start_date}</td>
                <td>{v.end_date}</td>
                <td>{v.reason || '—'}</td>
                <td><span className={`badge ${statusBadge(v.status)}`}>{statusLabel(v.status)}</span></td>
                <td>
                  {canApprove && v.status === 'pending' && (
                    <>
                      <button className="btn-success" style={{ padding: '4px 8px', fontSize: 12, marginRight: 4 }} onClick={() => handleDecision(v.id, 'approved')}>✓</button>
                      <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleDecision(v.id, 'rejected')}>✕</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {vacations.length === 0 && <div className="empty-state">Заявок нет</div>}
      </div>

      {showForm && (
        <Modal title="Заявка на отпуск" onClose={() => setShowForm(false)}>
          <div className="form-row">
            <div className="form-group">
              <label>Дата начала</label>
              <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Дата окончания</label>
              <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label>Причина</label>
            <textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={3} />
          </div>
          <button className="btn-primary" onClick={submit}>Отправить</button>
        </Modal>
      )}
    </div>
  );
}
