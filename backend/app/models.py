from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, Date, Text, ForeignKey, JSON
)
from sqlalchemy.orm import relationship
from app.database import Base


class SystemConfig(Base):
    __tablename__ = "system_config"

    id = Column(Integer, primary_key=True)
    db_path = Column(String(500), nullable=False)
    db_name = Column(String(200), nullable=False)
    logo_path = Column(String(500))
    company_name = Column(String(200))
    is_initialized = Column(Boolean, default=False)
    theme = Column(String(20), default="light")
    created_at = Column(DateTime, default=datetime.utcnow)


class Director(Base):
    __tablename__ = "directors"

    id = Column(Integer, primary_key=True)
    full_name = Column(String(200), nullable=False)
    birth_date = Column(Date, nullable=False)
    phone = Column(String(50), nullable=False)
    email = Column(String(200), nullable=False)
    login = Column(String(100), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True)
    org_type = Column(String(50), nullable=False)  # warehouse, store, office
    name = Column(String(200), nullable=False)
    address = Column(String(500), nullable=False)
    surface_area = Column(Float)  # m2
    volume = Column(Float)  # m3
    store_id = Column(String(50), unique=True)  # for stores
    working_hours = Column(String(100))  # for office
    zones = Column(JSON, default=list)  # warehouse zones
    created_at = Column(DateTime, default=datetime.utcnow)

    employees = relationship("Employee", back_populates="organization")


class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    display_name = Column(String(200), nullable=False)
    permissions = Column(JSON, default=list)
    is_system = Column(Boolean, default=True)


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True)
    full_name = Column(String(200), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    phone = Column(String(50), nullable=False)
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    workplace_other = Column(String(200))
    salary = Column(Float, default=0)
    email = Column(String(200), nullable=False)
    address = Column(String(500))
    login = Column(String(100), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    password_plain = Column(String(100))
    penalty_points = Column(Integer, default=0)
    extra_info = Column(JSON, default=dict)
    is_active = Column(Boolean, default=True)
    is_blocked = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    role = relationship("Role")
    organization = relationship("Organization", back_populates="employees")


class StoreInventory(Base):
    __tablename__ = "store_inventory"

    id = Column(Integer, primary_key=True)
    store_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Float, default=0)
    stocked_at = Column(DateTime, default=datetime.utcnow)
    last_sold_at = Column(DateTime)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class EmployeePenalty(Base):
    __tablename__ = "employee_penalties"

    id = Column(Integer, primary_key=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("employees.id"))
    author_director_id = Column(Integer, ForeignKey("directors.id"))
    comment = Column(Text, nullable=False)
    penalty_points = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)


class ProductCategory(Base):
    __tablename__ = "product_categories"

    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    parent_id = Column(Integer, ForeignKey("product_categories.id"))
    created_at = Column(DateTime, default=datetime.utcnow)

    children = relationship("ProductCategory", backref="parent", remote_side=[id])
    products = relationship("Product", back_populates="category")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True)
    name = Column(String(300), nullable=False)
    category_id = Column(Integer, ForeignKey("product_categories.id"))
    unit = Column(String(20), default="шт")  # шт/кг/л
    quantity = Column(Float, default=0)
    width_cm = Column(Float)
    depth_cm = Column(Float)
    height_cm = Column(Float)
    weight_kg = Column(Float)
    expiry_from = Column(Date)
    expiry_to = Column(Date)
    storage_zone = Column(String(100))
    needs_refrigeration = Column(Boolean, default=False)
    qr_code = Column(String(500), unique=True)
    qr_image_path = Column(String(500))
    extra_packaging = Column(JSON, default=dict)
    extra_pallet = Column(JSON, default=dict)
    price = Column(Float, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    category = relationship("ProductCategory", back_populates="products")


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    load_capacity_kg = Column(Float, nullable=False)
    cargo_width_cm = Column(Float)
    cargo_depth_cm = Column(Float)
    cargo_height_cm = Column(Float)
    volume_m3 = Column(Float)
    fuel_consumption = Column(Float)  # л/100
    status = Column(String(50), default="available")  # available, in_use, maintenance
    created_at = Column(DateTime, default=datetime.utcnow)


class Delivery(Base):
    __tablename__ = "deliveries"

    id = Column(Integer, primary_key=True)
    status = Column(String(50), default="pending")  # pending, in_transit, completed
    from_org_id = Column(Integer, ForeignKey("organizations.id"))
    to_org_id = Column(Integer, ForeignKey("organizations.id"))
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"))
    driver_id = Column(Integer, ForeignKey("employees.id"))
    loader_id = Column(Integer, ForeignKey("employees.id"))
    store_request_id = Column(Integer, ForeignKey("store_requests.id"))
    items = Column(JSON, default=list)
    departure_time = Column(DateTime)
    arrival_time = Column(DateTime)
    warehouse_comment = Column(Text)
    store_received = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class StoreRequest(Base):
    __tablename__ = "store_requests"

    id = Column(Integer, primary_key=True)
    store_id = Column(Integer, ForeignKey("organizations.id"))
    items = Column(JSON, default=list)
    status = Column(String(50), default="pending")
    warehouse_response = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, primary_key=True)
    store_id = Column(Integer, ForeignKey("organizations.id"))
    cashier_id = Column(Integer, ForeignKey("employees.id"))
    customer_id = Column(Integer, ForeignKey("customers.id"))
    is_guest_customer = Column(Boolean, default=False)
    is_credit = Column(Boolean, default=False)
    paid_amount = Column(Float, default=0)
    receipt_number = Column(String(100), unique=True)
    items = Column(JSON, default=list)
    total_amount = Column(Float, default=0)
    sale_date = Column(DateTime, default=datetime.utcnow)


class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True)
    full_name = Column(String(200), nullable=False)
    phone = Column(String(50), unique=True, nullable=False)
    email = Column(String(200))
    login = Column(String(100), unique=True)
    password_hash = Column(String(255))
    store_id = Column(Integer, ForeignKey("organizations.id"))
    registered_at = Column(DateTime, default=datetime.utcnow)


class CustomerOrder(Base):
    __tablename__ = "customer_orders"

    id = Column(Integer, primary_key=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    store_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    order_date = Column(Date, nullable=False)
    items = Column(JSON, default=list)
    comment = Column(Text)
    status = Column(String(50), default="pending")  # pending, confirmed, completed, cancelled
    created_at = Column(DateTime, default=datetime.utcnow)


class DebtPayment(Base):
    __tablename__ = "debt_payments"

    id = Column(Integer, primary_key=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    amount = Column(Float, nullable=False)
    comment = Column(Text)
    payment_date = Column(DateTime, default=datetime.utcnow)
    created_by_id = Column(Integer, ForeignKey("employees.id"))


class UnsoldProductAlert(Base):
    __tablename__ = "unsold_product_alerts"

    id = Column(Integer, primary_key=True)
    store_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    days_unsold = Column(Integer, default=2)
    status = Column(String(50), default="pending")  # pending, markdown, remove, ok
    resolved_by_id = Column(Integer, ForeignKey("employees.id"))
    resolved_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True)
    title = Column(String(300), nullable=False)
    message = Column(Text, nullable=False)
    source = Column(String(50))  # warehouse, store, office
    target_roles = Column(JSON, default=list)
    target_org_id = Column(Integer, ForeignKey("organizations.id"))
    target_employee_id = Column(Integer, ForeignKey("employees.id"))
    sender_id = Column(Integer, ForeignKey("employees.id"))
    is_read = Column(Boolean, default=False)
    reply_comment = Column(Text)
    extra_data = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)


class VacationRequest(Base):
    __tablename__ = "vacation_requests"

    id = Column(Integer, primary_key=True)
    employee_id = Column(Integer, ForeignKey("employees.id"))
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    reason = Column(Text)
    status = Column(String(50), default="pending")  # pending, approved, rejected
    manager_comment = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class DamageReport(Base):
    __tablename__ = "damage_reports"

    id = Column(Integer, primary_key=True)
    product_id = Column(Integer, ForeignKey("products.id"))
    store_id = Column(Integer, ForeignKey("organizations.id"))
    reporter_id = Column(Integer, ForeignKey("employees.id"))
    quantity = Column(Float)
    comment = Column(Text)
    status = Column(String(50), default="pending")
    manager_response = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class DailyReport(Base):
    __tablename__ = "daily_reports"

    id = Column(Integer, primary_key=True)
    store_id = Column(Integer, ForeignKey("organizations.id"))
    report_date = Column(Date, nullable=False)
    total_sales = Column(Integer, default=0)
    total_amount = Column(Float, default=0)
    receipts = Column(JSON, default=list)
    sent_to_office = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class EngineerTask(Base):
    __tablename__ = "engineer_tasks"

    id = Column(Integer, primary_key=True)
    engineer_id = Column(Integer, ForeignKey("employees.id"))
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    task_type = Column(String(100))
    description = Column(Text)
    status = Column(String(50), default="pending")
    completed_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
