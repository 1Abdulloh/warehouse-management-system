import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;

export const systemApi = {
  status: () => api.get('/system/status'),
  checkPath: (path: string, filename: string) =>
    api.post('/system/check-path', { path, filename }),
  initDb: (path: string, filename: string) =>
    api.post('/system/init-db', { path, filename }),
  setup: (data: unknown) => api.post('/system/setup', data),
  updateCompany: (data: { company_name?: string; logo_path?: string }) =>
    api.patch('/system/company', data),
};

export const directorApi = {
  updateProfile: (data: unknown) => api.put('/director/profile', data),
};

export const authApi = {
  login: (login: string, password: string) =>
    api.post('/auth/login', { login, password }),
  me: () => api.get('/auth/me'),
};

export const orgApi = {
  list: () => api.get('/organizations'),
  create: (data: unknown) => api.post('/organizations', data),
  update: (id: number, data: unknown) => api.put(`/organizations/${id}`, data),
  updateZones: (id: number, zones: unknown[]) => api.patch(`/organizations/${id}/zones`, { zones }),
  delete: (id: number) => api.delete(`/organizations/${id}`),
};

export const employeeApi = {
  list: () => api.get('/employees'),
  create: (data: unknown) => api.post('/employees', data),
  update: (id: number, data: unknown) => api.put(`/employees/${id}`, data),
  delete: (id: number) => api.delete(`/employees/${id}`),
};

export const roleApi = {
  list: () => api.get('/roles'),
  create: (data: unknown) => api.post('/roles', data),
};

export const productApi = {
  list: () => api.get('/products'),
  create: (data: unknown) => api.post('/products', data),
  update: (id: number, data: unknown) => api.put(`/products/${id}`, data),
  delete: (id: number) => api.delete(`/products/${id}`),
  importJson: (data: unknown) => api.post('/products/import-json', data),
  exportJson: () => api.get('/products/export-json'),
  byQr: (qr: string, storeId?: number) =>
    api.get(`/products/qr/${qr}${storeId ? `?store_id=${storeId}` : ''}`),
};

export const storeInventoryApi = {
  list: (storeId: number) => api.get(`/store-inventory?store_id=${storeId}`),
  public: (storeId: number) => api.get(`/store-products/public?store_id=${storeId}`),
};

export const categoryApi = {
  list: () => api.get('/categories'),
  create: (data: unknown) => api.post('/categories', data),
  update: (id: number, data: unknown) => api.put(`/categories/${id}`, data),
  delete: (id: number) => api.delete(`/categories/${id}`),
};

export const vehicleApi = {
  list: () => api.get('/vehicles'),
  create: (data: unknown) => api.post('/vehicles', data),
  update: (id: number, data: unknown) => api.put(`/vehicles/${id}`, data),
  delete: (id: number) => api.delete(`/vehicles/${id}`),
};

export const deliveryApi = {
  list: () => api.get('/deliveries'),
  create: (data: unknown) => api.post('/deliveries', data),
  recommend: (items: unknown[]) => api.post('/deliveries/recommend', items),
  depart: (id: number) => api.patch(`/deliveries/${id}/depart`),
  complete: (id: number) => api.patch(`/deliveries/${id}/complete`),
  receive: (id: number) => api.patch(`/deliveries/${id}/receive`),
};

export const saleApi = {
  create: (data: unknown) => api.post('/sales', data),
  get: (id: number) => api.get(`/sales/${id}`),
  today: (storeId: number) => api.get(`/sales/today?store_id=${storeId}`),
  history: (storeId?: number) => api.get(`/sales/history${storeId ? `?store_id=${storeId}` : ''}`),
  dates: (storeId?: number) => api.get(`/sales/dates${storeId ? `?store_id=${storeId}` : ''}`),
  byDate: (date: string, storeId?: number) =>
    api.get(`/sales/by-date?date_str=${date}${storeId ? `&store_id=${storeId}` : ''}`),
};

export const penaltyApi = {
  list: () => api.get('/penalties'),
  create: (data: unknown) => api.post('/penalties', data),
};

export const notificationApi = {
  list: () => api.get('/notifications'),
  create: (data: unknown) => api.post('/notifications', data),
  reply: (id: number, comment: string) =>
    api.patch(`/notifications/${id}/reply`, { reply_comment: comment }),
  delete: (id: number) => api.delete(`/notifications/${id}`),
};

export const vacationApi = {
  list: () => api.get('/vacations'),
  create: (data: unknown) => api.post('/vacations', data),
  update: (id: number, data: unknown) => api.patch(`/vacations/${id}`, data),
};

export const reportApi = {
  daily: () => api.get('/reports/daily'),
  generate: (storeId: number) => api.post(`/reports/daily/generate?store_id=${storeId}`),
  generateAndSend: (storeId: number) => api.post(`/reports/daily/generate-and-send?store_id=${storeId}`),
  send: (id: number) => api.patch(`/reports/daily/${id}/send`),
};

export const storeRequestApi = {
  list: () => api.get('/store-requests'),
  create: (data: unknown) => api.post('/store-requests', data),
  respond: (id: number, data: unknown) => api.patch(`/store-requests/${id}/respond`, data),
  fulfill: (id: number, data: unknown) => api.post(`/store-requests/${id}/fulfill`, data),
};

export const damageApi = {
  create: (data: unknown) => api.post('/damage-reports', data),
  respond: (id: number, data: unknown) => api.patch(`/damage-reports/${id}`, data),
};

export const customerApi = {
  list: () => api.get('/customers'),
  register: (data: unknown) => api.post('/customers', data),
};

export const customerOrderApi = {
  list: (storeId?: number) => api.get(`/customer-orders${storeId ? `?store_id=${storeId}` : ''}`),
  create: (data: unknown) => api.post('/customer-orders', data),
  updateStatus: (id: number, status: string) => api.patch(`/customer-orders/${id}`, { status }),
};

export const unsoldApi = {
  list: () => api.get('/unsold-alerts'),
  resolve: (id: number, action: string) => api.patch(`/unsold-alerts/${id}/resolve`, { action }),
  check: () => api.post('/unsold-alerts/check'),
};

export const debtApi = {
  report: () => api.get('/debts/report'),
  customer: (id: number) => api.get(`/debts/customer/${id}`),
  addPayment: (data: unknown) => api.post('/debts/payments', data),
  downloadPdf: async () => {
    const token = localStorage.getItem('token');
    const res = await fetch('/api/debts/report/pdf', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Ошибка загрузки PDF');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'debt_report.pdf';
    a.click();
    URL.revokeObjectURL(url);
  },
};

export const engineerApi = {
  list: () => api.get('/engineer/tasks'),
  create: (data: unknown) => api.post('/engineer/tasks', data),
  complete: (id: number) => api.patch(`/engineer/tasks/${id}/complete`),
};
