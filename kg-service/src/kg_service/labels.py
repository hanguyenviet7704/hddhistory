"""Port 1-1 `knowledge-graph/util/kg-relation-labels.ts`.

Nhãn tiếng Việt chép đúng cách gọi của app (`hddhistory-flutter`:
`lib/src/knowledge_graph/presentation/widgets/kg_labels.dart`). Sửa một bên
thì sửa cả bên kia.
"""

from __future__ import annotations

KG_RELATION_LABELS: dict[str, str] = {
    "served": "phụng sự",
    "led": "lãnh đạo",
    "founded": "sáng lập",
    "opposed": "chống lại",
    "participated_in": "tham gia",
    "succeeded": "kế vị",
    "contemporary_with": "cùng thời với",
    "part_of": "thuộc về",
    "child_of": "là con của",
    "followed": "nối tiếp",
    "resulted_in": "dẫn đến kết quả",
    "initiated": "khởi xướng",
    "preceded": "diễn ra trước",
    "considered_ancestor_of": "được coi là tổ tiên của",
    "built": "xây dựng",
    "occurred_at": "diễn ra tại",
    "border_at": "giáp ranh tại",
    "capital_at": "đóng đô tại",
    "ended": "kết thúc",
    "married": "kết hôn với",
    "conquered": "chinh phục",
    "ruled_during": "trị vì trong",
    "enacted": "ban hành",
    "controlled": "kiểm soát",
    "defeated": "đánh bại",
    "authored": "soạn thảo",
    "ruled": "trị vì",
    "moved_capital_to": "dời đô về",
    "led_to": "dẫn tới",
    "imposed_on": "áp đặt lên",
    "declared": "tuyên bố",
    "commissioned_by": "được lệnh từ",
    "developed": "phát triển",
    "allied_with": "liên minh với",
    "renamed_from": "đổi tên từ",
    "worships": "thờ",
    "native_of": "quê ở",
    "sibling_of": "là anh chị em với",
    "tien_de_cua": "là tiền đề của",
}

KG_ENTITY_TYPE_LABELS: dict[str, str] = {
    "figure": "Nhân vật",
    "event": "Sự kiện",
    "organization": "Triều đại / tổ chức",
    "place": "Địa danh",
}

KG_UNKNOWN_ENTITY_TYPE_LABEL = "Khác"


def is_kg_entity_type(value: object) -> bool:
    return isinstance(value, str) and value in KG_ENTITY_TYPE_LABELS


def relation_label(type_: str) -> str:
    """Mã lạ rơi về dạng đọc được: `moved_capital_to` → `moved capital to`."""
    return KG_RELATION_LABELS[type_] if type_ in KG_RELATION_LABELS else type_.replace("_", " ")


def entity_type_label(type_: str) -> str:
    return KG_ENTITY_TYPE_LABELS[type_] if is_kg_entity_type(type_) else KG_UNKNOWN_ENTITY_TYPE_LABEL
