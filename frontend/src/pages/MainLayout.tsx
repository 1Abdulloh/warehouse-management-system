import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useApp, hasPermission, OFFICE_SECTIONS, ROLE_SECTIONS } from '../context/AppContext';
import Dashboard from '../sections/Dashboard';
import Organizations from '../sections/Organizations';
import Employees from '../sections/Employees';
import WarehouseProducts from '../sections/WarehouseProducts';
import WarehouseRequests from '../sections/WarehouseRequests';
import StoreSection from '../sections/StoreSection';
import Fleet from '../sections/Fleet';
import Delivery from '../sections/Delivery';
import Sales from '../sections/Sales';
import Vacation from '../sections/Vacation';
import Reports from '../sections/Reports';
import Customers from '../sections/Customers';
import CustomerOrderRequests from '../sections/CustomerOrderRequests';
import UnsoldProducts from '../sections/UnsoldProducts';
import DebtReport from '../sections/DebtReport';
import NotificationsModal from '../components/NotificationsModal';
import './MainLayout.css';
import { Sun, Moon, LogOut, Menu, X } from 'lucide-react';
import { getRoleLabel } from '../utils/helpers';

const SECTION_MAP: Record<string, React.ComponentType> = {
  dashboard: Dashboard,
  organizations: Organizations,
  employees: Employees,
  warehouse: WarehouseProducts,
  warehouse_requests: WarehouseRequests,
  store: StoreSection,
  fleet: Fleet,
  delivery: Delivery,
  sales: Sales,
  customers: Customers,
  vacation: Vacation,
  reports: Reports,
  debt_report: DebtReport,
  unsold_products: UnsoldProducts,
  customer_orders_staff: CustomerOrderRequests,
};

export default function MainLayout() {
  const { user, logout, theme, toggleTheme, companyName, logoPath } = useApp();
  const [activeSection, setActiveSection] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return <Navigate to="/login" replace />;
  if (user.user_type === 'customer') return <Navigate to="/customer" replace />;

  const getSections = () => {
    if (['director', 'deputy_director', 'accountant'].includes(user.role)) {
      return OFFICE_SECTIONS.filter((s) => hasPermission(user, s.perm));
    }
    const allowed = ROLE_SECTIONS[user.role] || ['dashboard'];
    return OFFICE_SECTIONS.filter((s) => allowed.includes(s.id));
  };

  const sections = getSections();
  const ActiveComponent = SECTION_MAP[activeSection] || Dashboard;

  return (
    <div className="main-layout">
      <header className="main-header">
        <div className="header-left">
          {logoPath ? (
            <img src={logoPath} alt="Логотип" className="logo-img" />
          ) : (
            <div className="logo">📦</div>
          )}
          <div>
            <div className="company-name">{companyName}</div>
            <div className="company-sub">Управление складом</div>
          </div>
        </div>
        <div className="header-right">
          <button className="icon-btn mobile-menu-btn" onClick={() => setSidebarOpen(!sidebarOpen)} title="Меню">
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <NotificationsModal />
          <div className="user-info">
            <span className="user-name">{user.full_name}</span>
            <span className="user-role">{getRoleLabel(user.role, user.role_display)}</span>
          </div>
          <button className="icon-btn" onClick={toggleTheme} title={theme === 'light' ? 'Ночной режим' : 'Дневной режим'}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button className="icon-btn logout-btn" onClick={() => { logout(); window.location.href = '/login'; }} title="Выйти">
            <LogOut size={18} /> Выйти
          </button>
        </div>
      </header>

      <div className="main-body">
        <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
          <nav>
            {sections.map((s) => (
              <button
                key={s.id}
                className={`sidebar-item ${activeSection === s.id ? 'active' : ''}`}
                onClick={() => { setActiveSection(s.id); setSidebarOpen(false); }}
              >
                {s.label}
              </button>
            ))}
          </nav>
        </aside>
        {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
        <main className="work-area">
          <ActiveComponent />
        </main>
      </div>
    </div>
  );
}
