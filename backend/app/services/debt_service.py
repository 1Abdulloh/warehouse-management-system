from datetime import datetime
from io import BytesIO
from sqlalchemy.orm import Session
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

from app.models import Customer, Sale, DebtPayment, Product


def _enrich_items(db: Session, items: list) -> list:
    result = []
    for item in items or []:
        pid = item.get("product_id")
        product = db.query(Product).filter(Product.id == pid).first() if pid else None
        name = product.name if product else item.get("product_name", f"Товар #{pid}")
        qty = item.get("quantity", 0)
        price = item.get("price", 0)
        result.append({"name": name, "qty": qty, "price": price, "sum": qty * price})
    return result


def build_customer_debt_ledger(db: Session, customer_id: int) -> dict:
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        return {}

    events = []
    sales = db.query(Sale).filter(
        Sale.customer_id == customer_id,
        Sale.is_credit == True,
    ).order_by(Sale.sale_date).all()

    for s in sales:
        items = _enrich_items(db, s.items)
        desc = ", ".join(f"{i['name']} ×{i['qty']}" for i in items)
        debt_amount = s.total_amount - (s.paid_amount or 0)
        if debt_amount > 0:
            events.append({
                "date": s.sale_date,
                "type": "increase",
                "amount": debt_amount,
                "description": desc or f"Покупка (чек {s.receipt_number})",
                "receipt": s.receipt_number,
            })
        if s.paid_amount and s.paid_amount > 0:
            events.append({
                "date": s.sale_date,
                "type": "decrease",
                "amount": s.paid_amount,
                "description": f"Оплата при покупке (чек {s.receipt_number})",
                "receipt": s.receipt_number,
            })

    payments = db.query(DebtPayment).filter(
        DebtPayment.customer_id == customer_id,
    ).order_by(DebtPayment.payment_date).all()

    for p in payments:
        events.append({
            "date": p.payment_date,
            "type": "decrease",
            "amount": p.amount,
            "description": p.comment or "Погашение долга",
            "receipt": "",
        })

    events.sort(key=lambda e: e["date"])

    balance = 0.0
    rows = []
    for e in events:
        increase = e["amount"] if e["type"] == "increase" else 0
        decrease = e["amount"] if e["type"] == "decrease" else 0
        balance += increase - decrease
        rows.append({
            "date": e["date"].strftime("%d.%m.%Y"),
            "description": e["description"],
            "increase": increase,
            "decrease": decrease,
            "balance": balance,
        })

    return {
        "customer_name": customer.full_name,
        "customer_phone": customer.phone,
        "initial_debt": 0.0,
        "rows": rows,
        "final_balance": balance,
    }


def build_all_debt_report(db: Session) -> list[dict]:
    customer_ids = set()
    for s in db.query(Sale).filter(Sale.is_credit == True, Sale.customer_id != None).all():
        customer_ids.add(s.customer_id)
    for p in db.query(DebtPayment).all():
        customer_ids.add(p.customer_id)

    report = []
    for cid in sorted(customer_ids):
        ledger = build_customer_debt_ledger(db, cid)
        if ledger and (ledger["rows"] or ledger["final_balance"] != 0):
            report.append(ledger)
    return report


def generate_debt_pdf(db: Session, company_name: str = "Моя компания") -> bytes:
    report = build_all_debt_report(db)
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=20 * mm, leftMargin=20 * mm,
                            topMargin=20 * mm, bottomMargin=20 * mm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("Title", parent=styles["Heading1"], fontSize=14, spaceAfter=12)
    subtitle_style = ParagraphStyle("Subtitle", parent=styles["Heading2"], fontSize=11, spaceAfter=8)
    normal = styles["Normal"]

    story = []
    story.append(Paragraph(company_name, title_style))
    story.append(Paragraph("Ведомость по контрагентам: Общие взаиморасчёты", subtitle_style))
    story.append(Spacer(1, 10))

    if not report:
        story.append(Paragraph("Нет данных о долгах клиентов.", normal))
    else:
        for ledger in report:
            story.append(Paragraph(f"Клиент: {ledger['customer_name']}", subtitle_style))
            story.append(Paragraph(f"Телефон: {ledger['customer_phone']}", normal))
            story.append(Paragraph(f"Нач. долг клиента: {ledger['initial_debt']:.2f} ₽", normal))
            story.append(Spacer(1, 6))

            table_data = [["Дата", "Описание", "Увеличение долга", "Уменьшение долга", "Долг клиента"]]
            for row in ledger["rows"]:
                table_data.append([
                    row["date"],
                    row["description"][:40],
                    f"{row['increase']:.2f}" if row["increase"] else "",
                    f"{row['decrease']:.2f}" if row["decrease"] else "",
                    f"{row['balance']:.2f}",
                ])
            table_data.append(["", "ИТОГО", "", "", f"{ledger['final_balance']:.2f}"])

            t = Table(table_data, colWidths=[55, 150, 80, 80, 70])
            t.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4472C4")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("ALIGN", (2, 0), (-1, -1), "RIGHT"),
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#E2EFDA")),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
            ]))
            story.append(t)
            story.append(Spacer(1, 20))

    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()
