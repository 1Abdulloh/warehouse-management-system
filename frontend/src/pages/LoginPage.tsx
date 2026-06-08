import { useState } from 'react';

import { useNavigate } from 'react-router-dom';

import { authApi } from '../api';

import { useApp } from '../context/AppContext';

import { getRoleLabel } from '../utils/helpers';

import PasswordInput from '../components/PasswordInput';

import './LoginPage.css';



export default function LoginPage() {

  const [login, setLogin] = useState('');

  const [password, setPassword] = useState('');

  const [isCustomer, setIsCustomer] = useState(false);

  const [error, setError] = useState('');

  const [loading, setLoading] = useState(false);

  const { setUser } = useApp();

  const navigate = useNavigate();



  const handleLogin = async (e: React.FormEvent) => {

    e.preventDefault();

    setError('');

    setLoading(true);

    try {

      const res = await authApi.login(login, password);

      localStorage.setItem('token', res.data.access_token);

      const user = {

        id: res.data.user_id,

        full_name: res.data.full_name,

        role: res.data.role,

        role_display: getRoleLabel(res.data.role, res.data.role_display),

        permissions: res.data.permissions,

        user_type: res.data.user_type,
        store_id: res.data.store_id,
      };

      localStorage.setItem('user', JSON.stringify(user));

      setUser(user);

      if (res.data.user_type === 'customer') {

        navigate('/customer');

      } else {

        navigate('/app');

      }

    } catch {

      setError('Неверный логин или пароль');

    } finally {

      setLoading(false);

    }

  };



  return (

    <div className="login-page">

      <div className="login-card card">

        <div className="login-logo">{isCustomer ? '🛒' : '📦'}</div>

        <h1>Система управления складом</h1>

        <p className="login-subtitle">

          {isCustomer ? 'Вход для покупателей' : 'Войдите в свой электронный кабинет'}

        </p>



        <div className="login-tabs">

          <button type="button" className={!isCustomer ? 'active' : ''} onClick={() => setIsCustomer(false)}>

            Сотрудник

          </button>

          <button type="button" className={isCustomer ? 'active' : ''} onClick={() => setIsCustomer(true)}>

            Покупатель

          </button>

        </div>



        {error && <div className="alert alert-error">{error}</div>}



        <form onSubmit={handleLogin}>

          <div className="form-group">

            <label>{isCustomer ? 'Телефон (логин)' : 'Логин'}</label>

            <input value={login} onChange={(e) => setLogin(e.target.value)} required placeholder={isCustomer ? '+7...' : ''} />

          </div>

          <div className="form-group">

            <label>Пароль</label>

            <PasswordInput value={password} onChange={setPassword} required />

          </div>

          <button type="submit" className="btn-primary login-btn" disabled={loading}>

            {loading ? 'Вход...' : 'Войти'}

          </button>

        </form>



        {!isCustomer && (

          <p className="login-hint">Директор: login «director», пароль «director123»</p>

        )}

        {isCustomer && (

          <p className="login-hint">Логин — номер телефона, указанный при регистрации в магазине</p>

        )}

      </div>

    </div>

  );

}

