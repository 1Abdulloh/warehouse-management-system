import { useState, useEffect } from 'react';
import { notificationApi, systemApi, directorApi } from '../api';
import { Notification } from '../types';
import { useApp } from '../context/AppContext';
import PasswordInput from '../components/PasswordInput';

export default function Dashboard() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [now, setNow] = useState(new Date());
  const [companyForm, setCompanyForm] = useState({ company_name: '', logo_path: '' });
  const [profileForm, setProfileForm] = useState({
    full_name: '', phone: '', email: '', login: '', password: '', birth_date: '',
  });
  const [msg, setMsg] = useState('');
  const { user, companyName, setCompanyName, setLogoPath, setUser } = useApp();
  const isDirector = user?.role === 'director';

  useEffect(() => {
    loadNotifications();
    systemApi.status().then((r) => {
      setCompanyForm({
        company_name: r.data.company_name || companyName,
        logo_path: r.data.logo_path || '',
      });
      if (r.data.logo_path) {
        setLogoPath(r.data.logo_path);
        localStorage.setItem('logo_path', r.data.logo_path);
      }
    });
    if (user) {
      setProfileForm((f) => ({ ...f, full_name: user.full_name, login: '' }));
    }
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadNotifications = async () => {
    try {
      const res = await notificationApi.list();
      setNotifications(res.data);
    } catch { /* ignore */ }
  };

  const saveCompany = async () => {
    await systemApi.updateCompany(companyForm);
    setCompanyName(companyForm.company_name);
    localStorage.setItem('company_name', companyForm.company_name);
    if (companyForm.logo_path) {
      setLogoPath(companyForm.logo_path);
      localStorage.setItem('logo_path', companyForm.logo_path);
    }
    setMsg('Настройки компании сохранены');
  };

  const saveProfile = async () => {
    const data: Record<string, string> = {};
    if (profileForm.full_name) data.full_name = profileForm.full_name;
    if (profileForm.phone) data.phone = profileForm.phone;
    if (profileForm.email) data.email = profileForm.email;
    if (profileForm.login) data.login = profileForm.login;
    if (profileForm.password) data.password = profileForm.password;
    if (profileForm.birth_date) data.birth_date = profileForm.birth_date;
    await directorApi.updateProfile(data);
    if (user && profileForm.full_name) {
      const updated = { ...user, full_name: profileForm.full_name };
      localStorage.setItem('user', JSON.stringify(updated));
      setUser(updated);
    }
    setMsg('Профиль директора обновлён');
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setCompanyForm({ ...companyForm, logo_path: result });
    };
    reader.readAsDataURL(file);
  };

  const warehouseStoreNotifs = notifications.filter((n) => n.source === 'warehouse' || n.source === 'store');
  const officeNotifs = notifications.filter((n) => n.source === 'office' || !n.source);
  const dateStr = now.toLocaleDateString('ru-RU', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('ru-RU');

  return (
    <div>
      <div className="dashboard-datetime">
        <div className="dash-time">{timeStr}</div>
        <div className="dash-date">{dateStr}</div>
      </div>

      <div className="card welcome-card">
        <h3>Добро пожаловать, {user?.full_name}!</h3>
        <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
          Ваша роль: <strong>{user?.role_display}</strong>. Используйте меню слева для навигации.
        </p>
      </div>

      {msg && <div className="alert alert-success" style={{ marginTop: 16 }}>{msg}</div>}

      {isDirector && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 16 }}>
          <div className="card">
            <h3>Настройки компании</h3>
            <div className="form-group">
              <label>Название компании</label>
              <input value={companyForm.company_name} onChange={(e) => setCompanyForm({ ...companyForm, company_name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Логотип (загрузить файл)</label>
              <input type="file" accept="image/*" onChange={handleLogoFile} />
              {companyForm.logo_path && <img src={companyForm.logo_path} alt="logo" style={{ maxHeight: 60, marginTop: 8 }} />}
            </div>
            <button className="btn-primary" onClick={saveCompany}>Сохранить</button>
          </div>
          <div className="card">
            <h3>Мой профиль (директор)</h3>
            <div className="form-group">
              <label>ФИО</label>
              <input value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Телефон</label>
                <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Новый логин</label>
                <input value={profileForm.login} onChange={(e) => setProfileForm({ ...profileForm, login: e.target.value })} placeholder="Оставьте пустым, если не меняете" />
              </div>
              <div className="form-group">
                <label>Новый пароль</label>
                <PasswordInput value={profileForm.password} onChange={(v) => setProfileForm({ ...profileForm, password: v })} />
              </div>
            </div>
            <button className="btn-primary" onClick={saveProfile}>Обновить профиль</button>
          </div>
        </div>
      )}

      <div className="card messages-hint" style={{ marginTop: 20 }}>
        <h3>Сообщения</h3>
        <p className="section-desc">
          Все уведомления (отпуск, брак, отчёты, заявки) — в кнопке <strong>«Сообщения»</strong> вверху справа.
          Нажмите, чтобы открыть окно с крестиком для закрытия каждого сообщения.
        </p>
        <div className="messages-preview">
          <span className="badge badge-info">Офис: {officeNotifs.length}</span>
          <span className="badge badge-warning">Склад/магазин: {warehouseStoreNotifs.length}</span>
          <span className="badge badge-success">Всего: {notifications.length}</span>
        </div>
        {notifications.length > 0 && (
          <div style={{ marginTop: 12 }}>
            {notifications.slice(0, 3).map((n) => (
              <div key={n.id} className="notif-preview-item">
                <strong>{n.title}</strong>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{n.message.slice(0, 80)}...</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        .dashboard-datetime { text-align: center; margin-bottom: 24px; }
        .dash-time { font-size: 48px; font-weight: 700; letter-spacing: 2px; }
        .dash-date { font-size: 18px; color: var(--text-secondary); margin-top: 4px; text-transform: capitalize; }
        .welcome-card { border-left: 4px solid var(--accent); }
        .dashboard-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
        .section-desc { font-size: 13px; color: var(--text-secondary); margin-bottom: 12px; }
        .notif-card { position: relative; padding: 12px; background: var(--bg-primary); border-radius: var(--radius); margin-bottom: 8px; border: 1px solid var(--border); }
        .notif-close { position: absolute; top: 8px; right: 8px; background: none; border: none; color: var(--text-secondary); padding: 4px; }
        .notif-close:hover { color: var(--danger); }
        .notif-title { font-weight: 600; font-size: 14px; padding-right: 24px; }
        .notif-msg { font-size: 13px; color: var(--text-secondary); margin-top: 4px; }
        .notif-source { font-size: 11px; margin-top: 6px; }
        .notif-reply { margin-top: 8px; display: flex; gap: 8px; }
        .notif-reply input { flex: 1; font-size: 12px; padding: 6px 8px; }
        .messages-preview { display: flex; gap: 8px; flex-wrap: wrap; }
        .notif-preview-item { padding: 8px 0; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 2px; }
        .messages-hint { border-left: 4px solid var(--accent); }
      `}</style>
    </div>
  );
}
