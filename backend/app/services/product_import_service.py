from pathlib import Path
from sqlalchemy.orm import Session
from app.models import Product, ProductCategory
from app.services.qr_service import generate_qr_code


def import_products_from_json(db: Session, items: list[dict], qr_dir: Path) -> dict:
    created = 0
    errors = []
    for i, item in enumerate(items):
        try:
            name = item.get("name", "").strip()
            if not name:
                errors.append(f"Строка {i + 1}: пустое название")
                continue
            category_id = None
            cat_name = item.get("category")
            if cat_name:
                cat = db.query(ProductCategory).filter(ProductCategory.name == cat_name).first()
                if not cat:
                    cat = ProductCategory(name=cat_name)
                    db.add(cat)
                    db.flush()
                category_id = cat.id
            product = Product(
                name=name,
                category_id=category_id,
                unit=item.get("unit", "шт"),
                quantity=float(item.get("quantity", 0)),
                width_cm=item.get("width_cm"),
                depth_cm=item.get("depth_cm"),
                height_cm=item.get("height_cm"),
                weight_kg=item.get("weight_kg"),
                storage_zone=item.get("storage_zone"),
                needs_refrigeration=bool(item.get("needs_refrigeration", False)),
                price=float(item.get("price", 0)),
                extra_packaging=item.get("extra_packaging", {}),
                extra_pallet=item.get("extra_pallet", {}),
            )
            db.add(product)
            db.flush()
            code, path = generate_qr_code(product.id, product.name, qr_dir)
            product.qr_code = code
            product.qr_image_path = path
            created += 1
        except Exception as e:
            errors.append(f"Строка {i + 1}: {e}")
    db.commit()
    return {"created": created, "errors": errors, "total": len(items)}
