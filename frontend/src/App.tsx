import { Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import SetupWizard from './pages/SetupWizard';
import LoginPage from './pages/LoginPage';
import MainLayout from './pages/MainLayout';
import CustomerLayout from './pages/CustomerLayout';
import { systemApi } from './api';

function App() {
  const [initialized, setInitialized] = useState<boolean | null>(null);

  useEffect(() => {
    systemApi.status()
      .then((r) => {
        setInitialized(r.data.initialized);
        if (r.data.company_name) {
          localStorage.setItem('company_name', r.data.company_name);
        }
        if (r.data.logo_path) {
          localStorage.setItem('logo_path', r.data.logo_path);
        }
      })
      .catch(() => setInitialized(false));
  }, []);

  if (initialized === null) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        Загрузка...
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/setup" element={<SetupWizard onComplete={() => setInitialized(true)} />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/app/*" element={<MainLayout />} />
      <Route path="/customer/*" element={<CustomerLayout />} />
      <Route path="*" element={
        <Navigate to={initialized ? '/login' : '/setup'} replace />
      } />
    </Routes>
  );
}

export default App;
