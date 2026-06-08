export interface User {
  id: number;
  full_name: string;
  role: string;
  role_display: string;
  permissions: string[];
  user_type: string;
  store_id?: number;
}

export interface Organization {
  id: number;
  org_type: string;
  name: string;
  address: string;
  surface_area?: number;
  volume?: number;
  store_id?: string;
  working_hours?: string;
  zones?: WarehouseZone[];
}

export interface WarehouseZone {
  name: string;
  surface_area: number;
  volume: number;
  zone_type: string;
}

export interface Employee {
  id: number;
  full_name: string;
  role_id: number;
  role?: string;
  role_name: string;
  phone: string;
  organization_id?: number;
  organization_name?: string;
  workplace_other?: string;
  salary: number;
  email: string;
  address?: string;
  login: string;
  password_plain?: string;
  penalty_points?: number;
  extra_info: Record<string, string>;
  is_active: boolean;
  is_blocked: boolean;
}

export interface Role {
  id: number;
  name: string;
  display_name: string;
  permissions: string[];
  is_system: boolean;
}

export interface Product {
  id: number;
  name: string;
  category_id?: number;
  unit: string;
  quantity: number;
  width_cm?: number;
  depth_cm?: number;
  height_cm?: number;
  weight_kg?: number;
  expiry_from?: string;
  expiry_to?: string;
  storage_zone?: string;
  needs_refrigeration: boolean;
  qr_code?: string;
  qr_image_path?: string;
  price: number;
  extra_packaging: Record<string, number>;
  extra_pallet: Record<string, number>;
}

export interface Category {
  id: number;
  name: string;
  parent_id?: number;
}

export interface Vehicle {
  id: number;
  name: string;
  load_capacity_kg: number;
  cargo_width_cm?: number;
  cargo_depth_cm?: number;
  cargo_height_cm?: number;
  volume_m3?: number;
  fuel_consumption?: number;
  status: string;
}

export interface Delivery {
  id: number;
  status: string;
  from_org_id?: number;
  to_org_id?: number;
  vehicle_id?: number;
  driver_id?: number;
  loader_id?: number;
  items: Array<{ product_id: number; quantity: number; name?: string }>;
  departure_time?: string;
  arrival_time?: string;
  warehouse_comment?: string;
  store_received: boolean;
}

export interface Notification {
  id: number;
  title: string;
  message: string;
  source: string;
  target_roles: string[];
  is_read: boolean;
  reply_comment?: string;
  extra_data?: Record<string, unknown>;
  created_at: string;
}

export interface Vacation {
  id: number;
  employee_id: number;
  employee_name: string;
  start_date: string;
  end_date: string;
  reason?: string;
  status: string;
  manager_comment?: string;
}

export interface SetupData {
  db_path: string;
  db_filename: string;
  company_name: string;
  director: {
    full_name: string;
    birth_date: string;
    phone: string;
    email: string;
    login: string;
    password: string;
  };
  warehouse: {
    address: string;
    surface_area: number;
    volume: number;
    zones: WarehouseZone[];
  };
  store: { address: string; store_id: string };
  office: { address: string; working_hours: string };
}

declare global {
  interface Window {
    electronAPI?: { selectDirectory: () => Promise<string | null> };
  }
}
