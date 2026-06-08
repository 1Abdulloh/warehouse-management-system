import { Navigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import CustomerOrders from '../sections/CustomerOrders';
import { LogOut } from 'lucide-react';
import './MainLayout.css';

export default function CustomerLayout() {
  const { user, logout, companyName } = useApp();

  if (!user) return <Navigate to="/login" replace />;
  if (user.user_type !== 'customer') return <Navigate to="/app" replace />;

  return (
    <div className="main-layout">
      <header className="main-header">
        <div className="header-left">
          <div className="logo">🛒</div>
          <div>
            <div className="company-name">{companyName}</div>
            <div className="company-sub">Личный кабинет покупателя</div>
          </div>
        </div>
        <div className="header-right">
          <div className="user-info">
            <span className="user-name">{user?.full_name}</span>
            <span className="user-role">Покупатель</span>
          </div>
          <button className="icon-btn logout-btn" onClick={() => { logout(); window.location.href = '/login'; }} title="Выйти">
            <LogOut size={18} /> Выйти
          </button>
        </div>
      </header>
      <main className="work-area" style={{ marginLeft: 0, padding: 24 }}>
        <CustomerOrders />
      </main>
    </div>
  );
}
