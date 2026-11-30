import { KgEntityType } from '../interface/kg-snapshot.interface';

/**
 * Nhãn tiếng Việt cho các loại quan hệ trong đồ thị.
 *
 * Chép ĐÚNG cách gọi của app (`hddhistory-flutter`:
 * `lib/src/knowledge_graph/presentation/widgets/kg_labels.dart`), vì coach
 * dựng dữ kiện dạng "{head} {nhãn} {tail}" ngay cạnh trang hồ sơ thực thể của
 * app: cùng một quan hệ mà hai nơi gọi hai kiểu thì người học tưởng là hai
 * chuyện. Sửa một bên thì sửa cả bên kia.
 *
 * App không có nhãn chiều ngược (incoming) — trang hồ sơ dùng cùng nhãn dưới
 * mục "Được nhắc tới" — nên ở đây cũng không có.
 */
export const KG_RELATION_LABELS: Readonly<Record<string, string>> =
  Object.freeze({
    served: 'phụng sự',
    led: 'lãnh đạo',
    founded: 'sáng lập',
    opposed: 'chống lại',
    participated_in: 'tham gia',
    succeeded: 'kế vị',
    contemporary_with: 'cùng thời với',
    part_of: 'thuộc về',
    child_of: 'là con của',
    followed: 'nối tiếp',
    resulted_in: 'dẫn đến kết quả',
    initiated: 'khởi xướng',
    preceded: 'diễn ra trước',
    considered_ancestor_of: 'được coi là tổ tiên của',
    built: 'xây dựng',
    occurred_at: 'diễn ra tại',
    border_at: 'giáp ranh tại',
    capital_at: 'đóng đô tại',
    ended: 'kết thúc',
    married: 'kết hôn với',
    conquered: 'chinh phục',
    ruled_during: 'trị vì trong',
    enacted: 'ban hành',
    controlled: 'kiểm soát',
    defeated: 'đánh bại',
    authored: 'soạn thảo',
    ruled: 'trị vì',
    moved_capital_to: 'dời đô về',
    led_to: 'dẫn tới',
    imposed_on: 'áp đặt lên',
    declared: 'tuyên bố',
    commissioned_by: 'được lệnh từ',
    developed: 'phát triển',
    allied_with: 'liên minh với',
    renamed_from: 'đổi tên từ',
    worships: 'thờ',
    native_of: 'quê ở',
    sibling_of: 'là anh chị em với',
    tien_de_cua: 'là tiền đề của',
  });

/**
 * Nhãn loại thực thể, đúng chữ của app (`assets/i18n/vi/knowledge_graph.yaml`,
 * `typeFigure`…`typePlace`). Viết hoa chữ đầu như trên huy hiệu của app; ghép
 * giữa câu thì hạ chữ thường (`toLocaleLowerCase('vi')`).
 */
export const KG_ENTITY_TYPE_LABELS: Readonly<Record<KgEntityType, string>> =
  Object.freeze({
    figure: 'Nhân vật',
    event: 'Sự kiện',
    organization: 'Triều đại / tổ chức',
    place: 'Địa danh',
  });

/** Nhãn cho loại thực thể nằm ngoài bốn loại trên (`typeUnknown` của app). */
export const KG_UNKNOWN_ENTITY_TYPE_LABEL = 'Khác';

export function isKgEntityType(value: unknown): value is KgEntityType {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(KG_ENTITY_TYPE_LABELS, value)
  );
}

/**
 * Nhãn của một loại quan hệ. Mã lạ (dữ liệu được soạn tiếp mà chưa có nhãn)
 * rơi về dạng đọc được — `moved_capital_to` thành `moved capital to` — giống
 * hệt cách app xử lý, chứ không để lộ mã trần có gạch dưới.
 */
export function relationLabel(type: string): string {
  return Object.prototype.hasOwnProperty.call(KG_RELATION_LABELS, type)
    ? KG_RELATION_LABELS[type]
    : type.replace(/_/g, ' ');
}

export function entityTypeLabel(type: string): string {
  return isKgEntityType(type)
    ? KG_ENTITY_TYPE_LABELS[type]
    : KG_UNKNOWN_ENTITY_TYPE_LABEL;
}
