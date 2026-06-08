from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

_engine = None
SessionLocal = None


class Base(DeclarativeBase):
    pass


def _run_migrations(engine):
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    if "employees" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("employees")}
        with engine.begin() as conn:
            if "password_plain" not in cols:
                conn.execute(text("ALTER TABLE employees ADD COLUMN password_plain VARCHAR(100)"))
            if "penalty_points" not in cols:
                conn.execute(text("ALTER TABLE employees ADD COLUMN penalty_points INTEGER DEFAULT 0"))
    if "deliveries" in insp.get_table_names():
        dcols = {c["name"] for c in insp.get_columns("deliveries")}
        with engine.begin() as conn:
            if "loader_id" not in dcols:
                conn.execute(text("ALTER TABLE deliveries ADD COLUMN loader_id INTEGER"))
            if "store_request_id" not in dcols:
                conn.execute(text("ALTER TABLE deliveries ADD COLUMN store_request_id INTEGER"))
    if "notifications" in insp.get_table_names():
        ncols = {c["name"] for c in insp.get_columns("notifications")}
        with engine.begin() as conn:
            if "target_org_id" not in ncols:
                conn.execute(text("ALTER TABLE notifications ADD COLUMN target_org_id INTEGER"))
            if "target_employee_id" not in ncols:
                conn.execute(text("ALTER TABLE notifications ADD COLUMN target_employee_id INTEGER"))
    if "sales" in insp.get_table_names():
        scols = {c["name"] for c in insp.get_columns("sales")}
        with engine.begin() as conn:
            if "is_guest_customer" not in scols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN is_guest_customer BOOLEAN DEFAULT 0"))
            if "is_credit" not in scols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN is_credit BOOLEAN DEFAULT 0"))
            if "paid_amount" not in scols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN paid_amount FLOAT DEFAULT 0"))
    if "customers" in insp.get_table_names():
        ccols = {c["name"] for c in insp.get_columns("customers")}
        with engine.begin() as conn:
            if "login" not in ccols:
                conn.execute(text("ALTER TABLE customers ADD COLUMN login VARCHAR(100)"))
            if "password_hash" not in ccols:
                conn.execute(text("ALTER TABLE customers ADD COLUMN password_hash VARCHAR(255)"))
    if "store_inventory" in insp.get_table_names():
        icols = {c["name"] for c in insp.get_columns("store_inventory")}
        with engine.begin() as conn:
            if "stocked_at" not in icols:
                conn.execute(text("ALTER TABLE store_inventory ADD COLUMN stocked_at DATETIME"))
            if "last_sold_at" not in icols:
                conn.execute(text("ALTER TABLE store_inventory ADD COLUMN last_sold_at DATETIME"))
    if "notifications" in insp.get_table_names():
        ncols = {c["name"] for c in insp.get_columns("notifications")}
        with engine.begin() as conn:
            if "extra_data" not in ncols:
                conn.execute(text("ALTER TABLE notifications ADD COLUMN extra_data TEXT DEFAULT '{}'"))


def init_db(db_path: Path):
    global _engine, SessionLocal
    db_path.parent.mkdir(parents=True, exist_ok=True)
    _engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    Base.metadata.create_all(bind=_engine)
    _run_migrations(_engine)
    return _engine


def get_db():
    if SessionLocal is None:
        raise RuntimeError("База данных не инициализирована")
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_engine():
    return _engine
