from pathlib import Path
from sqlalchemy.orm import Session

from app.models import (
    SystemConfig, Director, Organization, Role, Employee,
    ProductCategory, Product, Notification,
)
from app.auth import hash_password, init_default_roles
from app.schemas import InitialSetup
from app.services.qr_service import generate_qr_code


DEFAULT_CATEGORIES = {
    "Фрукты": ["Цитрусовые", "Ягоды", "Тропические"],
    "Напитки": ["Газированные", "Соки", "Вода"],
    "Бахчевые культуры": ["Арбузы", "Дыни", "Тыква"],
    "Строительные товары": ["Крепёж", "Инструменты"],
    "Хлебобулочные изделия": ["Хлеб", "Булочки", "Выпечка"],
    "Овощи": [
        "Помидоры", "Огурцы", "Картофель", "Морковь"
    ],
}

TOMATO_VARIETIES = [
    "Помидор черри", "Азербайджанский помидор", "Узбекский помидор",
    "Жёлтый помидор", "Розовый помидор", "Биф-томат", "Рoma",
    "Сливовидный", "Грушевидный", "Коктейльный", "Бычье сердце",
    "Черри жёлтый", "Черри красный", "Медовый", "Сладкий миллион",
]


def seed_categories(db: Session):
    for cat_name, subcats in DEFAULT_CATEGORIES.items():
        parent = ProductCategory(name=cat_name)
        db.add(parent)
        db.flush()
        for sub in subcats:
            db.add(ProductCategory(name=sub, parent_id=parent.id))
        if cat_name == "Овощи":
            tomato = db.query(ProductCategory).filter(
                ProductCategory.name == "Помидоры", ProductCategory.parent_id == parent.id
            ).first()
            if tomato:
                for variety in TOMATO_VARIETIES:
                    db.add(ProductCategory(name=variety, parent_id=tomato.id))
    db.commit()


def perform_initial_setup(db: Session, setup: InitialSetup, qr_dir: Path) -> dict:
    init_default_roles(db)

    director = Director(
        full_name=setup.director.full_name,
        birth_date=setup.director.birth_date,
        phone=setup.director.phone,
        email=setup.director.email,
        login=setup.director.login,
        password_hash=hash_password(setup.director.password),
    )
    db.add(director)

    warehouse = Organization(
        org_type="warehouse",
        name="Склад",
        address=setup.warehouse.address,
        surface_area=setup.warehouse.surface_area,
        volume=setup.warehouse.volume,
        zones=[z.model_dump() for z in setup.warehouse.zones],
    )
    db.add(warehouse)

    store = Organization(
        org_type="store",
        name=f"Магазин {setup.store.store_id}",
        address=setup.store.address,
        store_id=setup.store.store_id,
    )
    db.add(store)

    office = Organization(
        org_type="office",
        name="Офис",
        address=setup.office.address,
        working_hours=setup.office.working_hours,
    )
    db.add(office)

    config = SystemConfig(
        db_path=setup.db_path,
        db_name=setup.db_filename,
        company_name=setup.company_name,
        is_initialized=True,
    )
    db.add(config)

    db.commit()
    seed_categories(db)

    db.add(Notification(
        title="Добро пожаловать!",
        message="Система успешно настроена. Начните добавлять сотрудников и товары.",
        source="office",
        target_roles=["director", "deputy_director", "accountant"],
    ))
    db.commit()

    return {"success": True, "director_id": director.id}
