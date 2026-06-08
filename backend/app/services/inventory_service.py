from datetime import datetime
from sqlalchemy.orm import Session
from app.models import StoreInventory, Product


def add_to_store(db: Session, store_id: int, product_id: int, quantity: float):
    inv = db.query(StoreInventory).filter(
        StoreInventory.store_id == store_id,
        StoreInventory.product_id == product_id,
    ).first()
    now = datetime.utcnow()
    if inv:
        inv.quantity += quantity
        if not inv.stocked_at:
            inv.stocked_at = now
    else:
        db.add(StoreInventory(
            store_id=store_id, product_id=product_id, quantity=quantity, stocked_at=now,
        ))


def deduct_from_store(db: Session, store_id: int, product_id: int, quantity: float) -> bool:
    inv = db.query(StoreInventory).filter(
        StoreInventory.store_id == store_id,
        StoreInventory.product_id == product_id,
    ).first()
    if not inv or inv.quantity < quantity:
        return False
    inv.quantity -= quantity
    inv.last_sold_at = datetime.utcnow()
    return True


def get_store_inventory_list(db: Session, store_id: int) -> list[dict]:
    rows = db.query(StoreInventory).filter(StoreInventory.store_id == store_id).all()
    result = []
    for row in rows:
        product = db.query(Product).filter(Product.id == row.product_id).first()
        if product and row.quantity > 0:
            result.append({
                "id": row.id,
                "store_id": row.store_id,
                "product_id": row.product_id,
                "product_name": product.name,
                "unit": product.unit,
                "price": product.price,
                "qr_code": product.qr_code,
                "quantity": row.quantity,
            })
    return result
