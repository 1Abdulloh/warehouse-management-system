from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import init_db
from app.routers.api import router

app = FastAPI(title=settings.app_name, version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix=settings.api_prefix)

_default_db = settings.data_dir / settings.db_filename
init_db(_default_db)


@app.on_event("startup")
def sync_roles_on_startup():
    from app.database import SessionLocal
    from app.auth import init_default_roles, DEFAULT_ROLES
    from app.models import Role, Customer
    from app.auth import hash_password
    from app.services.unsold_service import check_unsold_products
    db = SessionLocal()
    try:
        init_default_roles(db)
        for r in DEFAULT_ROLES:
            role = db.query(Role).filter(Role.name == r["name"]).first()
            if role:
                role.permissions = r["permissions"]
                role.display_name = r["display_name"]
        for c in db.query(Customer).filter(Customer.password_hash.is_(None)).all():
            c.login = c.phone
            c.password_hash = hash_password("123456")
        db.commit()
        check_unsold_products(db)
    finally:
        db.close()


@app.get("/")
def root():
    return {"message": "Система управления складом", "docs": "/docs"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
