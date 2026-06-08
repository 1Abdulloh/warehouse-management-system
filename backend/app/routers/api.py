from datetime import datetime, date
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    SystemConfig, Director, Organization, Role, Employee, Product, ProductCategory,
    Vehicle, Delivery, Sale, Customer, Notification, VacationRequest,
    DamageReport, DailyReport, StoreRequest, EngineerTask, StoreInventory, EmployeePenalty,
    CustomerOrder, DebtPayment, UnsoldProductAlert,
)
from app.schemas import *
from app.auth import (
    get_current_user, require_director, require_permission,
    hash_password, verify_password, create_access_token, init_default_roles, get_role_display,
)
from app.services.setup_service import perform_initial_setup
from app.services.qr_service import generate_qr_code
from app.services.delivery_service import recommend_vehicle, validate_fulfill, get_available_crew
from app.services.inventory_service import add_to_store, deduct_from_store, get_store_inventory_list
from app.services.permissions_service import (
    can_view_vacation, can_approve_vacation, vacation_notify_roles, can_see_notification,
)
from app.services.product_import_service import import_products_from_json
from app.services.unsold_service import check_unsold_products, resolve_unsold_alert
from app.services.debt_service import build_all_debt_report, build_customer_debt_ledger, generate_debt_pdf

router = APIRouter()

_db_path: Path | None = None
_qr_dir: Path | None = None


def _employee_to_out(e, db: Session, show_password: bool = False) -> EmployeeOut:
    role = db.query(Role).filter(Role.id == e.role_id).first()
    org = db.query(Organization).filter(Organization.id == e.organization_id).first() if e.organization_id else None
    return EmployeeOut(
        id=e.id, full_name=e.full_name, role_id=e.role_id,
        role=role.name if role else "",
        role_name=role.display_name if role else "",
        phone=e.phone, organization_id=e.organization_id,
        organization_name=org.name if org else e.workplace_other,
        workplace_other=e.workplace_other, salary=e.salary,
        email=e.email, address=e.address, login=e.login,
        password_plain=e.password_plain if show_password else None,
        penalty_points=e.penalty_points or 0,
        extra_info=e.extra_info or {}, is_active=e.is_active, is_blocked=e.is_blocked,
    )


def set_paths(db_path: Path):
    global _db_path, _qr_dir
    _db_path = db_path
    _qr_dir = db_path.parent / "qr_codes"


def _enrich_sale_items(db: Session, items: list) -> list:
    result = []
    for item in items:
        pid = item.get("product_id")
        product = db.query(Product).filter(Product.id == pid).first() if pid else None
        result.append({
            **item,
            "product_name": product.name if product else f"Товар #{pid}",
            "unit": product.unit if product else "шт",
        })
    return result


def _sale_to_dict(db: Session, sale: Sale) -> dict:
    cashier = db.query(Employee).filter(Employee.id == sale.cashier_id).first() if sale.cashier_id else None
    customer = db.query(Customer).filter(Customer.id == sale.customer_id).first() if sale.customer_id else None
    return {
        "id": sale.id,
        "receipt_number": sale.receipt_number,
        "total_amount": sale.total_amount,
        "sale_date": sale.sale_date,
        "store_id": sale.store_id,
        "cashier_name": cashier.full_name if cashier else "—",
        "customer_name": customer.full_name if customer else ("Гость" if sale.is_guest_customer else "—"),
        "is_guest_customer": bool(sale.is_guest_customer),
        "is_credit": bool(sale.is_credit),
        "paid_amount": sale.paid_amount or 0,
        "items": _enrich_sale_items(db, sale.items or []),
    }


def _build_daily_receipts(db: Session, sales: list) -> list:
    receipts = []
    for i, s in enumerate(sales, start=1):
        receipts.append({
            "id": s.id,
            "number": s.receipt_number,
            "display_number": f"Чек №{i}",
            "amount": s.total_amount,
            "time": s.sale_date,
            "items": _enrich_sale_items(db, s.items or []),
            "cashier_name": _sale_to_dict(db, s)["cashier_name"],
        })
    return receipts


# --- System ---
@router.get("/system/status")
def system_status(db: Session = Depends(get_db)):
    config = db.query(SystemConfig).first()
    return {
        "initialized": config.is_initialized if config else False,
        "company_name": config.company_name if config else None,
        "logo_path": config.logo_path if config else None,
    }


@router.patch("/system/company")
def update_company(data: CompanyUpdate, db: Session = Depends(get_db), user=Depends(require_director)):
    config = db.query(SystemConfig).first()
    if not config:
        raise HTTPException(status_code=404, detail="Конфигурация не найдена")
    if data.company_name is not None:
        config.company_name = data.company_name
    if data.logo_path is not None:
        config.logo_path = data.logo_path
    db.commit()
    return {"success": True, "company_name": config.company_name, "logo_path": config.logo_path}


@router.put("/director/profile")
def update_director_profile(data: DirectorProfileUpdate, db: Session = Depends(get_db), user=Depends(require_director)):
    director = db.query(Director).filter(Director.id == user["id"]).first()
    if not director:
        raise HTTPException(status_code=404)
    if data.full_name is not None:
        director.full_name = data.full_name
    if data.phone is not None:
        director.phone = data.phone
    if data.email is not None:
        director.email = data.email
    if data.birth_date is not None:
        director.birth_date = data.birth_date
    if data.login is not None:
        existing = db.query(Director).filter(Director.login == data.login, Director.id != director.id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Логин уже занят")
        director.login = data.login
    if data.password is not None:
        director.password_hash = hash_password(data.password)
    db.commit()
    return {"success": True, "full_name": director.full_name, "login": director.login}


@router.post("/system/check-path", response_model=FileLocationResponse)
def check_path(data: FileLocationCheck):
    path = Path(data.path)
    filename = data.filename.strip()
    suggestions = []

    if not filename:
        return FileLocationResponse(
            valid=False,
            message="Имя файла не может быть пустым",
            suggestions=["Укажите имя файла, например: warehouse_data"],
        )

    if not path.exists():
        try:
            path.mkdir(parents=True, exist_ok=True)
        except OSError as e:
            suggestions.append(f"Создайте папку вручную: {path}")
            suggestions.append("Или выберите другую папку через кнопку «Обзор»")
            return FileLocationResponse(
                valid=False,
                message=f"Не удалось создать папку: {e}",
                suggestions=suggestions,
            )

    if not path.is_dir():
        return FileLocationResponse(
            valid=False,
            message="Указанный путь не является папкой",
            suggestions=["Выберите папку, а не файл"],
        )

    db_file = path / f"{filename}.db"
    if db_file.exists():
        return FileLocationResponse(
            valid=False,
            message=f"Файл «{filename}.db» уже существует в этой папке",
            suggestions=[
                "Выберите другое имя файла",
                "Выберите другую папку",
                f"Удалите существующий файл: {db_file}",
            ],
        )

    return FileLocationResponse(valid=True, message="Путь доступен для сохранения")


@router.post("/system/setup")
def initial_setup(setup: InitialSetup, db: Session = Depends(get_db)):
    check = check_path(FileLocationCheck(path=setup.db_path, filename=setup.db_filename))
    if not check.valid:
        raise HTTPException(status_code=400, detail=check.message)

    config = db.query(SystemConfig).first()
    if config and config.is_initialized:
        raise HTTPException(status_code=400, detail="Система уже инициализирована")

    qr_path = Path(setup.db_path) / "qr_codes"
    result = perform_initial_setup(db, setup, qr_path)
    return result


@router.post("/system/init-db")
def init_database(data: FileLocationCheck):
    global _db_path, _qr_dir
    from app.database import init_db
    db_path = Path(data.path) / f"{data.filename}.db"
    init_db(db_path)
    _db_path = db_path
    _qr_dir = db_path.parent / "qr_codes"
    return {"success": True, "db_path": str(db_path)}


# --- Auth ---
@router.post("/auth/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    director = db.query(Director).filter(Director.login == data.login).first()
    if director and verify_password(data.password, director.password_hash):
        token = create_access_token({"user_id": director.id, "user_type": "director"})
        return TokenResponse(
            access_token=token,
            user_type="director",
            user_id=director.id,
            full_name=director.full_name,
            role="director",
            role_display=get_role_display("director"),
            permissions=[
                "dashboard", "organizations", "employees", "warehouse", "store",
                "fleet", "delivery", "sales", "vacation", "reports", "settings"
            ],
        )

    emp = db.query(Employee).filter(Employee.login == data.login).first()
    if emp and verify_password(data.password, emp.password_hash):
        if emp.is_blocked:
            raise HTTPException(status_code=403, detail="Аккаунт заблокирован")
        if not emp.is_active:
            raise HTTPException(status_code=403, detail="Аккаунт деактивирован")
        role = db.query(Role).filter(Role.id == emp.role_id).first()
        token = create_access_token({"user_id": emp.id, "user_type": "employee"})
        perms = list(role.permissions if role else [])
        if role and role.name == "accountant" and "debt_report" not in perms:
            perms.append("debt_report")
        return TokenResponse(
            access_token=token,
            user_type="employee",
            user_id=emp.id,
            full_name=emp.full_name,
            role=role.name if role else "unknown",
            role_display=role.display_name if role else "Неизвестно",
            permissions=perms,
        )

    customer = db.query(Customer).filter(Customer.login == data.login).first()
    if not customer:
        customer = db.query(Customer).filter(Customer.phone == data.login).first()
    if customer and customer.password_hash and verify_password(data.password, customer.password_hash):
        token = create_access_token({"user_id": customer.id, "user_type": "customer"})
        return TokenResponse(
            access_token=token,
            user_type="customer",
            user_id=customer.id,
            full_name=customer.full_name,
            role="customer",
            role_display="Покупатель",
            permissions=["customer_orders"],
            store_id=customer.store_id,
        )

    raise HTTPException(status_code=401, detail="Неверный логин или пароль")


@router.get("/auth/me", response_model=UserInfo)
def me(user=Depends(get_current_user)):
    return UserInfo(
        id=user["id"],
        full_name=user["full_name"],
        role=user["role"],
        role_display=user["role_display"],
        permissions=user["permissions"],
        user_type=user["user_type"],
    )


# --- Organizations ---
@router.get("/organizations", response_model=list[OrganizationOut])
def list_organizations(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(Organization).all()


@router.post("/organizations", response_model=OrganizationOut)
def create_organization(
    data: OrganizationCreate,
    db: Session = Depends(get_db),
    user=Depends(require_director),
):
    if data.org_type == "store" and data.store_id:
        existing = db.query(Organization).filter(Organization.store_id == data.store_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Магазин с таким ID уже существует")
    org = Organization(
        org_type=data.org_type,
        name=data.name,
        address=data.address,
        surface_area=data.surface_area,
        volume=data.volume,
        store_id=data.store_id,
        working_hours=data.working_hours,
        zones=[z.model_dump() for z in data.zones],
    )
    db.add(org)
    db.commit()
    db.refresh(org)
    return org


@router.put("/organizations/{org_id}", response_model=OrganizationOut)
def update_organization(
    org_id: int, data: OrganizationCreate,
    db: Session = Depends(get_db), user=Depends(require_director),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Организация не найдена")
    for k, v in data.model_dump().items():
        if k == "zones":
            setattr(org, k, [z if isinstance(z, dict) else z.model_dump() for z in data.zones])
        else:
            setattr(org, k, v)
    db.commit()
    db.refresh(org)
    return org


@router.patch("/organizations/{org_id}/zones", response_model=OrganizationOut)
def update_warehouse_zones(
    org_id: int, data: WarehouseZonesUpdate,
    db: Session = Depends(get_db), user=Depends(require_director),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404)
    if org.org_type != "warehouse":
        raise HTTPException(status_code=400, detail="Зоны можно редактировать только для склада")
    org.zones = [z.model_dump() for z in data.zones]
    db.commit()
    db.refresh(org)
    return org


@router.delete("/organizations/{org_id}")
def delete_organization(org_id: int, db: Session = Depends(get_db), user=Depends(require_director)):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404)
    db.delete(org)
    db.commit()
    return {"success": True}


# --- Roles ---
@router.get("/roles", response_model=list[RoleOut])
def list_roles(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(Role).all()


@router.post("/roles", response_model=RoleOut)
def create_role(data: RoleCreate, db: Session = Depends(get_db), user=Depends(require_director)):
    role = Role(name=data.name, display_name=data.display_name, permissions=data.permissions, is_system=False)
    db.add(role)
    db.commit()
    db.refresh(role)
    return role


# --- Employees ---
@router.get("/employees", response_model=list[EmployeeOut])
def list_employees(db: Session = Depends(get_db), user=Depends(get_current_user)):
    show_pw = user.get("role") == "director"
    employees = db.query(Employee).all()
    return [_employee_to_out(e, db, show_password=show_pw) for e in employees]


@router.post("/employees", response_model=EmployeeOut)
def create_employee(data: EmployeeCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    role = user.get("role")
    if role not in ("director", "deputy_director", "warehouse_manager", "store_manager"):
        raise HTTPException(status_code=403, detail="Недостаточно прав для добавления сотрудников")

    existing = db.query(Employee).filter(Employee.login == data.login).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Логин «{data.login}» уже занят. Выберите другой логин.")

    emp = Employee(
        full_name=data.full_name, role_id=data.role_id, phone=data.phone,
        organization_id=data.organization_id if data.organization_id else None,
        workplace_other=data.workplace_other,
        salary=data.salary, email=data.email, address=data.address,
        login=data.login, password_hash=hash_password(data.password),
        password_plain=data.password if user.get("role") == "director" else None,
        extra_info=data.extra_info,
    )
    db.add(emp)
    db.commit()
    db.refresh(emp)
    return _employee_to_out(emp, db, show_password=user.get("role") == "director")


@router.put("/employees/{emp_id}", response_model=EmployeeOut)
def update_employee(emp_id: int, data: EmployeeUpdate, db: Session = Depends(get_db), user=Depends(require_director)):
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404)
    updates = data.model_dump(exclude_unset=True)
    if "login" in updates:
        existing = db.query(Employee).filter(Employee.login == updates["login"], Employee.id != emp_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Логин уже занят")
    if "password" in updates:
        emp.password_hash = hash_password(updates.pop("password"))
        if user.get("role") == "director":
            emp.password_plain = data.password
    for k, v in updates.items():
        if k == "organization_id" and v == 0:
            v = None
        setattr(emp, k, v)
    db.commit()
    db.refresh(emp)
    return _employee_to_out(emp, db, show_password=user.get("role") == "director")


@router.delete("/employees/{emp_id}")
def delete_employee(emp_id: int, db: Session = Depends(get_db), user=Depends(require_director)):
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404)
    db.delete(emp)
    db.commit()
    return {"success": True}


# --- Products ---
@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(ProductCategory).all()


@router.post("/categories", response_model=CategoryOut)
def create_category(data: CategoryCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    cat = ProductCategory(name=data.name, parent_id=data.parent_id)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.get("/products", response_model=list[ProductOut])
def list_products(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(Product).all()


@router.post("/products", response_model=ProductOut)
def create_product(data: ProductCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    product = Product(**data.model_dump())
    db.add(product)
    db.flush()
    qr_dir = _qr_dir or Path("qr_codes")
    code, path = generate_qr_code(product.id, product.name, qr_dir)
    product.qr_code = code
    product.qr_image_path = path
    db.commit()
    db.refresh(product)
    return product


@router.get("/products/qr/{qr_code}")
def get_product_by_qr(qr_code: str, store_id: int | None = None, db: Session = Depends(get_db), user=Depends(get_current_user)):
    product = db.query(Product).filter(Product.qr_code == qr_code).first()
    if not product:
        raise HTTPException(status_code=404, detail="Товар не найден")
    if store_id:
        inv = db.query(StoreInventory).filter(
            StoreInventory.store_id == store_id, StoreInventory.product_id == product.id
        ).first()
        if not inv or inv.quantity <= 0:
            raise HTTPException(status_code=400, detail="Этого товара нет в магазине. Дождитесь доставки.")
        return {
            "id": product.id, "name": product.name, "unit": product.unit,
            "price": product.price, "qr_code": product.qr_code,
            "store_quantity": inv.quantity,
        }
    return product


@router.put("/products/{product_id}", response_model=ProductOut)
def update_product(product_id: int, data: ProductUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404)
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(product, k, v)
    db.commit()
    db.refresh(product)
    return product


@router.delete("/products/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db), user=Depends(require_director)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404)
    db.delete(product)
    db.commit()
    return {"success": True}


@router.post("/products/import-json")
def import_products_json(data: ProductImportRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "warehouse_manager"):
        raise HTTPException(status_code=403, detail="Недостаточно прав")
    qr_dir = _qr_dir or Path("qr_codes")
    items = [p.model_dump() for p in data.products]
    return import_products_from_json(db, items, qr_dir)


@router.get("/products/export-json")
def export_products_json(db: Session = Depends(get_db), user=Depends(get_current_user)):
    products = db.query(Product).all()
    result = []
    for p in products:
        cat_name = None
        if p.category_id:
            cat = db.query(ProductCategory).filter(ProductCategory.id == p.category_id).first()
            cat_name = cat.name if cat else None
        result.append({
            "name": p.name, "category": cat_name, "unit": p.unit, "quantity": p.quantity,
            "price": p.price, "width_cm": p.width_cm, "depth_cm": p.depth_cm,
            "height_cm": p.height_cm, "weight_kg": p.weight_kg,
            "storage_zone": p.storage_zone, "needs_refrigeration": p.needs_refrigeration,
            "qr_code": p.qr_code,
        })
    return {"products": result}


@router.put("/categories/{cat_id}", response_model=CategoryOut)
def update_category(cat_id: int, data: CategoryCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    cat = db.query(ProductCategory).filter(ProductCategory.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404)
    cat.name = data.name
    cat.parent_id = data.parent_id
    db.commit()
    db.refresh(cat)
    return cat


@router.delete("/categories/{cat_id}")
def delete_category(cat_id: int, db: Session = Depends(get_db), user=Depends(require_director)):
    cat = db.query(ProductCategory).filter(ProductCategory.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404)
    db.delete(cat)
    db.commit()
    return {"success": True}


# --- Vehicles ---
@router.get("/vehicles", response_model=list[VehicleOut])
def list_vehicles(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(Vehicle).all()


@router.post("/vehicles", response_model=VehicleOut)
def create_vehicle(data: VehicleCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    v = Vehicle(**data.model_dump())
    db.add(v)
    db.commit()
    db.refresh(v)
    return v


@router.put("/vehicles/{vehicle_id}", response_model=VehicleOut)
def update_vehicle(vehicle_id: int, data: VehicleUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    v = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not v:
        raise HTTPException(status_code=404)
    for k, val in data.model_dump(exclude_unset=True).items():
        setattr(v, k, val)
    db.commit()
    db.refresh(v)
    return v


@router.delete("/vehicles/{vehicle_id}")
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db), user=Depends(require_director)):
    v = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not v:
        raise HTTPException(status_code=404)
    db.delete(v)
    db.commit()
    return {"success": True}


# --- Deliveries ---
@router.get("/deliveries", response_model=list[DeliveryOut])
def list_deliveries(db: Session = Depends(get_db), user=Depends(get_current_user)):
    q = db.query(Delivery).order_by(Delivery.created_at.desc())
    if user.get("role") == "driver":
        q = q.filter(Delivery.driver_id == user["id"])
    elif user.get("role") == "loader":
        q = q.filter(Delivery.loader_id == user["id"])
    return q.all()


@router.get("/deliveries/available-crew")
def available_crew(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return get_available_crew(db)


@router.post("/deliveries/recommend")
def recommend_delivery_vehicle(items: list[dict], db: Session = Depends(get_db), user=Depends(get_current_user)):
    return recommend_vehicle(db, items)


@router.post("/deliveries", response_model=DeliveryOut)
def create_delivery(data: DeliveryCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    warehouse = db.query(Organization).filter(Organization.org_type == "warehouse").first()
    delivery = Delivery(
        from_org_id=warehouse.id if warehouse else None,
        to_org_id=data.to_org_id,
        items=data.items,
        vehicle_id=data.vehicle_id,
        driver_id=data.driver_id,
        loader_id=data.loader_id,
        store_request_id=data.store_request_id,
        status="pending",
    )
    db.add(delivery)
    db.commit()
    db.refresh(delivery)
    return delivery


@router.patch("/deliveries/{delivery_id}/assign")
def assign_delivery(delivery_id: int, data: DeliveryAssign, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "warehouse_manager"):
        raise HTTPException(status_code=403)
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404)
    d.loader_id = data.loader_id
    d.driver_id = data.driver_id
    d.vehicle_id = data.vehicle_id
    d.warehouse_comment = data.warehouse_comment
    db.commit()
    loader = db.query(Employee).filter(Employee.id == data.loader_id).first()
    driver = db.query(Employee).filter(Employee.id == data.driver_id).first()
    db.add(Notification(
        title="Назначена погрузка",
        message=f"Грузчик {loader.full_name if loader else ''} и водитель {driver.full_name if driver else ''} назначены на доставку #{delivery_id}",
        source="warehouse",
        target_roles=["loader", "driver", "warehouse_manager"],
    ))
    db.commit()
    return {"success": True}


@router.patch("/deliveries/{delivery_id}/depart")
def depart_delivery(delivery_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404)
    if user.get("role") == "driver" and d.driver_id != user["id"]:
        raise HTTPException(status_code=403, detail="Эта доставка назначена другому водителю")
    if d.status != "pending":
        raise HTTPException(status_code=400, detail="Доставка уже принята или завершена")
    active = (
        db.query(Delivery)
        .filter(Delivery.driver_id == d.driver_id, Delivery.status == "in_transit", Delivery.id != d.id)
        .first()
    )
    if active:
        raise HTTPException(status_code=400, detail="Сначала завершите текущую доставку")
    for item in d.items or []:
        product = db.query(Product).filter(Product.id == item.get("product_id")).first()
        qty = item.get("quantity", 1)
        if product and product.quantity < qty:
            raise HTTPException(status_code=400, detail=f"На складе недостаточно: {product.name}")
        if product:
            product.quantity -= qty
    d.status = "in_transit"
    d.departure_time = datetime.utcnow()
    if d.vehicle_id:
        v = db.query(Vehicle).filter(Vehicle.id == d.vehicle_id).first()
        if v:
            v.status = "in_use"
    db.commit()
    return {"success": True}


@router.patch("/deliveries/{delivery_id}/complete")
def complete_delivery(delivery_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404)
    if user.get("role") == "driver" and d.driver_id != user["id"]:
        raise HTTPException(status_code=403, detail="Эта доставка назначена другому водителю")
    if d.status != "in_transit":
        raise HTTPException(status_code=400, detail="Доставка ещё не принята или уже завершена")
    d.status = "completed"
    d.arrival_time = datetime.utcnow()
    if d.vehicle_id:
        v = db.query(Vehicle).filter(Vehicle.id == d.vehicle_id).first()
        if v:
            v.status = "available"
    db.commit()
    return {"success": True, "message": "Товар доставлен"}


@router.patch("/deliveries/{delivery_id}/receive")
def receive_delivery(delivery_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404)
    if d.store_received:
        return {"success": True, "message": "Уже получено"}
    for item in d.items or []:
        add_to_store(db, d.to_org_id, item.get("product_id"), item.get("quantity", 1))
    d.store_received = True
    db.commit()
    return {"success": True}


# --- Store Requests ---
@router.get("/store-requests", response_model=list[StoreRequestOut])
def list_store_requests(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(StoreRequest).order_by(StoreRequest.created_at.desc()).all()


@router.post("/store-requests", response_model=StoreRequestOut)
def create_store_request(data: StoreRequestCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    req = StoreRequest(store_id=data.store_id, items=data.items)
    db.add(req)
    db.commit()
    db.refresh(req)
    db.add(Notification(
        title="Заявка от магазина",
        message=f"Новая заявка на товары от магазина #{data.store_id}",
        source="store",
        target_roles=["warehouse_manager", "director", "deputy_director"],
    ))
    db.commit()
    return req


@router.patch("/store-requests/{req_id}/respond")
def respond_store_request(req_id: int, response: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "warehouse_manager"):
        raise HTTPException(status_code=403)
    req = db.query(StoreRequest).filter(StoreRequest.id == req_id).first()
    if not req:
        raise HTTPException(status_code=404)
    req.warehouse_response = response.get("comment", "")
    req.status = response.get("status", "processed")
    db.commit()
    return {"success": True}


@router.post("/store-requests/{req_id}/fulfill")
def fulfill_store_request(req_id: int, data: StoreRequestFulfill, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "warehouse_manager"):
        raise HTTPException(status_code=403)
    req = db.query(StoreRequest).filter(StoreRequest.id == req_id).first()
    if not req:
        raise HTTPException(status_code=404)
    validate_fulfill(db, req.items or [], data.loader_id, data.driver_id, data.vehicle_id)
    warehouse = db.query(Organization).filter(Organization.org_type == "warehouse").first()
    delivery = Delivery(
        from_org_id=warehouse.id if warehouse else None,
        to_org_id=req.store_id,
        items=req.items,
        vehicle_id=data.vehicle_id,
        driver_id=data.driver_id,
        loader_id=data.loader_id,
        store_request_id=req.id,
        warehouse_comment=data.warehouse_comment,
        status="pending",
    )
    req.status = "in_delivery"
    req.warehouse_response = data.warehouse_comment or "Заказ принят, назначены грузчик и водитель"
    db.add(delivery)
    db.flush()
    loader = db.query(Employee).filter(Employee.id == data.loader_id).first()
    driver = db.query(Employee).filter(Employee.id == data.driver_id).first()
    db.add(Notification(
        title="Назначена работа — погрузка",
        message=f"Грузчик {loader.full_name if loader else ''}: погрузка для доставки #{delivery.id}.",
        source="warehouse",
        target_roles=[],
        target_employee_id=data.loader_id,
    ))
    db.add(Notification(
        title="Назначена доставка",
        message=f"Водитель {driver.full_name if driver else ''}: доставка в магазин. Доставка #{delivery.id}.",
        source="warehouse",
        target_roles=[],
        target_employee_id=data.driver_id,
    ))
    db.commit()
    db.refresh(delivery)
    return {"success": True, "delivery_id": delivery.id}


# --- Sales ---
@router.post("/sales", response_model=SaleOut)
def create_sale(data: SaleCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    total = sum(item.price * item.quantity for item in data.items)
    receipt = f"R-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"

    if data.is_credit and (data.is_guest_customer or not data.customer_id):
        raise HTTPException(status_code=400, detail="Покупка в долг доступна только зарегистрированным клиентам")

    paid = data.paid_amount if data.paid_amount is not None else (0 if data.is_credit else total)
    if paid < 0 or paid > total:
        raise HTTPException(status_code=400, detail="Некорректная сумма оплаты")

    for item in data.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        name = product.name if product else "товар"
        if not deduct_from_store(db, data.store_id, item.product_id, item.quantity):
            raise HTTPException(
                status_code=400,
                detail=f"«{name}» нет в магазине или недостаточно. Дождитесь доставки со склада.",
            )

    cashier_id = user["id"] if user["user_type"] == "employee" else None
    sale = Sale(
        store_id=data.store_id,
        cashier_id=cashier_id,
        customer_id=None if data.is_guest_customer else data.customer_id,
        is_guest_customer=data.is_guest_customer,
        is_credit=data.is_credit,
        paid_amount=paid,
        receipt_number=receipt,
        items=[i.model_dump() for i in data.items],
        total_amount=total,
    )
    db.add(sale)
    db.commit()
    db.refresh(sale)
    return _sale_to_dict(db, sale)


@router.get("/sales/dates")
def sales_dates(store_id: int | None = None, db: Session = Depends(get_db), user=Depends(get_current_user)):
    q = db.query(Sale.sale_date).order_by(Sale.sale_date.desc())
    if store_id:
        q = q.filter(Sale.store_id == store_id)
    sales = q.all()
    dates = sorted({s.sale_date.date().isoformat() for s in sales if s.sale_date}, reverse=True)
    return dates


@router.get("/sales/by-date")
def sales_by_date(date_str: str, store_id: int | None = None, db: Session = Depends(get_db), user=Depends(get_current_user)):
    try:
        target = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Неверный формат даты")
    start = datetime.combine(target, datetime.min.time())
    end = datetime.combine(target, datetime.max.time())
    q = db.query(Sale).filter(Sale.sale_date >= start, Sale.sale_date <= end).order_by(Sale.sale_date)
    if store_id:
        q = q.filter(Sale.store_id == store_id)
    return [_sale_to_dict(db, s) for s in q.all()]


@router.get("/sales/today")
def today_sales(store_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    today = date.today()
    sales = db.query(Sale).filter(
        Sale.store_id == store_id,
        Sale.sale_date >= datetime.combine(today, datetime.min.time()),
    ).order_by(Sale.sale_date).all()
    return {
        "count": len(sales),
        "total": sum(s.total_amount for s in sales),
        "receipts": _build_daily_receipts(db, sales),
    }


@router.get("/sales/history")
def sales_history(store_id: int | None = None, db: Session = Depends(get_db), user=Depends(get_current_user)):
    q = db.query(Sale).order_by(Sale.sale_date.desc())
    if store_id:
        q = q.filter(Sale.store_id == store_id)
    sales = q.limit(200).all()
    return [_sale_to_dict(db, s) for s in sales]


@router.get("/sales/{sale_id}")
def get_sale(sale_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    sale = db.query(Sale).filter(Sale.id == sale_id).first()
    if not sale:
        raise HTTPException(status_code=404)
    return _sale_to_dict(db, sale)


@router.get("/store-inventory")
def list_store_inventory(store_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return get_store_inventory_list(db, store_id)


# --- Notifications ---
@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(db: Session = Depends(get_db), user=Depends(get_current_user)):
    all_notifs = db.query(Notification).order_by(Notification.created_at.desc()).all()
    return [n for n in all_notifs if can_see_notification(db, user, n)]


@router.post("/notifications", response_model=NotificationOut)
def create_notification(data: NotificationCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    n = Notification(**data.model_dump(), sender_id=user["id"] if user["user_type"] == "employee" else None)
    db.add(n)
    db.commit()
    db.refresh(n)
    return n


@router.patch("/notifications/{notif_id}/reply")
def reply_notification(notif_id: int, data: NotificationReply, db: Session = Depends(get_db), user=Depends(get_current_user)):
    n = db.query(Notification).filter(Notification.id == notif_id).first()
    if not n:
        raise HTTPException(status_code=404)
    n.reply_comment = data.reply_comment
    n.is_read = True
    db.commit()
    return {"success": True}


@router.delete("/notifications/{notif_id}")
def delete_notification(notif_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    n = db.query(Notification).filter(Notification.id == notif_id).first()
    if not n:
        raise HTTPException(status_code=404)
    db.delete(n)
    db.commit()
    return {"success": True}


# --- Vacation ---
@router.get("/vacations", response_model=list[VacationOut])
def list_vacations(db: Session = Depends(get_db), user=Depends(get_current_user)):
    vacations = db.query(VacationRequest).order_by(VacationRequest.created_at.desc()).all()
    result = []
    for v in vacations:
        if not can_view_vacation(db, user, v.employee_id):
            continue
        emp = db.query(Employee).filter(Employee.id == v.employee_id).first()
        result.append(VacationOut(
            id=v.id, employee_id=v.employee_id,
            employee_name=emp.full_name if emp else "",
            start_date=v.start_date, end_date=v.end_date,
            reason=v.reason, status=v.status, manager_comment=v.manager_comment,
        ))
    return result


@router.post("/vacations", response_model=VacationOut)
def create_vacation(data: VacationCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user["user_type"] != "employee":
        raise HTTPException(status_code=400, detail="Заявку может подать только сотрудник")
    emp = db.query(Employee).filter(Employee.id == user["id"]).first()
    v = VacationRequest(
        employee_id=user["id"], start_date=data.start_date,
        end_date=data.end_date, reason=data.reason,
    )
    db.add(v)
    db.flush()
    roles, org_id = vacation_notify_roles(db, emp)
    db.add(Notification(
        title="Заявка на отпуск",
        message=f"{user['full_name']} просит отпуск с {data.start_date} по {data.end_date}. Причина: {data.reason or '—'}",
        source="office",
        target_roles=roles,
        target_org_id=org_id,
        sender_id=user["id"],
    ))
    db.add(Notification(
        title="Ваша заявка отправлена",
        message=f"Заявка на отпуск с {data.start_date} по {data.end_date} отправлена руководству. Ожидайте ответа.",
        source="office",
        target_roles=[],
        target_employee_id=user["id"],
        sender_id=user["id"],
    ))
    db.commit()
    db.refresh(v)
    return VacationOut(
        id=v.id, employee_id=v.employee_id, employee_name=user["full_name"],
        start_date=v.start_date, end_date=v.end_date,
        reason=v.reason, status=v.status,
    )


@router.patch("/vacations/{vac_id}")
def update_vacation(vac_id: int, data: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    v = db.query(VacationRequest).filter(VacationRequest.id == vac_id).first()
    if not v:
        raise HTTPException(status_code=404)
    if not can_approve_vacation(db, user, v.employee_id):
        raise HTTPException(status_code=403, detail="Недостаточно прав для решения по этой заявке")
    v.status = data.get("status", v.status)
    v.manager_comment = data.get("manager_comment", v.manager_comment)
    emp = db.query(Employee).filter(Employee.id == v.employee_id).first()
    status_text = "одобрена" if v.status == "approved" else "отклонена" if v.status == "rejected" else v.status
    db.add(Notification(
        title="Решение по отпуску",
        message=f"Ваша заявка на отпуск {status_text}. Комментарий: {v.manager_comment or '—'}",
        source="office",
        target_roles=[],
        target_employee_id=v.employee_id,
        sender_id=emp.id if emp else None,
    ))
    db.commit()
    return {"success": True, "status": v.status}


# --- Damage Reports ---
@router.post("/damage-reports", response_model=DamageOut)
def create_damage(data: DamageCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if not data.product_id:
        raise HTTPException(status_code=400, detail="Выберите товар")
    if data.quantity <= 0:
        raise HTTPException(status_code=400, detail="Укажите количество больше 0")
    reporter_id = user["id"] if user.get("user_type") == "employee" else None
    report = DamageReport(**data.model_dump(), reporter_id=reporter_id)
    db.add(report)
    db.commit()
    db.refresh(report)
    product = db.query(Product).filter(Product.id == report.product_id).first()
    pname = product.name if product else "товар"
    db.add(Notification(
        title="Сообщение о браке",
        message=f"{user.get('full_name', 'Сотрудник')} сообщил о браке: {pname}, кол-во {data.quantity}. {data.comment or ''}",
        source="store",
        target_roles=["store_manager", "director", "deputy_director"],
    ))
    if reporter_id:
        db.add(Notification(
            title="Брак отправлен",
            message=f"Ваше сообщение о браке «{pname}» ({data.quantity} шт.) отправлено руководству.",
            source="store",
            target_employee_id=reporter_id,
            sender_id=reporter_id,
        ))
    db.commit()
    return DamageOut(
        id=report.id, product_id=report.product_id,
        product_name=product.name if product else "",
        quantity=report.quantity, comment=report.comment,
        status=report.status, manager_response=report.manager_response,
    )


@router.patch("/damage-reports/{report_id}")
def respond_damage(report_id: int, data: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    r = db.query(DamageReport).filter(DamageReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=404)
    r.status = data.get("status", "approved")
    r.manager_response = data.get("response", "")
    db.commit()
    return {"success": True}


# --- Reports ---
@router.get("/reports/daily", response_model=list[DailyReportOut])
def list_daily_reports(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(DailyReport).order_by(DailyReport.report_date.desc()).all()


def _upsert_daily_report(db: Session, store_id: int) -> DailyReport:
    today = date.today()
    sales = db.query(Sale).filter(
        Sale.store_id == store_id,
        Sale.sale_date >= datetime.combine(today, datetime.min.time()),
    ).order_by(Sale.sale_date).all()
    receipts = _build_daily_receipts(db, sales)
    report = db.query(DailyReport).filter(
        DailyReport.store_id == store_id,
        DailyReport.report_date == today,
    ).first()
    if report:
        report.total_sales = len(sales)
        report.total_amount = sum(s.total_amount for s in sales)
        report.receipts = receipts
    else:
        report = DailyReport(
            store_id=store_id,
            report_date=today,
            total_sales=len(sales),
            total_amount=sum(s.total_amount for s in sales),
            receipts=receipts,
        )
        db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.post("/reports/daily/generate")
def generate_daily_report(store_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return _upsert_daily_report(db, store_id)


@router.patch("/reports/daily/{report_id}/send")
def send_report_to_office(report_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    r = db.query(DailyReport).filter(DailyReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=404)
    store = db.query(Organization).filter(Organization.id == r.store_id).first()
    store_name = store.name if store else f"Магазин #{r.store_id}"
    r.sent_to_office = True
    receipt_lines = []
    for rec in (r.receipts or [])[:20]:
        num = rec.get("display_number") or rec.get("number", "—")
        receipt_lines.append(f"{num}: {rec.get('amount', 0)} ₽")
    receipts_text = "\n".join(receipt_lines) if receipt_lines else "Продаж не было"
    db.add(Notification(
        title=f"Ежедневный отчёт — {store_name}",
        message=(
            f"Дата: {r.report_date}\n"
            f"Продаж: {r.total_sales} | Сумма: {r.total_amount:.0f} ₽\n\n"
            f"Чеки:\n{receipts_text}"
        ),
        source="store",
        target_roles=["director", "deputy_director", "accountant"],
    ))
    db.commit()
    return {"success": True, "message": "Отчёт отправлен в офис"}


@router.post("/reports/daily/generate-and-send")
def generate_and_send_daily_report(store_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    report = _upsert_daily_report(db, store_id)
    send_report_to_office(report.id, db, user)
    return {"success": True, "report_id": report.id, "message": "Отчёт сформирован и отправлен в офис"}


# --- Customers ---
@router.post("/customers", response_model=CustomerOut)
def register_customer(data: CustomerCreate, db: Session = Depends(get_db)):
    existing = db.query(Customer).filter(Customer.phone == data.phone).first()
    if existing:
        raise HTTPException(status_code=400, detail="Клиент уже зарегистрирован")
    login = data.phone
    c = Customer(
        full_name=data.full_name,
        phone=data.phone,
        email=data.email,
        store_id=data.store_id,
        login=login,
        password_hash=hash_password(data.password),
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@router.get("/customers", response_model=list[CustomerOut])
def list_customers(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(Customer).all()


def _customer_order_out(db: Session, order: CustomerOrder) -> CustomerOrderOut:
    customer = db.query(Customer).filter(Customer.id == order.customer_id).first()
    store = db.query(Organization).filter(Organization.id == order.store_id).first()
    return CustomerOrderOut(
        id=order.id,
        customer_id=order.customer_id,
        customer_name=customer.full_name if customer else "",
        store_id=order.store_id,
        store_name=store.name if store else "",
        order_date=order.order_date,
        items=order.items or [],
        comment=order.comment,
        status=order.status,
        created_at=order.created_at,
    )


@router.get("/customer-orders", response_model=list[CustomerOrderOut])
def list_customer_orders(
    store_id: int | None = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    q = db.query(CustomerOrder).order_by(CustomerOrder.created_at.desc())
    if user.get("user_type") == "customer":
        q = q.filter(CustomerOrder.customer_id == user["id"])
    elif store_id:
        q = q.filter(CustomerOrder.store_id == store_id)
    elif user.get("store_id") and user.get("role") in ("store_manager", "seller"):
        q = q.filter(CustomerOrder.store_id == user["store_id"])
    return [_customer_order_out(db, o) for o in q.all()]


@router.post("/customer-orders", response_model=CustomerOrderOut)
def create_customer_order(
    data: CustomerOrderCreate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.get("user_type") != "customer":
        raise HTTPException(status_code=403, detail="Только клиенты могут оставлять заявки")
    customer = db.query(Customer).filter(Customer.id == user["id"]).first()
    if not customer or not customer.store_id:
        raise HTTPException(status_code=400, detail="Клиент не привязан к магазину")
    order = CustomerOrder(
        customer_id=customer.id,
        store_id=customer.store_id,
        order_date=data.order_date,
        items=[i.model_dump() for i in data.items],
        comment=data.comment,
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    store = db.query(Organization).filter(Organization.id == customer.store_id).first()
    db.add(Notification(
        title=f"Новая заявка от клиента {customer.full_name}",
        message=(
            f"Дата получения: {data.order_date.strftime('%d.%m.%Y')}\n"
            f"Товаров: {len(data.items)}\n"
            f"{data.comment or ''}"
        ),
        source="store",
        target_roles=["store_manager", "seller"],
        target_org_id=customer.store_id,
    ))
    db.commit()
    return _customer_order_out(db, order)


@router.patch("/customer-orders/{order_id}")
def update_customer_order_status(
    order_id: int,
    data: dict,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    order = db.query(CustomerOrder).filter(CustomerOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404)
    status = data.get("status")
    if status not in ("confirmed", "completed", "cancelled"):
        raise HTTPException(status_code=400, detail="Неверный статус")
    order.status = status
    db.commit()
    return {"success": True}


# --- Unsold products ---
@router.get("/unsold-alerts", response_model=list[UnsoldAlertOut])
def list_unsold_alerts(db: Session = Depends(get_db), user=Depends(get_current_user)):
    q = db.query(UnsoldProductAlert).filter(UnsoldProductAlert.status == "pending")
    if user.get("store_id") and user.get("role") in ("store_manager", "seller"):
        q = q.filter(UnsoldProductAlert.store_id == user["store_id"])
    alerts = q.order_by(UnsoldProductAlert.created_at.desc()).all()
    result = []
    for a in alerts:
        product = db.query(Product).filter(Product.id == a.product_id).first()
        store = db.query(Organization).filter(Organization.id == a.store_id).first()
        inv = db.query(StoreInventory).filter(
            StoreInventory.store_id == a.store_id,
            StoreInventory.product_id == a.product_id,
        ).first()
        result.append(UnsoldAlertOut(
            id=a.id, store_id=a.store_id,
            store_name=store.name if store else "",
            product_id=a.product_id,
            product_name=product.name if product else "",
            days_unsold=a.days_unsold, status=a.status,
            quantity=inv.quantity if inv else 0,
            created_at=a.created_at,
        ))
    return result


@router.patch("/unsold-alerts/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    data: UnsoldAlertResolve,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.get("user_type") != "employee":
        raise HTTPException(status_code=403)
    alert = resolve_unsold_alert(db, alert_id, data.action, user["id"])
    if not alert:
        raise HTTPException(status_code=404)
    return {"success": True, "status": alert.status}


@router.post("/unsold-alerts/check")
def trigger_unsold_check(db: Session = Depends(get_db), user=Depends(get_current_user)):
    check_unsold_products(db)
    return {"success": True}


# --- Debt ---
@router.get("/debts/report")
def debt_report(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "accountant"):
        raise HTTPException(status_code=403)
    return build_all_debt_report(db)


@router.get("/debts/report/pdf")
def debt_report_pdf(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "accountant"):
        raise HTTPException(status_code=403)
    config = db.query(SystemConfig).first()
    company = config.company_name if config else "Моя компания"
    pdf_bytes = generate_debt_pdf(db, company)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=debt_report.pdf"},
    )


@router.get("/debts/customer/{customer_id}")
def customer_debt(customer_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return build_customer_debt_ledger(db, customer_id)


@router.post("/debts/payments", response_model=DebtPaymentOut)
def create_debt_payment(
    data: DebtPaymentCreate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.get("role") not in ("director", "deputy_director", "accountant", "store_manager", "seller"):
        raise HTTPException(status_code=403)
    customer = db.query(Customer).filter(Customer.id == data.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404)
    payment = DebtPayment(
        customer_id=data.customer_id,
        amount=data.amount,
        comment=data.comment,
        created_by_id=user["id"] if user.get("user_type") == "employee" else None,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return DebtPaymentOut(
        id=payment.id, customer_id=payment.customer_id,
        customer_name=customer.full_name, amount=payment.amount,
        comment=payment.comment, payment_date=payment.payment_date,
    )


@router.get("/store-products/public")
def public_store_products(store_id: int, db: Session = Depends(get_db)):
    return get_store_inventory_list(db, store_id)


# --- Engineer ---
@router.get("/engineer/tasks", response_model=list[EngineerTaskOut])
def list_engineer_tasks(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return db.query(EngineerTask).all()


@router.post("/engineer/tasks", response_model=EngineerTaskOut)
def create_engineer_task(data: EngineerTaskCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    task = EngineerTask(engineer_id=user["id"], **data.model_dump())
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.patch("/engineer/tasks/{task_id}/complete")
def complete_engineer_task(task_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    task = db.query(EngineerTask).filter(EngineerTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404)
    task.status = "completed"
    task.completed_at = datetime.utcnow()
    db.commit()
    return {"success": True}


# --- Penalties ---
@router.get("/penalties", response_model=list[PenaltyOut])
def list_penalties(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "warehouse_manager", "store_manager"):
        raise HTTPException(status_code=403)
    penalties = db.query(EmployeePenalty).order_by(EmployeePenalty.created_at.desc()).all()
    result = []
    for p in penalties:
        emp = db.query(Employee).filter(Employee.id == p.employee_id).first()
        author_name = ""
        if p.author_id:
            author = db.query(Employee).filter(Employee.id == p.author_id).first()
            author_name = author.full_name if author else ""
        elif p.author_director_id:
            d = db.query(Director).filter(Director.id == p.author_director_id).first()
            author_name = d.full_name if d else "Директор"
        result.append(PenaltyOut(
            id=p.id, employee_id=p.employee_id,
            employee_name=emp.full_name if emp else "",
            comment=p.comment, penalty_points=p.penalty_points,
            author_name=author_name, created_at=p.created_at,
        ))
    return result


@router.post("/penalties", response_model=PenaltyOut)
def create_penalty(data: PenaltyCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.get("role") not in ("director", "deputy_director", "warehouse_manager", "store_manager"):
        raise HTTPException(status_code=403)
    emp = db.query(Employee).filter(Employee.id == data.employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    penalty = EmployeePenalty(
        employee_id=data.employee_id,
        comment=data.comment,
        penalty_points=data.penalty_points,
        author_id=user["id"] if user["user_type"] == "employee" else None,
        author_director_id=user["id"] if user["user_type"] == "director" else None,
    )
    emp.penalty_points = (emp.penalty_points or 0) + data.penalty_points
    db.add(penalty)
    db.commit()
    db.refresh(penalty)
    author_name = user["full_name"]
    return PenaltyOut(
        id=penalty.id, employee_id=penalty.employee_id,
        employee_name=emp.full_name, comment=penalty.comment,
        penalty_points=penalty.penalty_points, author_name=author_name,
        created_at=penalty.created_at,
    )
