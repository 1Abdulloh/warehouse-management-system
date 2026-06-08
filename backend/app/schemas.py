from datetime import datetime, date
from typing import Optional, List, Any
from pydantic import BaseModel, EmailStr, Field


# --- Setup ---
class FileLocationCheck(BaseModel):
    path: str
    filename: str


class FileLocationResponse(BaseModel):
    valid: bool
    message: str
    suggestions: List[str] = []


class WarehouseZone(BaseModel):
    name: str
    surface_area: float
    volume: float
    zone_type: str = "standard"  # standard, refrigerator, cold


class SetupWarehouse(BaseModel):
    address: str
    surface_area: float
    volume: float
    zones: List[WarehouseZone] = []


class SetupStore(BaseModel):
    address: str
    store_id: str


class SetupOffice(BaseModel):
    address: str
    working_hours: str


class SetupDirector(BaseModel):
    full_name: str
    birth_date: date
    phone: str
    email: EmailStr
    login: str = "director"
    password: str = "director123"


class InitialSetup(BaseModel):
    db_path: str
    db_filename: str
    company_name: str = "Моя компания"
    director: SetupDirector
    warehouse: SetupWarehouse
    store: SetupStore
    office: SetupOffice


# --- Auth ---
class LoginRequest(BaseModel):
    login: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_type: str
    user_id: int
    full_name: str
    role: str
    role_display: str = ""
    permissions: List[str] = []
    store_id: Optional[int] = None


class UserInfo(BaseModel):
    id: int
    full_name: str
    role: str
    role_display: str
    permissions: List[str]
    user_type: str


# --- Organization ---
class OrganizationCreate(BaseModel):
    org_type: str
    name: str
    address: str
    surface_area: Optional[float] = None
    volume: Optional[float] = None
    store_id: Optional[str] = None
    working_hours: Optional[str] = None
    zones: List[WarehouseZone] = []


class OrganizationOut(BaseModel):
    id: int
    org_type: str
    name: str
    address: str
    surface_area: Optional[float]
    volume: Optional[float]
    store_id: Optional[str]
    working_hours: Optional[str]
    zones: List[Any] = []

    class Config:
        from_attributes = True


# --- Employee ---
class EmployeeCreate(BaseModel):
    full_name: str
    role_id: int
    phone: str
    organization_id: Optional[int] = None
    workplace_other: Optional[str] = None
    salary: float = 0
    email: EmailStr
    address: Optional[str] = None
    login: str
    password: str
    extra_info: dict = {}


class EmployeeUpdate(BaseModel):
    full_name: Optional[str] = None
    role_id: Optional[int] = None
    phone: Optional[str] = None
    organization_id: Optional[int] = None
    workplace_other: Optional[str] = None
    salary: Optional[float] = None
    email: Optional[EmailStr] = None
    address: Optional[str] = None
    login: Optional[str] = None
    password: Optional[str] = None
    extra_info: Optional[dict] = None
    is_active: Optional[bool] = None
    is_blocked: Optional[bool] = None


class EmployeeOut(BaseModel):
    id: int
    full_name: str
    role_id: int
    role: str = ""
    role_name: str = ""
    phone: str
    organization_id: Optional[int]
    organization_name: Optional[str] = None
    workplace_other: Optional[str]
    salary: float
    email: str
    address: Optional[str]
    login: str
    password_plain: Optional[str] = None
    penalty_points: int = 0
    extra_info: dict = {}
    is_active: bool
    is_blocked: bool

    class Config:
        from_attributes = True


class RoleCreate(BaseModel):
    name: str
    display_name: str
    permissions: List[str] = []


class RoleOut(BaseModel):
    id: int
    name: str
    display_name: str
    permissions: List[str]
    is_system: bool

    class Config:
        from_attributes = True


# --- Product ---
class ProductCreate(BaseModel):
    name: str
    category_id: Optional[int] = None
    unit: str = "шт"
    quantity: float = 0
    width_cm: Optional[float] = None
    depth_cm: Optional[float] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    expiry_from: Optional[date] = None
    expiry_to: Optional[date] = None
    storage_zone: Optional[str] = None
    needs_refrigeration: bool = False
    price: float = 0
    extra_packaging: dict = {}
    extra_pallet: dict = {}


class ProductOut(BaseModel):
    id: int
    name: str
    category_id: Optional[int]
    unit: str
    quantity: float
    width_cm: Optional[float]
    depth_cm: Optional[float]
    height_cm: Optional[float]
    weight_kg: Optional[float]
    expiry_from: Optional[date]
    expiry_to: Optional[date]
    storage_zone: Optional[str]
    needs_refrigeration: bool
    qr_code: Optional[str]
    qr_image_path: Optional[str]
    price: float
    extra_packaging: dict = {}
    extra_pallet: dict = {}

    class Config:
        from_attributes = True


class CategoryCreate(BaseModel):
    name: str
    parent_id: Optional[int] = None


class CategoryOut(BaseModel):
    id: int
    name: str
    parent_id: Optional[int]

    class Config:
        from_attributes = True


# --- Vehicle ---
class VehicleCreate(BaseModel):
    name: str
    load_capacity_kg: float
    cargo_width_cm: Optional[float] = None
    cargo_depth_cm: Optional[float] = None
    cargo_height_cm: Optional[float] = None
    volume_m3: Optional[float] = None
    fuel_consumption: Optional[float] = None
    status: str = "available"


class VehicleOut(BaseModel):
    id: int
    name: str
    load_capacity_kg: float
    cargo_width_cm: Optional[float]
    cargo_depth_cm: Optional[float]
    cargo_height_cm: Optional[float]
    volume_m3: Optional[float]
    fuel_consumption: Optional[float]
    status: str

    class Config:
        from_attributes = True


# --- Delivery ---
class DeliveryCreate(BaseModel):
    to_org_id: int
    items: List[dict]
    vehicle_id: Optional[int] = None
    driver_id: Optional[int] = None
    loader_id: Optional[int] = None
    store_request_id: Optional[int] = None


class DeliveryAssign(BaseModel):
    loader_id: int
    driver_id: int
    vehicle_id: int
    warehouse_comment: Optional[str] = None


class StoreRequestFulfill(BaseModel):
    loader_id: int
    driver_id: int
    vehicle_id: int
    warehouse_comment: Optional[str] = None


class DeliveryOut(BaseModel):
    id: int
    status: str
    from_org_id: Optional[int]
    to_org_id: Optional[int]
    vehicle_id: Optional[int]
    driver_id: Optional[int]
    loader_id: Optional[int] = None
    store_request_id: Optional[int] = None
    items: List[Any]
    departure_time: Optional[datetime]
    arrival_time: Optional[datetime]
    warehouse_comment: Optional[str]
    store_received: bool

    class Config:
        from_attributes = True


class VehicleRecommendation(BaseModel):
    vehicle_id: int
    vehicle_name: str
    fits: bool
    total_weight: float
    total_volume: float
    message: str


# --- Sale ---
class SaleItem(BaseModel):
    product_id: int
    quantity: float
    price: float


class SaleCreate(BaseModel):
    store_id: int
    items: List[SaleItem]
    customer_id: Optional[int] = None
    is_guest_customer: bool = False
    is_credit: bool = False
    paid_amount: Optional[float] = None
    qr_scan: Optional[str] = None


class SaleOut(BaseModel):
    id: int
    receipt_number: str
    total_amount: float
    items: List[Any]
    sale_date: datetime
    store_id: Optional[int] = None
    cashier_name: Optional[str] = None
    customer_name: Optional[str] = None
    is_guest_customer: bool = False
    is_credit: bool = False
    paid_amount: float = 0

    class Config:
        from_attributes = True


# --- Notification ---
class NotificationCreate(BaseModel):
    title: str
    message: str
    source: str = "office"
    target_roles: List[str] = []


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    source: str
    target_roles: List[str]
    is_read: bool
    reply_comment: Optional[str]
    extra_data: dict = {}
    created_at: datetime

    class Config:
        from_attributes = True


class NotificationReply(BaseModel):
    reply_comment: str


# --- Vacation ---
class VacationCreate(BaseModel):
    start_date: date
    end_date: date
    reason: Optional[str] = None


class VacationOut(BaseModel):
    id: int
    employee_id: int
    employee_name: str = ""
    start_date: date
    end_date: date
    reason: Optional[str]
    status: str
    manager_comment: Optional[str]

    class Config:
        from_attributes = True


# --- Damage ---
class DamageCreate(BaseModel):
    product_id: int
    store_id: int
    quantity: float
    comment: str


class DamageOut(BaseModel):
    id: int
    product_id: int
    product_name: str = ""
    quantity: float
    comment: str
    status: str
    manager_response: Optional[str]

    class Config:
        from_attributes = True


# --- Customer ---
class CustomerCreate(BaseModel):
    full_name: str
    phone: str
    email: Optional[str] = None
    store_id: int
    password: str = "123456"


class CustomerLogin(BaseModel):
    login: str
    password: str


class CustomerOut(BaseModel):
    id: int
    full_name: str
    phone: str
    email: Optional[str]
    store_id: Optional[int] = None
    login: Optional[str] = None
    registered_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CustomerOrderItem(BaseModel):
    product_id: int
    product_name: str
    quantity: float
    price: float


class CustomerOrderCreate(BaseModel):
    order_date: date
    items: List[CustomerOrderItem]
    comment: Optional[str] = None


class CustomerOrderOut(BaseModel):
    id: int
    customer_id: int
    customer_name: str = ""
    store_id: int
    store_name: str = ""
    order_date: date
    items: List[Any]
    comment: Optional[str]
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class DebtPaymentCreate(BaseModel):
    customer_id: int
    amount: float
    comment: Optional[str] = None


class DebtPaymentOut(BaseModel):
    id: int
    customer_id: int
    customer_name: str = ""
    amount: float
    comment: Optional[str]
    payment_date: datetime

    class Config:
        from_attributes = True


class UnsoldAlertOut(BaseModel):
    id: int
    store_id: int
    store_name: str = ""
    product_id: int
    product_name: str = ""
    days_unsold: int
    status: str
    quantity: float = 0
    created_at: datetime

    class Config:
        from_attributes = True


class UnsoldAlertResolve(BaseModel):
    action: str  # markdown, remove, ok


# --- Store Request ---
class StoreRequestCreate(BaseModel):
    store_id: int
    items: List[dict]


class StoreRequestOut(BaseModel):
    id: int
    store_id: int
    items: List[Any]
    status: str
    warehouse_response: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# --- Report ---
class DailyReportOut(BaseModel):
    id: int
    store_id: int
    report_date: date
    total_sales: int
    total_amount: float
    receipts: List[Any]
    sent_to_office: bool

    class Config:
        from_attributes = True


# --- Engineer ---
class EngineerTaskCreate(BaseModel):
    organization_id: int
    task_type: str
    description: str


class EngineerTaskOut(BaseModel):
    id: int
    task_type: str
    description: str
    status: str
    organization_id: int

    class Config:
        from_attributes = True


# --- Company / Director ---
class CompanyUpdate(BaseModel):
    company_name: Optional[str] = None
    logo_path: Optional[str] = None


class DirectorProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    login: Optional[str] = None
    password: Optional[str] = None
    birth_date: Optional[date] = None


class WarehouseZonesUpdate(BaseModel):
    zones: List[WarehouseZone]


class StoreInventoryOut(BaseModel):
    id: int
    store_id: int
    product_id: int
    product_name: str = ""
    unit: str = "шт"
    price: float = 0
    qr_code: Optional[str] = None
    quantity: float

    class Config:
        from_attributes = True


class PenaltyCreate(BaseModel):
    employee_id: int
    comment: str
    penalty_points: int = 1


class PenaltyOut(BaseModel):
    id: int
    employee_id: int
    employee_name: str = ""
    comment: str
    penalty_points: int
    author_name: str = ""
    created_at: datetime

    class Config:
        from_attributes = True


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    category_id: Optional[int] = None
    unit: Optional[str] = None
    quantity: Optional[float] = None
    width_cm: Optional[float] = None
    depth_cm: Optional[float] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    expiry_from: Optional[date] = None
    expiry_to: Optional[date] = None
    storage_zone: Optional[str] = None
    needs_refrigeration: Optional[bool] = None
    price: Optional[float] = None
    extra_packaging: Optional[dict] = None
    extra_pallet: Optional[dict] = None


class VehicleUpdate(BaseModel):
    name: Optional[str] = None
    load_capacity_kg: Optional[float] = None
    cargo_width_cm: Optional[float] = None
    cargo_depth_cm: Optional[float] = None
    cargo_height_cm: Optional[float] = None
    volume_m3: Optional[float] = None
    fuel_consumption: Optional[float] = None
    status: Optional[str] = None


class ProductImportItem(BaseModel):
    name: str
    unit: str = "шт"
    quantity: float = 0
    category: Optional[str] = None
    width_cm: Optional[float] = None
    depth_cm: Optional[float] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    storage_zone: Optional[str] = None
    needs_refrigeration: bool = False
    price: float = 0
    expiry_from: Optional[date] = None
    expiry_to: Optional[date] = None


class ProductImportRequest(BaseModel):
    products: List[ProductImportItem]
