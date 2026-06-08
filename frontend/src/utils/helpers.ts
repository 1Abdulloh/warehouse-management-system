export const ROLE_LABELS: Record<string, string> = {
  director: 'Главный директор',
  deputy_director: 'Заместитель директора',
  accountant: 'Бухгалтер',
  warehouse_manager: 'Руководитель склада',
  loader: 'Грузчик',
  store_manager: 'Руководитель магазина',
  seller: 'Продавец',
  driver: 'Водитель',
  engineer: 'Инженер',
  cleaner: 'Уборщик',
};

export function getRoleLabel(role: string, roleDisplay?: string): string {
  if (roleDisplay && roleDisplay !== role && !roleDisplay.includes('_')) {
    return roleDisplay;
  }
  return ROLE_LABELS[role] || roleDisplay || role;
}

export const emptyEmployeeForm = (roleId = 0) => ({
  full_name: '', role_id: roleId, phone: '', organization_id: 0, workplace_other: '',
  salary: 0, email: '', address: '', login: '', password: '', extra_info: {} as Record<string, string>,
});

export const emptyOrgForm = () => ({
  org_type: 'store', name: '', address: '', store_id: '', working_hours: '', surface_area: 0, volume: 0,
});
