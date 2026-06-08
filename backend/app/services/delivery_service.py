from datetime import date

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import Product, Vehicle, Employee, Role, Delivery, VacationRequest


def _is_on_vacation(db: Session, employee_id: int, today: date | None = None) -> bool:
    today = today or date.today()
    vac = (
        db.query(VacationRequest)
        .filter(
            VacationRequest.employee_id == employee_id,
            VacationRequest.status == "approved",
            VacationRequest.start_date <= today,
            VacationRequest.end_date >= today,
        )
        .first()
    )
    return vac is not None


def _busy_driver_ids(db: Session) -> set[int]:
    rows = (
        db.query(Delivery.driver_id)
        .filter(Delivery.status.in_(["pending", "in_transit"]), Delivery.driver_id.isnot(None))
        .all()
    )
    return {r[0] for r in rows}


def _busy_loader_ids(db: Session) -> set[int]:
    rows = (
        db.query(Delivery.loader_id)
        .filter(Delivery.status.in_(["pending", "in_transit"]), Delivery.loader_id.isnot(None))
        .all()
    )
    return {r[0] for r in rows}


def _employees_by_role(db: Session, role_name: str) -> list[Employee]:
    role = db.query(Role).filter(Role.name == role_name).first()
    if not role:
        return []
    return (
        db.query(Employee)
        .filter(Employee.role_id == role.id, Employee.is_active == True, Employee.is_blocked == False)
        .all()
    )


def get_available_crew(db: Session) -> dict:
    today = date.today()
    busy_drivers = _busy_driver_ids(db)
    busy_loaders = _busy_loader_ids(db)

    loaders = []
    for emp in _employees_by_role(db, "loader"):
        if emp.id in busy_loaders or _is_on_vacation(db, emp.id, today):
            continue
        loaders.append({"id": emp.id, "full_name": emp.full_name})

    drivers = []
    for emp in _employees_by_role(db, "driver"):
        if emp.id in busy_drivers or _is_on_vacation(db, emp.id, today):
            continue
        drivers.append({"id": emp.id, "full_name": emp.full_name})

    vehicles = [
        {"id": v.id, "name": v.name, "load_capacity_kg": v.load_capacity_kg, "volume_m3": v.volume_m3}
        for v in db.query(Vehicle).filter(Vehicle.status == "available").all()
    ]

    return {"loaders": loaders, "drivers": drivers, "vehicles": vehicles}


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
            msg = (
                f"Превышен вес: {total_weight:.1f} кг > {v.load_capacity_kg} кг. "
                "Уменьшите количество товара или добавьте машину побольше."
            )
        elif not fits_volume:
            msg = (
                f"Превышен объём: {total_volume:.2f} м³ > {v.volume_m3} м³. "
                "Уменьшите количество товара или добавьте машину побольше."
            )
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


def validate_fulfill(db: Session, items: list[dict], loader_id: int, driver_id: int, vehicle_id: int) -> None:
    crew = get_available_crew(db)
    loader_ids = {l["id"] for l in crew["loaders"]}
    driver_ids = {d["id"] for d in crew["drivers"]}
    vehicle_ids = {v["id"] for v in crew["vehicles"]}

    if not crew["loaders"]:
        raise HTTPException(
            status_code=400,
            detail="Нет свободных грузчиков. Добавьте сотрудников или дождитесь окончания отпуска/работы.",
        )
    if not crew["drivers"]:
        raise HTTPException(
            status_code=400,
            detail="Нет свободных водителей. Добавьте сотрудников или дождитесь окончания отпуска/доставки.",
        )
    if not crew["vehicles"]:
        raise HTTPException(
            status_code=400,
            detail="Нет свободных машин. Добавьте транспорт в Автопарк или дождитесь возвращения машины.",
        )

    if loader_id not in loader_ids:
        raise HTTPException(status_code=400, detail="Выбранный грузчик занят или в отпуске. Выберите другого.")
    if driver_id not in driver_ids:
        raise HTTPException(status_code=400, detail="Выбранный водитель занят или в отпуске. Выберите другого.")
    if vehicle_id not in vehicle_ids:
        raise HTTPException(status_code=400, detail="Выбранная машина занята. Выберите другую.")

    rec = recommend_vehicle(db, items)
    best = rec.get("best_vehicle")
    if not best:
        wt = rec.get("total_weight", 0)
        raise HTTPException(
            status_code=400,
            detail=(
                f"Ни одна свободная машина не вмещает заказ (вес ~{wt:.1f} кг). "
                "Уменьшите количество товара или добавьте машину побольше."
            ),
        )

    selected = next((r for r in rec["recommendations"] if r["vehicle_id"] == vehicle_id), None)
    if selected and not selected["fits"]:
        raise HTTPException(status_code=400, detail=selected["message"])
