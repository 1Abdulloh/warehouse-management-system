import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { systemApi } from '../api';
import PasswordInput from '../components/PasswordInput';
import { SetupData, WarehouseZone } from '../types';
import './SetupWizard.css';

const STEPS = ['Файл данных', 'Директор', 'Склад', 'Магазин', 'Офис'];

interface Props {
  onComplete: () => void;
}

export default function SetupWizard({ onComplete }: Props) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [data, setData] = useState<SetupData>({
    db_path: 'data',
    db_filename: 'warehouse_data',
    company_name: 'Моя компания',
    director: {
      full_name: '', birth_date: '', phone: '', email: '',
      login: 'director', password: 'director123',
    },
    warehouse: { address: '', surface_area: 0, volume: 0, zones: [] },
    store: { address: '', store_id: 'M-001' },
    office: { address: '', working_hours: '09:00 - 18:00' },
  });

  const [newZone, setNewZone] = useState<WarehouseZone>({
    name: '', surface_area: 0, volume: 0, zone_type: 'standard',
  });

  const selectFolder = async () => {
    if (window.electronAPI) {
      const path = await window.electronAPI.selectDirectory();
      if (path) setData({ ...data, db_path: path });
    } else {
      const defaultPath = 'data';
      setData({ ...data, db_path: defaultPath });
    }
  };

  const checkPath = async () => {
    setError('');
    setSuggestions([]);
    try {
      const res = await systemApi.checkPath(data.db_path, data.db_filename);
      if (res.data.valid) {
        setStep(1);
      } else {
        setError(res.data.message);
        setSuggestions(res.data.suggestions || []);
      }
    } catch {
      setError('Ошибка проверки пути. Убедитесь, что сервер запущен.');
    }
  };

  const addZone = () => {
    if (!newZone.name) return;
    setData({
      ...data,
      warehouse: {
        ...data.warehouse,
        zones: [...data.warehouse.zones, { ...newZone }],
      },
    });
    setNewZone({ name: '', surface_area: 0, volume: 0, zone_type: 'standard' });
  };

  const removeZone = (idx: number) => {
    const zones = [...data.warehouse.zones];
    zones.splice(idx, 1);
    setData({ ...data, warehouse: { ...data.warehouse, zones } });
  };

  const finishSetup = async () => {
    setLoading(true);
    setError('');
    try {
      await systemApi.setup(data);
      onComplete();
      navigate('/login');
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Ошибка настройки системы');
    } finally {
      setLoading(false);
    }
  };

  const canNext = () => {
    switch (step) {
      case 1:
        return data.director.full_name && data.director.birth_date && data.director.phone && data.director.email;
      case 2:
        return data.warehouse.address && data.warehouse.surface_area > 0;
      case 3:
        return data.store.address && data.store.store_id;
      case 4:
        return data.office.address && data.office.working_hours;
      default:
        return false;
    }
  };

  return (
    <div className="setup-container">
      <div className="setup-window">
        <div className="setup-titlebar">
          <span className="setup-dots">
            <span className="dot red" /><span className="dot yellow" /><span className="dot green" />
          </span>
          <span className="setup-title">Настройка системы — Сохранение данных</span>
        </div>

        <div className="setup-steps">
          {STEPS.map((s, i) => (
            <div key={s} className={`setup-step ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`}>
              <span className="step-num">{i + 1}</span>
              <span>{s}</span>
            </div>
          ))}
        </div>

        <div className="setup-content">
          {error && (
            <div className="alert alert-error">
              {error}
              {suggestions.length > 0 && (
                <ul style={{ marginTop: 8, paddingLeft: 20 }}>
                  {suggestions.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              )}
            </div>
          )}

          {step === 0 && (
            <div>
              <h2>Выберите место и имя для сохранения данных</h2>
              <p className="setup-desc">Укажите папку и имя файла базы данных. Файлы с одинаковыми именами не допускаются.</p>
              <div className="form-group">
                <label>Название компании</label>
                <input value={data.company_name} onChange={(e) => setData({ ...data, company_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Папка для сохранения</label>
                <div className="path-input">
                  <input value={data.db_path} readOnly placeholder="Нажмите «Обзор» для выбора папки" />
                  <button className="btn-outline" onClick={selectFolder}>Обзор</button>
                </div>
              </div>
              <div className="form-group">
                <label>Имя файла (без расширения)</label>
                <input value={data.db_filename} onChange={(e) => setData({ ...data, db_filename: e.target.value })} />
              </div>
              <button className="btn-primary" onClick={checkPath} disabled={!data.db_path || !data.db_filename}>
                Продолжить
              </button>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2>Данные главного директора</h2>
              <div className="form-group">
                <label>ФИО</label>
                <input value={data.director.full_name} onChange={(e) => setData({ ...data, director: { ...data.director, full_name: e.target.value } })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Дата рождения (ДД.ММ.ГГГГ)</label>
                  <input type="date" value={data.director.birth_date} onChange={(e) => setData({ ...data, director: { ...data.director, birth_date: e.target.value } })} />
                </div>
                <div className="form-group">
                  <label>Телефон</label>
                  <input value={data.director.phone} onChange={(e) => setData({ ...data, director: { ...data.director, phone: e.target.value } })} />
                </div>
              </div>
              <div className="form-group">
                <label>Электронная почта</label>
                <input type="email" value={data.director.email} onChange={(e) => setData({ ...data, director: { ...data.director, email: e.target.value } })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Логин</label>
                  <input value={data.director.login} onChange={(e) => setData({ ...data, director: { ...data.director, login: e.target.value } })} />
                </div>
                <div className="form-group">
                  <label>Пароль</label>
                  <PasswordInput value={data.director.password} onChange={(v) => setData({ ...data, director: { ...data.director, password: v } })} />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2>Склад</h2>
              <div className="form-group">
                <label>Адрес склада</label>
                <input value={data.warehouse.address} onChange={(e) => setData({ ...data, warehouse: { ...data.warehouse, address: e.target.value } })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Площадь (м²)</label>
                  <input type="number" value={data.warehouse.surface_area || ''} onChange={(e) => setData({ ...data, warehouse: { ...data.warehouse, surface_area: +e.target.value } })} />
                </div>
                <div className="form-group">
                  <label>Объём (м³)</label>
                  <input type="number" value={data.warehouse.volume || ''} onChange={(e) => setData({ ...data, warehouse: { ...data.warehouse, volume: +e.target.value } })} />
                </div>
              </div>

              <h3 style={{ marginTop: 20, marginBottom: 12 }}>Карта склада — зоны</h3>
              {data.warehouse.zones.map((z, i) => (
                <div key={i} className="zone-item">
                  <span><strong>{z.name}</strong> — {z.surface_area} м², {z.volume} м³ ({z.zone_type})</span>
                  <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => removeZone(i)}>✕</button>
                </div>
              ))}
              <div className="zone-add">
                <input placeholder="Название зоны (A, B, C...)" value={newZone.name} onChange={(e) => setNewZone({ ...newZone, name: e.target.value })} />
                <input type="number" placeholder="м²" value={newZone.surface_area || ''} onChange={(e) => setNewZone({ ...newZone, surface_area: +e.target.value })} />
                <input type="number" placeholder="м³" value={newZone.volume || ''} onChange={(e) => setNewZone({ ...newZone, volume: +e.target.value })} />
                <select value={newZone.zone_type} onChange={(e) => setNewZone({ ...newZone, zone_type: e.target.value })}>
                  <option value="standard">Стандартная</option>
                  <option value="refrigerator">Холодильник</option>
                  <option value="cold">Холодная зона</option>
                </select>
                <button className="btn-primary" onClick={addZone}>+ Зона</button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2>Магазин (первый филиал)</h2>
              <div className="form-group">
                <label>Идентификационный номер магазина</label>
                <input value={data.store.store_id} onChange={(e) => setData({ ...data, store: { ...data.store, store_id: e.target.value } })} />
              </div>
              <div className="form-group">
                <label>Адрес магазина</label>
                <input value={data.store.address} onChange={(e) => setData({ ...data, store: { ...data.store, address: e.target.value } })} />
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h2>Офис</h2>
              <div className="form-group">
                <label>Адрес офиса</label>
                <input value={data.office.address} onChange={(e) => setData({ ...data, office: { ...data.office, address: e.target.value } })} />
              </div>
              <div className="form-group">
                <label>Рабочее время</label>
                <input value={data.office.working_hours} onChange={(e) => setData({ ...data, office: { ...data.office, working_hours: e.target.value } })} />
              </div>
            </div>
          )}
        </div>

        {step > 0 && (
          <div className="setup-footer">
            <button className="btn-outline" onClick={() => setStep(step - 1)}>Назад</button>
            {step < 4 ? (
              <button className="btn-primary" disabled={!canNext()} onClick={() => setStep(step + 1)}>Далее</button>
            ) : (
              <button className="btn-success" disabled={!canNext() || loading} onClick={finishSetup}>
                {loading ? 'Сохранение...' : 'Завершить настройку'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
