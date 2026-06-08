import uuid
from pathlib import Path
import qrcode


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
