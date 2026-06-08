import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { getRoleLabel } from '../utils/helpers';

interface AppContextType {
  user: User | null;
  setUser: (u: User | null) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  companyName: string;
  setCompanyName: (n: string) => void;
  logoPath: string | null;
  setLogoPath: (p: string | null) => void;
  logout: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    (localStorage.getItem('theme') as 'light' | 'dark') || 'light'
  );
  const [companyName, setCompanyName] = useState(() =>
    localStorage.getItem('company_name') || 'Моя компания'
  );
  const [logoPath, setLogoPath] = useState<string | null>(() =>
    localStorage.getItem('logo_path')
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return (
    <AppContext.Provider value={{ user, setUser, theme, toggleTheme, companyName, setCompanyName, logoPath, setLogoPath, logout }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

export function hasPermission(user: User | null, perm: string): boolean {
  if (!user) return false;
  if (user.role === 'director') return true;
  return user.permissions.includes(perm);
}

export const OFFICE_SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', perm: 'dashboard' },
  { id: 'organizations', label: 'Организации', perm: 'organizations' },
  { id: 'employees', label: 'Сотрудники', perm: 'employees' },
  { id: 'warehouse', label: 'Склад-товар', perm: 'warehouse' },
  { id: 'warehouse_requests', label: 'Заявки склада', perm: 'warehouse_requests' },
  { id: 'store', label: 'Магазин', perm: 'store' },
  { id: 'fleet', label: 'Автопарк', perm: 'fleet' },
  { id: 'delivery', label: 'Доставка', perm: 'delivery' },
  { id: 'sales', label: 'Продажи', perm: 'sales' },
  { id: 'customers', label: 'Клиенты', perm: 'customers' },
  { id: 'vacation', label: 'Отпуск', perm: 'vacation' },
  { id: 'reports', label: 'Отчёты', perm: 'reports' },
  { id: 'debt_report', label: 'Взаиморасчёты', perm: 'debt_report' },
  { id: 'unsold_products', label: 'Непродаваемые', perm: 'unsold_products' },
  { id: 'customer_orders_staff', label: 'Заявки клиентов', perm: 'customer_orders_staff' },
];

export const ROLE_SECTIONS: Record<string, string[]> = {
  seller: ['dashboard', 'sales', 'store', 'customers', 'vacation', 'reports', 'unsold_products', 'customer_orders_staff'],
  driver: ['dashboard', 'delivery', 'fleet', 'vacation'],
  warehouse_manager: ['dashboard', 'warehouse', 'warehouse_requests', 'delivery', 'vacation'],
  loader: ['dashboard', 'warehouse', 'delivery', 'vacation'],
  store_manager: ['dashboard', 'store', 'sales', 'customers', 'delivery', 'reports', 'employees', 'vacation', 'unsold_products', 'customer_orders_staff'],
  engineer: ['dashboard', 'vacation'],
  cleaner: ['dashboard', 'vacation'],
};
