from __future__ import annotations

from typing import Sequence

from ..labels import KG_ENTITY_TYPE_LABELS, KG_RELATION_LABELS

SYSTEM = """Bạn trích dữ kiện lịch sử Việt Nam từ MỘT đoạn văn thành thực thể và quan hệ.

Quy tắc bắt buộc:
- Chỉ dùng thông tin có trong đoạn văn. Không dùng kiến thức bên ngoài, không suy đoán.
- Mỗi thực thể và mỗi quan hệ phải kèm "quote": MỘT câu hoặc cụm câu chép NGUYÊN VĂN từ đoạn,
  chứa tên liên quan. Không sửa, không rút gọn, không dịch.
- "name" là tên riêng đúng như viết trong đoạn. Không dùng đại từ ("ông", "ông ấy", "nó", "đây").
  Nếu câu chỉ có đại từ thì bỏ qua câu đó.
- Nếu thực thể đã có trong danh sách "Đã có trong đồ thị", dùng ĐÚNG tên trong danh sách, đừng tạo tên mới.
- "relation" chỉ được chọn trong danh sách loại quan hệ cho sẵn. Không có loại phù hợp thì bỏ quan hệ đó.
- "type" của thực thể chỉ được là: figure, event, organization, place.
- Không chép năm, địa danh hay tên nào không có trong đoạn.

Trả về DUY NHẤT một JSON:
{"entities":[{"name":"","type":"","aliases":[],"description":"","date":"","quote":""}],
 "relations":[{"head":"tên thực thể","relation":"mã loại","tail":"tên thực thể","quote":""}]}
Quan hệ có hướng: head --relation--> tail."""


def build_user_prompt(passage: str, known: Sequence[tuple[str, str]]) -> str:
    types = "\n".join(f"- {k}: {v}" for k, v in KG_ENTITY_TYPE_LABELS.items())
    rels = "\n".join(f"- {k}: {v}" for k, v in KG_RELATION_LABELS.items())
    have = "\n".join(f"- {name} ({type_})" for name, type_ in known) or "(chưa có)"
    return f"Loại thực thể:\n{types}\n\nLoại quan hệ:\n{rels}\n\nĐã có trong đồ thị:\n{have}\n\nĐoạn văn:\n\"\"\"\n{passage}\n\"\"\""
