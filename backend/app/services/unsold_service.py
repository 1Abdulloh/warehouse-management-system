from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from app.models import StoreInventory, Product, Organization, UnsoldProductAlert, Notification


def check_unsold_products(db: Session, days_threshold: int = 2):
    now = datetime.utcnow()
    cutoff = now - timedelta(days=days_threshold)
    inventory = db.query(StoreInventory).filter(StoreInventory.quantity > 0).all()

    for inv in inventory:
        reference = inv.last_sold_at or inv.stocked_at or inv.updated_at
        if not reference or reference > cutoff:
            continue

        existing = db.query(UnsoldProductAlert).filter(
            UnsoldProductAlert.store_id == inv.store_id,
            UnsoldProductAlert.product_id == inv.product_id,
            UnsoldProductAlert.status == "pending",
        ).first()
        if existing:
            continue

        product = db.query(Product).filter(Product.id == inv.product_id).first()
        store = db.query(Organization).filter(Organization.id == inv.store_id).first()
        if not product or not store:
            continue

        days = (now - reference).days
        alert = UnsoldProductAlert(
            store_id=inv.store_id,
            product_id=inv.product_id,
            days_unsold=max(days, days_threshold),
            status="pending",
        )
        db.add(alert)
        db.flush()

        db.add(Notification(
            title=f"Товар не продаётся {days_threshold}+ дней",
            message=(
                f"Магазин: {store.name}\n"
                f"Товар: {product.name}\n"
                f"Остаток: {inv.quantity} {product.unit}\n"
                f"Не продавался: {days} дн.\n\n"
                f"Выберите решение: уценка, списание или всё в порядке."
            ),
            source="store",
            target_roles=["store_manager", "seller", "deputy_director"],
            target_org_id=inv.store_id,
            extra_data={"type": "unsold_product", "alert_id": alert.id},
        ))
    db.commit()


def resolve_unsold_alert(db: Session, alert_id: int, action: str, user_id: int):
    alert = db.query(UnsoldProductAlert).filter(UnsoldProductAlert.id == alert_id).first()
    if not alert:
        return None
    if action not in ("markdown", "remove", "ok"):
        return None

    alert.status = action
    alert.resolved_by_id = user_id
    alert.resolved_at = datetime.utcnow()

    product = db.query(Product).filter(Product.id == alert.product_id).first()
    if action == "markdown" and product:
        product.price = round(product.price * 0.8, 2)
    elif action == "remove":
        inv = db.query(StoreInventory).filter(
            StoreInventory.store_id == alert.store_id,
            StoreInventory.product_id == alert.product_id,
        ).first()
        if inv:
            inv.quantity = 0

    notifs = db.query(Notification).all()
    for n in notifs:
        if (n.extra_data or {}).get("alert_id") == alert_id:
            db.delete(n)

    db.commit()
    return alert
