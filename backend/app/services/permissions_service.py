from sqlalchemy.orm import Session
from app.models import Employee, Organization, Role


def _get_employee_org(db: Session, emp: Employee) -> Organization | None:
    if not emp or not emp.organization_id:
        return None
    return db.query(Organization).filter(Organization.id == emp.organization_id).first()


def get_viewer_org_id(db: Session, user: dict) -> int | None:
    if user.get("user_type") != "employee":
        return None
    emp = db.query(Employee).filter(Employee.id == user["id"]).first()
    return emp.organization_id if emp else None


def can_view_vacation(db: Session, viewer: dict, vacation_employee_id: int) -> bool:
    role = viewer.get("role")
    if role in ("director", "deputy_director"):
        return True
    if viewer.get("user_type") == "employee" and viewer["id"] == vacation_employee_id:
        return True

    emp = db.query(Employee).filter(Employee.id == vacation_employee_id).first()
    if not emp:
        return False
    org = _get_employee_org(db, emp)
    viewer_org = get_viewer_org_id(db, viewer)

    if role == "store_manager" and org and org.org_type == "store":
        return viewer_org == org.id
    if role == "warehouse_manager" and org and org.org_type == "warehouse":
        return viewer_org == org.id
    if role == "warehouse_manager" and org and org.org_type == "store":
        return False
    return False


def can_approve_vacation(db: Session, viewer: dict, vacation_employee_id: int) -> bool:
    return can_view_vacation(db, viewer, vacation_employee_id) and viewer.get("role") in (
        "director", "deputy_director", "store_manager", "warehouse_manager"
    )


def vacation_notify_roles(db: Session, emp: Employee) -> tuple[list[str], int | None]:
    roles = ["director", "deputy_director"]
    org = _get_employee_org(db, emp)
    target_org_id = emp.organization_id
    if org:
        if org.org_type == "store":
            roles.append("store_manager")
        elif org.org_type == "warehouse":
            roles.append("warehouse_manager")
    return roles, target_org_id


def can_see_notification(db: Session, viewer: dict, notif) -> bool:
    if notif.target_employee_id:
        if viewer.get("user_type") == "employee" and viewer["id"] == notif.target_employee_id:
            return True
        return False
    role = viewer.get("role")
    if not notif.target_roles:
        return role in ("director", "deputy_director")
    if role not in notif.target_roles:
        return False
    if notif.target_org_id:
        if role in ("director", "deputy_director"):
            return True
        viewer_org = get_viewer_org_id(db, viewer)
        return viewer_org == notif.target_org_id
    return True
