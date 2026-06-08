import uuid
from pathlib import Path
import qrcode
from sqlalchemy.orm import Session

from app.models import Product, Vehicle


def generate_qr_code(product_id: int, product_name: str, output_dir: Path) -> tuple[str, str]:
    output_dir.mkdir(parents=True, exist_ok=True)
    code = f"WH-{product_id}-{uuid.uuid4().hex[:8].upper()}"
    qr = qrcode.QRCode(version=1, box_size=10, border=4)
    qr.add_data(code)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    filename = f"qr_{product_id}_{code}.png"
    filepath = output_dir / filename
    img.save(str(filepath))
    return code, str(filepath)


def recommend_vehicle(db: Session, items: list[dict]) -> dict:
    total_weight = 0.0
    total_volume = 0.0
    for item in items:
        product = db.query(Product).filter(Product.id == item.get("product_id")).first()
        if product:
            qty = item.get("quantity", 1)
            total_weight += (product.weight_kg or 0) * qty
            if product.width_cm and product.depth_cm and product.height_cm:
                vol = (product.width_cm * product.depth_cm * product.height_cm) / 1_000_000
                total_volume += vol * qty

    vehicles = db.query(Vehicle).filter(Vehicle.status == "available").all()
    recommendations = []
    for v in vehicles:
        fits_weight = total_weight <= v.load_capacity_kg
        fits_volume = total_volume <= (v.volume_m3 or float("inf"))
        fits = fits_weight and fits_volume
        msg = "Подходит для доставки" if fits else ""
        if not fits_weight:
            msg = f"Превышен вес: {total_weight:.1f} кг > {v.load_capacity_kg} кг. Загрузите меньше товаров или выберите другой автомобиль."
        elif not fits_volume:
            msg = f"Превышен объём: {total_volume:.2f} м³ > {v.volume_m3} м³. Загрузите меньше товаров или выберите больший автомобиль."
        recommendations.append({
            "vehicle_id": v.id,
            "vehicle_name": v.name,
            "fits": fits,
            "total_weight": total_weight,
            "total_volume": total_volume,
            "message": msg,
        })

    recommendations.sort(key=lambda x: (not x["fits"], x["total_weight"]))
    best = next((r for r in recommendations if r["fits"]), None)
    return {
        "total_weight": total_weight,
        "total_volume": total_volume,
        "recommendations": recommendations,
        "best_vehicle": best,
    }
