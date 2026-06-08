import bcrypt as bcrypt_lib
from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Director, Employee, Role, Customer

pwd_context = None  # legacy placeholder
security = HTTPBearer(auto_error=False)

DEFAULT_ROLES = [
    {"name": "deputy_director", "display_name": "Заместитель директора", "permissions": [
        "dashboard", "organizations", "employees", "warehouse", "warehouse_requests", "store", "fleet",
        "delivery", "sales", "customers", "vacation", "reports", "debt_report", "unsold_products", "customer_orders_staff"
    ]},
    {"name": "accountant", "display_name": "Бухгалтер", "permissions": [
        "dashboard", "organizations", "employees", "warehouse", "store", "fleet",
        "delivery", "sales", "customers", "vacation", "reports", "debt_report"
    ]},
    {"name": "warehouse_manager", "display_name": "Руководитель склада", "permissions": [
        "dashboard", "warehouse", "delivery", "warehouse_requests", "vacation"
    ]},
    {"name": "loader", "display_name": "Грузчик", "permissions": ["dashboard", "warehouse", "delivery", "vacation"]},
    {"name": "store_manager", "display_name": "Руководитель магазина", "permissions": [
        "dashboard", "store", "sales", "customers", "delivery", "employees_local", "vacation", "reports", "unsold_products", "customer_orders_staff"
    ]},
    {"name": "seller", "display_name": "Продавец", "permissions": ["dashboard", "sales", "store", "customers", "vacation", "reports", "unsold_products", "customer_orders_staff"]},
    {"name": "driver", "display_name": "Водитель", "permissions": ["dashboard", "delivery", "fleet", "vacation"]},
    {"name": "engineer", "display_name": "Инженер", "permissions": ["dashboard", "engineer", "vacation"]},
    {"name": "cleaner", "display_name": "Уборщик", "permissions": ["dashboard", "vacation"]},
]

ROLE_DISPLAY = {r["name"]: r["display_name"] for r in DEFAULT_ROLES}
ROLE_DISPLAY["director"] = "Главный директор"


def get_role_display(role_name: str) -> str:
    return ROLE_DISPLAY.get(role_name, role_name)

OFFICE_ROLES = {"director", "deputy_director", "accountant"}


def hash_password(password: str) -> str:
    return bcrypt_lib.hashpw(password.encode('utf-8'), bcrypt_lib.gensalt()).decode('utf-8')


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt_lib.checkpw(plain.encode('utf-8'), hashed.encode('utf-8'))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=settings.access_token_expire_minutes))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    except JWTError:
        raise HTTPException(status_code=401, detail="Недействительный токен")


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
):
    if not credentials:
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    payload = decode_token(credentials.credentials)
    user_type = payload.get("user_type")
    user_id = payload.get("user_id")
    if user_type == "director":
        user = db.query(Director).filter(Director.id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="Пользователь не найден")
        return {
            "id": user.id,
            "full_name": user.full_name,
            "role": "director",
            "role_display": "Главный директор",
            "permissions": [
                "dashboard", "organizations", "employees", "warehouse", "store",
                "fleet", "delivery", "sales", "vacation", "reports", "settings", "debt_report"
            ],
            "user_type": "director",
        }
    if user_type == "customer":
        customer = db.query(Customer).filter(Customer.id == user_id).first()
        if not customer:
            raise HTTPException(status_code=401, detail="Клиент не найден")
        return {
            "id": customer.id,
            "full_name": customer.full_name,
            "role": "customer",
            "role_display": "Покупатель",
            "permissions": ["customer_orders"],
            "user_type": "customer",
            "store_id": customer.store_id,
        }
    emp = db.query(Employee).filter(Employee.id == user_id).first()
    if not emp or emp.is_blocked or not emp.is_active:
        raise HTTPException(status_code=401, detail="Пользователь заблокирован или не найден")
    role = db.query(Role).filter(Role.id == emp.role_id).first()
    perms = list(role.permissions if role else [])
    if role and role.name == "accountant" and "debt_report" not in perms:
        perms.append("debt_report")
    return {
        "id": emp.id,
        "full_name": emp.full_name,
        "role": role.name if role else "unknown",
        "role_display": role.display_name if role else "Неизвестно",
        "permissions": perms,
        "user_type": "employee",
        "store_id": emp.organization_id,
    }


def require_permission(permission: str):
    def checker(user=Depends(get_current_user)):
        if permission not in user.get("permissions", []) and user.get("role") != "director":
            raise HTTPException(status_code=403, detail="Недостаточно прав")
        return user
    return checker


def require_director(user=Depends(get_current_user)):
    if user.get("role") != "director":
        raise HTTPException(status_code=403, detail="Только главный директор может выполнить это действие")
    return user


def init_default_roles(db: Session):
    for r in DEFAULT_ROLES:
        existing = db.query(Role).filter(Role.name == r["name"]).first()
        if not existing:
            db.add(Role(
                name=r["name"],
                display_name=r["display_name"],
                permissions=r["permissions"],
                is_system=True,
            ))
    db.commit()
