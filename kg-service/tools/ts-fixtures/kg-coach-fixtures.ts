/**
 * Bộ đối chiếu Coach lịch sử cho kg-service (port Python 1-1 của
 * `coach/{retrieval,answer}`): chạy `linkQuestion` + `buildTurnOutcome` trên
 * một tập câu hỏi rộng, ghi cặp `{request, expected}` ở mức HTTP.
 *
 *   npx ts-node -T -r tsconfig-paths/register scripts/kg/kg-coach-fixtures.ts \
 *     <kg-service>/tests/fixtures/coach
 *
 * Đầu vào: `<outDir>/../snapshot-rows.json` (dòng Neo4j thật). Không cần Neo4j.
 * Không có gì phụ thuộc đồng hồ: lượt hỏi không đọc thời gian hiện tại.
 * Bộ sinh câu hỏi dùng PRNG có hạt cố định → chạy lại ra đúng các tệp cũ.
 *
 * Mỗi tệp: `{ kind: 'turn' | 'refs', rows?: KgSnapshotRows, cases: [{ name, request, expected }] }`
 * — `rows` có mặt thì dựng bản chụp riêng từ đó (đồ thị tổng hợp cho các nhánh
 * dữ liệu thật không chạm tới), không thì dùng `snapshot-rows.json`.
 */
import * as fs from 'fs';
import * as path from 'path';

import { linkQuestion } from 'src/modules/coach/answer/link-question';
import { buildTurnOutcome } from 'src/modules/coach/answer/turn-outcomes';
import { displayName, existingIds } from 'src/modules/coach/retrieval/kg-graph.util';
import { suggestionsForContext } from 'src/modules/coach/retrieval/suggestions';
import { KgSnapshot, KgSnapshotRows } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { relationLabel } from 'src/modules/knowledge-graph/util/kg-relation-labels';
import { buildKgSnapshot } from 'src/modules/knowledge-graph/util/kg-snapshot.builder';

const FIXTURE_LOADED_AT = 1_700_000_000_000;

interface TurnRequest {
  question: string;
  conversation: { lastEntityIds?: unknown; contextEntityIds?: unknown };
  maxSeeds?: number;
}

interface RefsRequest {
  entityIds?: unknown[];
  sourceIds?: unknown[];
  contextEntityIds?: unknown[] | null;
  candidateEntityIds?: unknown[] | null;
  maxCandidates?: number;
}

const asList = (v: unknown): unknown[] | null => (Array.isArray(v) ? [...v] : null);

/** Đúng đường `CoachService.ask`: linkQuestion → buildTurnOutcome. */
function runTurn(req: TurnRequest, snapshot: KgSnapshot) {
  const conversation = {
    lastEntityIds: asList(req.conversation?.lastEntityIds) as string[] | null,
    contextEntityIds: asList(req.conversation?.contextEntityIds) as string[] | null,
  };
  const link = linkQuestion(req.question, conversation, snapshot, req.maxSeeds ?? 3);
  const outcome = buildTurnOutcome(req.question, link, conversation, snapshot);
  return JSON.parse(JSON.stringify({ link, outcome }));
}

/** Hợp đồng `coach_refs`: những gì view mapper / conversation-context cần từ bản chụp. */
function runRefs(req: RefsRequest, snapshot: KgSnapshot) {
  // Map rồi mới thành object: `id in {}` của JS dính khoá nguyên mẫu ("constructor").
  const entities = new Map<string, unknown>();
  for (const id of req.entityIds ?? []) {
    if (typeof id !== 'string' || entities.has(id)) continue;
    const e = snapshot.entities.get(id);
    if (e) entities.set(id, { id: e.id, type: e.type, name: displayName(e) });
  }
  const sources = new Map<string, string>();
  for (const id of req.sourceIds ?? []) {
    if (typeof id !== 'string' || sources.has(id)) continue;
    const s = snapshot.sources.get(id);
    if (s) sources.set(id, s.title);
  }
  const out: Record<string, unknown> = { entities: Object.fromEntries(entities), sources: Object.fromEntries(sources) };
  if (Array.isArray(req.contextEntityIds)) {
    out.suggestions = suggestionsForContext(req.contextEntityIds as string[], snapshot);
  }
  if (Array.isArray(req.candidateEntityIds)) {
    out.existing = existingIds(req.candidateEntityIds, snapshot, req.maxCandidates ?? 5);
  }
  return JSON.parse(JSON.stringify(out));
}

// ---------------------------------------------------------------------------
// Tiện ích sinh câu hỏi
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261205);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Gõ sai: bỏ một ký tự / đổi dấu thanh / đổi chỗ hai ký tự. */
function typo(s: string, k: number): string {
  const chars = [...s.normalize('NFC')];
  if (chars.length < 3) return s + s;
  const i = 1 + (k % (chars.length - 2));
  switch (k % 3) {
    case 0:
      return [...chars.slice(0, i), ...chars.slice(i + 1)].join('');
    case 1: {
      const swap: Record<string, string> = { à: 'á', á: 'ả', ả: 'ã', ạ: 'à', ư: 'u', ơ: 'o', ô: 'o', â: 'a', ă: 'a', ê: 'e', ầ: 'ấ', ế: 'ề', ộ: 'ồ', ờ: 'ớ', ợ: 'ơ' };
      const j = chars.findIndex(c => swap[c.toLowerCase()]);
      if (j < 0) return [...chars.slice(0, i), ...chars.slice(i + 1)].join('');
      chars[j] = swap[chars[j].toLowerCase()];
      return chars.join('');
    }
    default:
      [chars[i], chars[i + 1]] = [chars[i + 1] ?? chars[i], chars[i]];
      return chars.join('');
  }
}

const TEMPLATES: readonly string[] = [
  '{X} là ai?',
  '{X} là gì?',
  '{X} diễn ra năm nào?',
  '{X} ở đâu?',
  'Vì sao có {X}?',
  'Kết quả của {X} là gì?',
  '{X} diễn ra thế nào?',
  'Ai lãnh đạo {X}?',
  '{X} thuộc triều đại nào?',
  'Vua đầu tiên của {X} là ai?',
  'Vị vua cuối cùng của {X} là ai?',
  'Sự kiện đầu tiên gắn với {X} là gì?',
  'Sự kiện cuối cùng của {X}?',
  'Kinh đô của {X} ở đâu?',
  '{X} đóng đô ở đâu?',
  '{X} đánh bại ai?',
  '{X} chống lại ai?',
  '{X} có mấy lần?',
  '{X} có ý nghĩa gì?',
  'Kể về {X}',
  '{X} sinh năm nào, quê ở đâu?',
  '{X} là con của ai?',
  'Ai xây dựng {X}?',
  '{X} ban hành gì?',
  '{X} kế vị ai?',
  '{X} tham gia sự kiện nào?',
  '{X} viết tác phẩm gì?',
  '{X} năm 1789 đúng không?',
  'Có phải {X} thành lập năm 1010 không?',
  '{X} kết thúc khi nào?',
  '{X} và nhà Trần có quan hệ gì?',
  '{X} chấm dứt ra sao?',
  'Ai là người khởi xướng {X}?',
  '{X} thờ ai?',
  'Vợ của {X} là ai?',
  '{X} tuyên bố gì?',
  'Giới thiệu về {X}',
  '{X} lúc nào?',
  '{X}',
  '{X} thôn tính nước nào?',
  '{X} có đúng là vua không?',
  '{X} dời đô về đâu?',
  'Triều nào gắn với {X}?',
  '{X} có bao nhiêu trận?',
  '{X} diễn biến ra sao và ai chỉ huy?',
  'Nhân vật nào cuối cùng gắn với {X}?',
  '{X} vào năm nào thì kết thúc, hệ quả là gì?',
  '{X} nằm ở vùng nào?',
];

/** Câu viết tay: các spec của coach + câu đời thường. */
const HAND_QUESTIONS: readonly string[] = [
  'Ai chỉ huy trận Bạch Đằng?',
  'Ai là vua đầu tiên của nhà Trần?',
  'Bình Ngô đại cáo do ai viết?',
  'Hôm nay thời tiết thế nào?',
  'Hội nghị Diên Hồng là gì?',
  'Khởi nghĩa Lam Sơn kết thúc như thế nào?',
  'Kinh đô Phú Xuân ở đâu và gắn với triều đại nào?',
  'Lý Công Uẩn dời đô về Thăng Long năm nào?',
  'Ngày 30 tháng 4 năm 1975 có sự kiện gì?',
  'Ngày độc lập là ngày nào?',
  'Ngô Quyền và Lý Thường Kiệt có quan hệ gì với nhau?',
  'Ngô Quyền đánh bại quân Nam Hán đúng không?',
  'Nhà Nguyễn được thành lập năm nào, kinh đô ở đâu?',
  'Năm 1945 có gì?',
  'Pháp nổ súng xâm lược Việt Nam ở đâu năm 1858?',
  'Quang Trung đánh bại quân Minh năm 1789 đúng không?',
  'Triệu Đà thôn tính Âu Lạc năm nào?',
  'Trần Hưng Đạo đánh thắng quân Nguyên Mông mấy lần?',
  'Trận Bạch Đằng năm 938 diễn ra như thế nào và ai chỉ huy?',
  'Trận Waterloo diễn ra năm nào?',
  'Vua nào có nhiều vợ nhất?',
  'Vị vua cuối cùng của nhà Nguyễn là ai?',
  'Thời tiết thế nào?',
  'Ông mất năm nào?',
  'Trần Hưng Đạo đánh quân Nguyên thế nào?',
  'Kể về Trần Quốc Tuấn',
  'Bác Hồ đọc Tuyên ngôn độc lập ở đâu?',
  'Vua Hùng có thật không?',
  'tran hung dao la ai',
  'khoi nghia lam son',
  'Thành Cổ Loa to như thế nào?',
  'Huế có gì?',
  'hue co gi',
  'hoa huệ',
  'Hoà ước Patenôtre',
  'Hòa ước Patenôtre ký năm nào?',
  'Chiến dịch Hồ Chí Minh',
  'nhà Trần Hưng Đạo',
  'Kháng chiến chống Tống (1075–1077)',
  'huếch hoác',
  'Nhà Lý, Nhà Trần, Nhà Hồ và Nhà Nguyễn khác nhau thế nào?',
  'Mình muốn đổi mới cách học lịch sử',
  'Công cuộc Đổi mới bắt đầu ra sao?',
  'Đổi mới năm 1986',
  'di hue de tham quan',
  'viet nam dang trong giai doan kho khan',
  'trieu dinh nha nguyen',
  'Đề Thám là ai?',
  'Đàng Trong của chúa Nguyễn',
  'quan ta chiem thanh roi rut lui',
  've nha minh hoc bai',
  'gia dinh cua Hai Ba Trung',
  'my chau nam o dau',
  'nha Ly dong do o dau',
  'quan Minh dong quan hon',
  'Chiêm Thành ở đâu?',
  'Nhà Minh xâm lược nước ta năm nào?',
  'Gia Định thời Pháp thuộc',
  'Mỵ Châu là ai?',
  'Đông Đô thời nhà Hồ',
  'Chiến tranh ở miền Nam Việt Nam',
  'Nam Việt của Triệu Đà',
  'Thành phố Hồ Chí Minh ở đâu?',
  'TP Hồ Chí Minh có từ khi nào?',
  'Việt Nam Cộng hòa',
  'Ai là Lê Lợi?',
  'Hôm nay ăn gì?',
  'Nhà Nguyễn đặt quốc hiệu Việt Nam năm nào?',
  'Lý Công Uẩn dời đô',
  'Nguyễn Huệ đánh bại Nhà Thanh',
  'Quang Trung đại phá quân Thanh',
  'Phú Xuân ở đâu?',
  'Nhà Nguyễn đóng đô tại Huế',
  'Nguồn gốc của An Dương Vương là gì?',
  'An Dương Vương là con cháu của ai, nguồn gốc thế nào?',
  'Năm Triệu Đà thôn tính Âu Lạc có nhiều thuyết khác nhau không?',
  'Hai Bà Trưng khởi nghĩa năm nào, các nguồn ghi thế nào?',
  'Mai Hắc Đế mất năm nào theo các nguồn?',
  'Hồ Quý Ly cải cách có ý nghĩa gì, đánh giá ra sao?',
  'Gia Long có công hay có tội, các nguồn đánh giá thế nào?',
  'Mạc Đăng Dung cướp ngôi nhà Lê, các nguồn nhìn nhận thế nào?',
  'Nam quốc sơn hà do ai sáng tác, tác giả là ai?',
  'Chinh phụ ngâm do ai dịch, bản dịch của ai?',
  'Đảng Cộng sản Việt Nam thành lập ngày nào, ở đâu?',
  'Đinh Bộ Lĩnh dẹp loạn 12 sứ quân năm nào?',
  'Hùng Vương có bao nhiêu đời vua?',
  'Thi Sách là chồng của ai, bị ai giết?',
  'Nam Việt có phải là nước của người Việt không?',
  'Napoleon là ai?',
  'Napoleon Bonaparte đánh trận Waterloo',
  'Ai phát minh ra máy bay?',
  'Facebook ra đời năm nào?',
  'Cách làm bánh chưng?',
  'World War II kết thúc năm nào?',
  'Hitler là ai?',
  'Zeus là thần gì?',
  'Joan of Arc là ai?',
  'Hãy giải phương trình x + 2 = 5',
  'Thời Lý có gì đặc biệt?',
  'Lịch sử thế kỷ 19 có gì?',
  'Vua nào trị vì lâu nhất?',
  'Cuộc khởi nghĩa nào lớn nhất?',
  'Trận đánh nào quan trọng nhất trong lịch sử?',
  'Ai là người sáng lập ra nhà nước đầu tiên?',
  'Năm 2024 có sự kiện gì?',
  'Năm 1234 có gì?',
  'Sự kiện ngày 2/9/1945',
  'Ngày 19/8/1945 diễn ra sự kiện gì?',
  'ngày 7 tháng 5 năm 1954 có gì',
  'Ngày 30/04/1975 có sự kiện gì?',
  'Năm 1258, 1285 và 1288 có gì?',
  'Từ năm 1010 đến 1225 có những sự kiện nào?',
  'Thế kỷ 10 có những sự kiện gì?',
  'Sự kiện năm 179 TCN',
  'Năm 40 có khởi nghĩa nào?',
  'Năm 938 quân ta đánh ai?',
  'Năm 12345 có gì?',
  'Lê Lợi và Nguyễn Trãi có quan hệ gì?',
  'Lê Lợi và Trần Hưng Đạo có liên quan gì với nhau không?',
  'Quan hệ giữa Nhà Lý và Nhà Trần là gì?',
  'Lý Thường Kiệt chống Tống đúng không?',
  'Lý Thường Kiệt đánh bại nhà Minh đúng không?',
  'Trần Hưng Đạo đánh bại Mông Cổ năm 1288 đúng không?',
  'Trần Hưng Đạo đánh bại quân Nguyên năm 1999 phải không?',
  'Nguyễn Trãi viết Bình Ngô đại cáo đúng không?',
  'Lê Lợi viết Bình Ngô đại cáo phải không?',
  'Có phải Hồ Chí Minh đọc Tuyên ngôn độc lập năm 1945?',
  'Có phải Gia Long lập nhà Nguyễn năm 1802 không?',
  'Gia Long đóng đô ở Huế đúng chứ?',
  'Ngô Quyền là vua đầu tiên đúng hay sai?',
  'Phải chăng Lý Bí lập nước Vạn Xuân?',
  'Nhà Trần có mấy vị vua?',
  'Nhà Lê sơ có bao nhiêu vua?',
  'Vua cuối cùng của nhà Lý là ai?',
  'Vua đầu tiên của nhà Lý là ai?',
  'Sự kiện đầu tiên của nhà Nguyễn là gì?',
  'Thứ nhất là ai khai sáng nhà Đinh?',
  'Sau cùng nhà Tây Sơn ra sao?',
  'Khởi nghĩa Tây Sơn dẫn đến kết quả gì?',
  'Chiến dịch Điện Biên Phủ có ý nghĩa gì?',
  'Hệ quả của Hiệp định Genève là gì?',
  'Hiệp định Paris chấm dứt chiến tranh khi nào?',
  'Ai là tác giả Truyện Kiều?',
  'Nguyễn Du quê ở đâu?',
  'Tố Như là ai?',
  'to nhu the nao',
  'Ai lập ra nhà Hồ?',
  'Ai xây thành Cổ Loa?',
  'Ai ban hành luật Hồng Đức?',
  'Ai kế vị Lý Thái Tổ?',
  'Lý Thái Tông là con của ai?',
  'Vợ của Lý Thần Tông là ai?',
  'Ai chiến thắng ở Điện Biên Phủ?',
  'Ai đánh chiếm Gia Định năm 1859?',
  'Nước nào xâm lược Việt Nam năm 1858?',
  'Nhà nào đóng đô ở Thăng Long?',
  'Thăng Long là kinh đô của những triều nào?',
  'Kinh thành Huế do ai xây?',
  'Thủ đô Hà Nội có từ khi nào?',
  'Hà Nội ở đâu?',
  'Đền Hùng thờ ai?',
  'Ai khởi xướng phong trào Đông Du?',
  'Phan Bội Châu tham gia phong trào nào?',
  'Ai tuyên bố độc lập năm 1945?',
  'Quốc hiệu Đại Việt có từ thời nào?',
  'Quốc hiệu Việt Nam có từ năm nào?',
  'Lý Thường Kiệt có ý nghĩa thế nào?',
  'Trận Rạch Gầm – Xoài Mút diễn biến ra sao?',
  'Trận Ngọc Hồi - Đống Đa ở đâu?',
  'Đống Đa ở đâu?',
  'dong da o dau',
  'Hai Bà Trưng là ai?',
  'hai ba trung la ai',
  'HAI BÀ TRƯNG LÀ AI?',
  'Hai  Bà   Trưng\tlà ai?',
  'Hai Bà Trưng (Trưng Trắc, Trưng Nhị) là ai?',
  'Hai-Bà-Trưng là ai?',
  '"Hai Bà Trưng" là ai???',
  'Bà ấy là ai?',
  'Còn nhà Lý thì sao?',
  'Sau đó thì sao?',
  'Thế còn trận này?',
  'Người này sinh năm nào?',
  'Vị này có công gì?',
  'Ngài quê ở đâu?',
  'Họ đánh nhau ở đâu?',
  'Nó diễn ra khi nào?',
  'Triều đại này kéo dài bao lâu?',
  'Nhà này đóng đô ở đâu?',
  'Nơi này có gì?',
  'Lúc đó ai làm vua?',
  'Trước đó có sự kiện gì?',
  'Khi đó ai lãnh đạo?',
  'Cuộc này kết thúc ra sao?',
  'Sự kiện đó diễn ra năm nào?',
  'Trận đó ai thắng?',
  'Nhân vật này là ai?',
  'Ông ấy làm gì?',
  'Thế kỷ nào?',
  'Vua nào?',
  'Ai?',
  'Năm nào?',
  'ở đâu',
  'Kể thêm đi',
  'Cảm ơn bạn',
  'ok',
  'Xin chào',
  'Lịch sử',
  'sử',
  'Đảng',
  'Cách mạng',
  'Độc lập',
  'Bắc thuộc là gì?',
  'Phong kiến là gì?',
  'Hiệp định nào quan trọng nhất?',
  'Chiến tranh biên giới năm 1979',
  'Trận Bạch Đằng diễn ra thế nào, ai chỉ huy, ở đâu, kết quả ra sao và thuộc triều đại nào?',
  'Khởi nghĩa Lam Sơn ai lãnh đạo, ai tham gia, diễn ra ở đâu, kết thúc thế nào, chống lại ai?',
  'Nhà Trần có bao nhiêu vua, ai lập ra, đóng đô ở đâu, đánh bại ai, kết thúc khi nào?',
  'Chiến dịch Điện Biên Phủ ai chỉ huy, diễn ra ở đâu, đánh bại ai, kết quả ra sao, khi nào?',
  'Lê Lợi lãnh đạo, tham gia, chống lại, đánh bại, thành lập những gì?',
  'Thăng Long ở đâu, triều nào đóng đô, có những sự kiện nào, kinh đô của ai?',
  'Hồ Chí Minh lãnh đạo những gì, tham gia gì, sáng lập gì, viết gì, quê ở đâu?',
];

/** Câu nối tiếp + trạng thái cuộc trò chuyện. */
const FOLLOW_UPS: readonly string[] = [
  'Ông mất năm nào?', 'Bà ấy quê ở đâu?', 'Ông ấy là ai?', 'Người này có công gì?', 'Người đó đánh ai?',
  'Nhân vật này sinh năm nào?', 'Sự kiện này diễn ra ở đâu?', 'Sự kiện đó kết thúc ra sao?', 'Trận này ai chỉ huy?',
  'Trận đó diễn ra năm nào?', 'Triều đại này đóng đô ở đâu?', 'Triều này có mấy vua?', 'Nhà này ai lập ra?',
  'Nơi này gắn với sự kiện nào?', 'Nơi đó ở đâu?', 'Nó có ý nghĩa gì?', 'Họ chống lại ai?', 'Vị này kế vị ai?',
  'Ngài là con của ai?', 'Cuộc này kết quả ra sao?', 'Khi đó ai làm vua?', 'Lúc đó có chiến tranh không?',
  'Sau đó thế nào?', 'Trước đó có gì?', 'Còn gì nữa?', 'Kể thêm về lịch sử đi', 'Vua đầu tiên là ai?',
  'Kinh đô ở đâu?', 'Năm 1789 có gì?', 'Thời đó có khởi nghĩa nào?', 'Hôm nay trời đẹp nhỉ', 'Có đúng không?',
  'Ông đánh bại ai đúng không?', 'Vua cuối cùng là ai?', 'Bà có quan hệ gì với nhà Trần?',
];

const NOISE: readonly string[] = [
  '', ' ', '???', '...', '!!!', '😀', '😀 Trần Hưng Đạo 😀', '𝐓𝐫𝐚̂̀𝐧 𝐇𝐮̛𝐧𝐠 𝐃𝐚̣𝐨', '𐐀bcfj là ai?', '𐐨fj',
  'Ｔrận Bạch Đằng năm ９３８', 'Năm １９４５ có gì?', 'Năm ١٩٤٥ có gì?', 'Năm\u00a01945\u00a0có gì?', 'Năm\u20281945',
  '\u001cTrần Hưng Đạo\u001c', '\ufeffLê Lợi là ai?', 'Lê\u200bLợi là ai?', 'Trần Hưng Đạo'.normalize('NFD') + ' là ai?',
  'Hoà bình hay hòa bình', 'thuỷ chiến hay thủy chiến', 'TRẦN HƯNG ĐẠO', 'trần hưng đạo', 'TRAN HUNG DAO',
  'Trần hưng đạo', 'Trần Hưng Đao', 'Tran Hưng Đạo', 'ÉFJ', 'Ǆfj', 'ǅfj', 'ßfj', 'İstanbul ở đâu?', 'ıfj',
  'Fukuyama', 'fukuyama', 'Washington', 'Zürich', 'Jeanne', 'Đà Nẵng', 'Huế, Đà Nẵng và Hội An', 'Lê Lợi Lê Lợi Lê Lợi',
  '1', '12', '123', '1234', '12345', '0938', '938TCN', '179 TCN', 'năm 30/4/1975', '30/4/1975', '4/1975', '2/9/1945 và 30/4/1975',
  'ngày 1 tháng 1 năm 1000', 'NGÀY 30 THÁNG 4 NĂM 1975', 'Ngày 30 tháng 4 năm 1975', 'ngay 30 thang 4 nam 1975',
  'năm\t1945\nai lãnh đạo?', '[F1] Trần Hưng Đạo [2]', 'Trần Hưng Đạo [F1, F3] là ai?', '<b>Lê Lợi</b>',
  'Lê Lợi; Nguyễn Trãi; Lê Thánh Tông; Lý Thái Tổ; Trần Nhân Tông', 'a'.repeat(300), 'Lê Lợi '.repeat(40),
  'Nguyễn', 'Trần', 'Lê', 'Lý', 'Nhà', 'Vua', 'Huệ', 'huệ', 'hue', 'Hue', 'HUẾ', 'Huế', 'Nam', 'Việt', 'Việt Nam', 'việt nam',
];

/** Đồ thị tổng hợp nhỏ — chạm các nhánh mà dữ liệu thật không có. */
const SYNTHETIC_ROWS: KgSnapshotRows = {
  entities: [
    { id: 'a_bare', type: 'figure', name: 'Ông Trống Rỗng', aliases: ['Trống Rỗng'] },
    { id: 'b_bare', type: 'event', name: 'Sự Biến Trống', aliases: [] },
    { id: 'c_lonely', type: 'place', name: 'Đất Hoang', description: 'Một vùng đất không ai nhắc tới.' },
    { id: 'd_doimoi', type: 'event', name: 'Đổi mới', aliases: ['Đổi Mới', 'công cuộc Đổi mới'], date: '1986', description: 'Cải cách kinh tế.' },
    { id: 'e_doimoi_only', type: 'event', name: 'Đổi Mới (bản lỗi)', aliases: ['đổi mới'], description: 'Không có bí danh dùng được.' },
    { id: 'f_marker', type: 'figure', name: 'Người Đánh Dấu', description: 'Mô tả có marker [2] và [F1, F3] và [f9; F99999999999999999999].', date: 'sinh năm 1200', periodId: 'px', sourceIds: ['src_a', 'src_missing', 'src_a'] },
    { id: 'g_foreign', type: 'figure', name: 'Jacques Fournier (Gia Phước)', aliases: ['Gia Phước'], description: 'Giáo sĩ.', date: 'thế kỷ 17', periodId: 'p_half' },
    { id: 'h_astral', type: 'figure', name: '𝐀𝐁 Cổ Tự', aliases: ['Cổ Tự'], description: '𝐀 chữ ngoài BMP ở đầu…', date: 'khoảng 179 TCN' },
    { id: 'i_nfd', type: 'organization', name: 'Nhà Thử Nghiệm'.normalize('NFD'), aliases: ['Triều Thử'], date: '1225-1400', description: 'Tên lưu ở dạng NFD.' },
    { id: 'j_org', type: 'organization', name: 'Vương Triều Mẫu', aliases: ['Triều Mẫu'], date: '1000–1100', description: 'Triều đại mẫu;  ', periodId: 'px' },
    { id: 'k_king1', type: 'figure', name: 'Vua Mẫu Một', date: 'sinh năm 980; lên ngôi năm 1000', description: 'Vua đầu.' },
    { id: 'l_king2', type: 'figure', name: 'Vua Mẫu Hai', date: 'xưng vương 1050', description: 'Vua sau.' },
    { id: 'm_king3', type: 'figure', name: 'Vua Mẫu Ba', date: 'trị vì 1080–1100', note: 'Ghi chú riêng.' },
    { id: 'n_event1', type: 'event', name: 'Trận Mẫu Một', date: 'ngày 5/6/1010', description: 'Trận đầu!' },
    { id: 'o_event2', type: 'event', name: 'Trận Mẫu Hai', date: 'tháng 3/1090', description: 'Trận sau?' },
    { id: 'p_event3', type: 'event', name: 'Trận Mẫu Ba', date: 'mùa xuân năm 1095', description: 'Trận cuối…' },
    { id: 'q_event4', type: 'event', name: 'Trận Mẫu Bốn', date: 'thế kỷ 11', description: 'Không rõ năm.' },
    { id: 'r_place', type: 'place', name: 'Kinh Mẫu', aliases: ['Đô Mẫu', 'Kinh Mẫu'], description: 'Kinh đô mẫu.' },
    { id: 's_self', type: 'figure', name: 'Người Tự Thân', description: 'Có quan hệ với chính mình.' },
    { id: 't_shared1', type: 'figure', name: 'Lê Văn Trùng', aliases: ['Ông Trùng'], description: 'Người trùng một.' },
    { id: 'u_shared2', type: 'figure', name: 'Lê Văn Trùng (người khác)', aliases: ['Ông Trùng'], description: 'Người trùng hai.' },
    { id: 'v_claim', type: 'event', name: 'Sự Kiện Tranh Cãi', description: 'Có nhiều thuyết.', date: '542 TCN' },
    { id: 'w_far', type: 'event', name: 'Biến Cố Xa', description: 'Hai bước.', date: '600' },
    { id: 'y_nodate', type: 'event', name: 'Trận Không Năm', aliases: ['???', '  ', '—'], date: 'không rõ năm', description: 'Không có số nào.' },
    { id: 'z_many', type: 'event', name: 'Đại Chiến Mẫu', description: 'Đại chiến; có nhiều bên tham gia', date: 'thế kỷ mười' },
    { id: 'x_bad', type: 'spaceship', name: 'Tàu' },
  ],
  relations: [
    { head: 'j_org', type: 'capital_at', tail: 'r_place', note: 'Đóng đô ở đây. ', sourceIds: ['src_a'] },
    { head: 'k_king1', type: 'founded', tail: 'j_org', sourceIds: ['src_b'] },
    { head: 'l_king2', type: 'ruled', tail: 'j_org' },
    { head: 'm_king3', type: 'served', tail: 'j_org', note: 'Vua cuối.' },
    { head: 'n_event1', type: 'part_of', tail: 'j_org' },
    { head: 'o_event2', type: 'part_of', tail: 'j_org' },
    { head: 'p_event3', type: 'part_of', tail: 'j_org' },
    { head: 'q_event4', type: 'part_of', tail: 'j_org' },
    { head: 'k_king1', type: 'led', tail: 'n_event1' },
    { head: 'l_king2', type: 'defeated', tail: 'm_king3', note: 'Năm 1090 thắng.' },
    { head: 'n_event1', type: 'occurred_at', tail: 'r_place' },
    { head: 'o_event2', type: 'resulted_in', tail: 'p_event3' },
    { head: 's_self', type: 'married', tail: 's_self' },
    { head: 'f_marker', type: 'mystery_type', tail: 'g_foreign', note: 'Quan hệ lạ!!' },
    { head: 'g_foreign', type: 'native_of', tail: 'r_place' },
    { head: 'h_astral', type: 'sibling_of', tail: 'g_foreign' },
    { head: 'i_nfd', type: 'succeeded', tail: 'j_org' },
    { head: 'v_claim', type: 'preceded', tail: 'w_far' },
    { head: 'w_far', type: 'led_to', tail: 'c_lonely' },
    { head: 't_shared1', type: 'sibling_of', tail: 'u_shared2' },
    { head: 'd_doimoi', type: 'part_of', tail: 'j_org' },
    { head: 'k_king1', type: 'led', tail: 'nonexistent' },
    { head: 'y_nodate', type: 'part_of', tail: 'j_org' },
    { head: 'k_king1', type: 'led', tail: 'z_many' },
    { head: 'l_king2', type: 'led', tail: 'z_many' },
    { head: 'm_king3', type: 'led', tail: 'z_many' },
    { head: 'a_bare', type: 'participated_in', tail: 'z_many' },
    { head: 'g_foreign', type: 'participated_in', tail: 'z_many' },
    { head: 'h_astral', type: 'participated_in', tail: 'z_many' },
    { head: 't_shared1', type: 'participated_in', tail: 'z_many' },
    { head: 'z_many', type: 'occurred_at', tail: 'r_place' },
    { head: 'z_many', type: 'defeated', tail: 'j_org' },
    { head: 'z_many', type: 'resulted_in', tail: 'o_event2' },
    { head: 'z_many', type: 'ended', tail: 'n_event1' },
    { head: 'z_many', type: 'opposed', tail: 'i_nfd' },
  ],
  periods: [
    { id: 'px', name: 'Thời mẫu', start: '1000', end: '1100' },
    { id: 'p_half', name: 'Thời nửa', start: '', end: '1700' },
  ],
  sources: [
    { id: 'src_a', title: 'Nguồn A' },
    { id: 'src_b', title: 'Nguồn B', note: 'ghi chú' },
  ],
  claims: [
    {
      id: 'cl1', topicEntityId: 'v_claim', description: 'Năm xảy ra sự kiện tranh cãi còn nhiều thuyết.',
      positions: [
        { sourceId: 'src_a', text: 'Năm 542 TCN.' },
        { sourceId: 'src_missing', text: 'Năm 540 TCN; ;  ' },
      ],
    },
    { id: 'cl2', topicEntityId: 'v_claim', description: 'Người chỉ huy sự kiện tranh cãi chưa rõ', positions: [] },
    { id: 'cl4', topicEntityId: 'v_claim', description: 'Năm xảy ra sự kiện tranh cãi còn nhiều thuyết.', positions: [{ sourceId: 'src_a', text: 'Năm 542 TCN.' }, { sourceId: 'src_missing', text: 'Năm 540 TCN; ;  ' }] },
    { id: 'cl2', topicEntityId: 'v_claim', description: 'Người chỉ huy sự kiện tranh cãi chưa rõ', positions: [] },
    { id: 'cl3', topicEntityId: 'j_org', description: 'Vương triều mẫu thành lập năm nào còn tranh cãi.', positions: [{ sourceId: 'src_b', text: 'Năm 1000' }] },
  ],
};

const SYNTHETIC_QUESTIONS: readonly string[] = [
  'Ông Trống Rỗng là ai?', 'Trống Rỗng', 'Sự Biến Trống diễn ra năm nào?', 'Sự Biến Trống và Ông Trống Rỗng có quan hệ gì?',
  'Đất Hoang ở đâu?', 'Đổi mới là gì?', 'Công cuộc Đổi mới diễn ra thế nào?', 'cong cuoc doi moi', 'Đổi Mới (bản lỗi)',
  'Người Đánh Dấu là ai?', 'Người Đánh Dấu sinh năm nào?', 'Người Đánh Dấu và Jacques Fournier có quan hệ gì?',
  'Jacques Fournier là ai?', 'Gia Phước quê ở đâu?', 'Cổ Tự là ai?', 'Cổ Tự khi nào?', 'Nhà Thử Nghiệm tồn tại khi nào?',
  'Triều Thử kế vị ai?', 'Vương Triều Mẫu tồn tại năm nào?', 'Vua đầu tiên của Triều Mẫu là ai?', 'Vua cuối cùng của Triều Mẫu là ai?',
  'Sự kiện đầu tiên của Triều Mẫu?', 'Sự kiện cuối cùng của Triều Mẫu?', 'Kết quả của Triều Mẫu là gì?', 'Triều Mẫu đóng đô ở đâu?',
  'Kinh đô của Triều Mẫu ở đâu?', 'Kinh Mẫu ở đâu?', 'Đô Mẫu gắn với triều nào?', 'Vua Mẫu Hai đánh bại Vua Mẫu Ba năm 1090 đúng không?',
  'Vua Mẫu Hai đánh bại Vua Mẫu Ba năm 1091 đúng không?', 'Vua Mẫu Hai đánh bại Vua Mẫu Một đúng không?', 'Vua Mẫu Một lãnh đạo Trận Mẫu Một?',
  'Trận Mẫu Một diễn ra khi nào?', 'Trận Mẫu Hai dẫn đến kết quả gì?', 'Trận Mẫu Ba diễn ra năm nào?', 'Trận Mẫu Bốn diễn ra khi nào?',
  'Ngày 5 tháng 6 năm 1010 có gì?', '5/6/1010', 'Năm 1090 có gì?', 'Năm 1095 có gì?', 'Năm 600 có gì?', 'Năm 542 có gì?',
  'Người Tự Thân kết hôn với ai?', 'Ông Trùng là ai?', 'Lê Văn Trùng là ai?', 'Sự Kiện Tranh Cãi năm xảy ra có nhiều thuyết không?',
  'Người chỉ huy sự kiện tranh cãi là ai?', 'Vương triều mẫu thành lập năm nào?', 'Biến Cố Xa dẫn tới đâu?', 'Tàu là gì?',
  'Ông ấy là ai?', 'Lịch sử', 'Waterloo', 'Hôm nay ăn gì',
  'Trận Không Năm diễn ra khi nào?', 'Sự kiện cuối cùng của Triều Mẫu là gì, vua đầu tiên là ai?', '???',
  'Đại Chiến Mẫu diễn ra thế nào, ai chỉ huy, ở đâu, kết quả ra sao, kết thúc khi nào, chống lại ai, đánh bại ai?',
  'Đại Chiến Mẫu ai lãnh đạo, ai tham gia, diễn ra năm nào và ở đâu?', 'Đại Chiến Mẫu có mấy bên tham gia?',
  'Ai tham gia Đại Chiến Mẫu và Trận Mẫu Một?',
  'Đại Chiến Mẫu chống lại ai, đánh bại ai, triều nào, ai chỉ huy, kết quả là gì?',
  'Vua Mẫu Một và Đại Chiến Mẫu có quan hệ gì, Vua Mẫu Hai lãnh đạo gì?',
  'Vua Mẫu Hai, Vua Mẫu Ba và Đại Chiến Mẫu lãnh đạo, đánh bại ai?',
  'Kinh Mẫu ở đâu, có sự kiện nào diễn ra, ai lãnh đạo, kết quả ra sao?',
  'Ông Trống Rỗng và Vua Mẫu Hai có quan hệ gì với nhau?', 'Năm xảy ra sự kiện tranh cãi có nhiều thuyết không, Sự Kiện Tranh Cãi năm nào?',
];

// ---------------------------------------------------------------------------

interface Case<R> {
  name: string;
  request: R;
  expected: unknown;
}

function writeFile(outDir: string, file: string, kind: 'turn' | 'refs', cases: Case<unknown>[], rows?: KgSnapshotRows) {
  const head = JSON.stringify({ kind, ...(rows ? { rows } : {}) }).slice(0, -1);
  const body = cases.map(c => JSON.stringify(c)).join(',\n');
  fs.writeFileSync(path.join(outDir, file), `${head},"cases":[\n${body}\n]}\n`);
  const size = fs.statSync(path.join(outDir, file)).size;
  console.log(`${file}: ${cases.length} ca, ${(size / 1e6).toFixed(2)} MB`);
}

function main() {
  const outDir = path.resolve(process.argv[2] ?? '.');
  const rows: KgSnapshotRows = JSON.parse(fs.readFileSync(path.join(outDir, '..', 'snapshot-rows.json'), 'utf8'));
  const snapshot = buildKgSnapshot(rows, new Date(FIXTURE_LOADED_AT));
  const synthetic = buildKgSnapshot(SYNTHETIC_ROWS, new Date(FIXTURE_LOADED_AT));
  fs.mkdirSync(outDir, { recursive: true });

  const entities = [...snapshot.entities.values()];
  const ids = entities.map(e => e.id);
  const byType = (t: string) => entities.filter(e => e.type === t).map(e => e.id);

  const turnCase = (name: string, question: string, conversation: TurnRequest['conversation'] = {}, maxSeeds?: number, s = snapshot): Case<TurnRequest> => {
    const request: TurnRequest = { question, conversation, ...(maxSeeds !== undefined ? { maxSeeds } : {}) };
    return { name, request, expected: runTurn(request, s) };
  };

  // Các trạng thái cuộc trò chuyện dùng lại.
  const conversations = (k: number): Array<[string, TurnRequest['conversation']]> => {
    const a = ids[(k * 7) % ids.length];
    const b = ids[(k * 13 + 5) % ids.length];
    const c = ids[(k * 29 + 11) % ids.length];
    return [
      ['empty', {}],
      ['nulls', { lastEntityIds: null, contextEntityIds: null }],
      ['last', { lastEntityIds: [a] }],
      ['context', { contextEntityIds: [b, c] }],
      ['both', { lastEntityIds: [a, b], contextEntityIds: [c] }],
      ['unknown-last', { lastEntityIds: ['khong_co', 42, null], contextEntityIds: [c, c, 'khong_co'] }],
      ['many', { lastEntityIds: [a, b, c, ids[(k * 3) % ids.length], ids[(k * 5 + 1) % ids.length]], contextEntityIds: [] }],
    ];
  };

  // 1. Câu viết tay × trạng thái cuộc trò chuyện.
  const hand: Case<unknown>[] = [];
  HAND_QUESTIONS.forEach((q, i) => {
    const convs = conversations(i);
    hand.push(turnCase(`hand/${i}/empty`, q));
    const [label, conv] = convs[1 + (i % (convs.length - 1))];
    hand.push(turnCase(`hand/${i}/${label}`, q, conv));
  });
  NOISE.forEach((q, i) => {
    hand.push(turnCase(`noise/${i}`, q, i % 2 ? conversations(i)[2][1] : {}));
  });
  [0, 1, 2, 5, 10].forEach(max => {
    hand.push(turnCase(`maxSeeds/${max}/many`, 'Nhà Lý, Nhà Trần, Nhà Hồ và Nhà Nguyễn khác nhau thế nào?', {}, max));
    hand.push(turnCase(`maxSeeds/${max}/date`, 'Năm 1945 có gì?', {}, max));
    hand.push(turnCase(`maxSeeds/${max}/carry`, 'Ông mất năm nào?', conversations(max)[6][1], max));
  });
  writeFile(outDir, 'turn-hand.json', 'turn', hand);

  // 2. Mỗi thực thể × các dạng câu hỏi (tên hiển thị: 4 mẫu xoay vòng; mỗi bí danh, tên đầy
  // đủ có ngoặc, bản không dấu, bản gõ sai: 1 mẫu).
  const perEntity: Case<unknown>[][] = [[], [], []];
  entities.forEach((e, i) => {
    const bucket = perEntity[i % 3];
    const name = displayName(e);
    for (let k = 0; k < 4; k += 1) {
      const t = TEMPLATES[(i * 4 + k) % TEMPLATES.length];
      bucket.push(turnCase(`entity/${e.id}/t${(i * 4 + k) % TEMPLATES.length}`, t.replace('{X}', name)));
    }
    const t1 = (i * 4 + 1 + Math.floor(rand() * TEMPLATES.length)) % TEMPLATES.length;
    if (name !== e.name) bucket.push(turnCase(`entity/${e.id}/full/t${t1}`, TEMPLATES[t1].replace('{X}', e.name)));
    e.aliases.forEach((alias, j) => {
      const t = (i + j * 11 + 3) % TEMPLATES.length;
      bucket.push(turnCase(`entity/${e.id}/alias${j}/t${t}`, TEMPLATES[t].replace('{X}', alias)));
    });
    const plainT = (i * 7 + 2) % TEMPLATES.length;
    bucket.push(turnCase(`entity/${e.id}/plain/t${plainT}`, stripAccents(TEMPLATES[plainT].replace('{X}', name)).toLowerCase()));
    if (i % 2 === 0) {
      bucket.push(turnCase(`entity/${e.id}/typo`, `${typo(name, i)} là ai?`));
    } else {
      bucket.push(turnCase(`entity/${e.id}/lower`, TEMPLATES[(i * 3) % TEMPLATES.length].replace('{X}', name).toLowerCase()));
    }
  });
  perEntity.forEach((cases, k) => writeFile(outDir, `turn-entities-${k + 1}.json`, 'turn', cases));

  // 3. Cặp thực thể: quan hệ thật (tiền đề đúng), đổi đầu (tiền đề sai), cặp ngẫu nhiên.
  const VERB_PHRASE: Record<string, string> = {
    led: 'chỉ huy', defeated: 'đánh bại', opposed: 'chống lại', authored: 'viết', founded: 'thành lập',
    moved_capital_to: 'dời đô về', capital_at: 'đóng đô ở', ended: 'kết thúc', resulted_in: 'dẫn đến',
    led_to: 'dẫn đến', built: 'xây dựng', enacted: 'ban hành', succeeded: 'kế vị', child_of: 'là con của',
    married: 'kết hôn với', native_of: 'quê ở', participated_in: 'tham gia', conquered: 'chinh phục',
    declared: 'tuyên bố', initiated: 'khởi xướng', worships: 'thờ',
  };
  const pairs: Case<unknown>[] = [];
  const relations = [...snapshot.outgoing.values()].flat();
  relations.forEach((r, i) => {
    if (i % 4 !== 0) return;
    const h = displayName(snapshot.entities.get(r.head)!);
    const t = displayName(snapshot.entities.get(r.tail)!);
    const verb = VERB_PHRASE[r.type] ?? relationLabel(r.type);
    const year = (snapshot.entities.get(r.tail)!.date ?? snapshot.entities.get(r.head)!.date ?? '').match(/\d{3,4}/)?.[0] ?? '1500';
    const forms = [
      `${h} và ${t} có quan hệ gì?`,
      `${h} ${verb} ${t} đúng không?`,
      `${h} ${verb} ${t} năm ${year} đúng không?`,
      `Có phải ${h} ${verb} ${t} năm 1111 không?`,
      `${h} ${verb} ${t} như thế nào?`,
      `Mối liên hệ giữa ${h} và ${t}?`,
      `${t} ${verb} ${h} phải không?`,
      `${h} ${verb} ${t} khi nào, ở đâu?`,
    ];
    pairs.push(turnCase(`pair/${i}/a`, forms[i % forms.length]));
    if (i % 8 === 0) pairs.push(turnCase(`pair/${i}/b`, forms[(i + 3) % forms.length]));
    const other = displayName(snapshot.entities.get(pick(byType(snapshot.entities.get(r.tail)!.type)))!);
    pairs.push(turnCase(`pair/${i}/false`, `${h} ${verb} ${other} đúng không?`));
  });
  for (let i = 0; i < 80; i += 1) {
    const a = displayName(snapshot.entities.get(pick(ids))!);
    const b = displayName(snapshot.entities.get(pick(ids))!);
    const c = displayName(snapshot.entities.get(pick(ids))!);
    const forms = [`${a} và ${b} có quan hệ gì với nhau?`, `${a}, ${b} và ${c} khác nhau thế nào?`, `${a} đánh bại ${b} đúng không?`, `${a} và ${b} ai có trước?`];
    pairs.push(turnCase(`random-pair/${i}`, forms[i % forms.length]));
  }
  writeFile(outDir, 'turn-pairs.json', 'turn', pairs);

  // 4. Ngày tháng: mọi mốc sự kiện ở dạng chữ, dạng gạch chéo, chỉ năm; năm không có sự kiện.
  const dates: Case<unknown>[] = [];
  entities.filter(e => e.date).forEach((e, i) => {
    const full = e.date!.match(/(\d{1,2})\/(\d{1,2})\/(\d{3,4})/);
    if (full) {
      dates.push(turnCase(`date/${e.id}/words`, `Ngày ${full[1]} tháng ${full[2]} năm ${full[3]} có sự kiện gì?`));
      dates.push(turnCase(`date/${e.id}/slash`, `Sự kiện ${full[1].padStart(2, '0')}/${full[2]}/${full[3]} là gì?`));
    }
    const year = e.date!.match(/\d{3,4}/)?.[0];
    if (year) {
      dates.push(turnCase(`date/${e.id}/year`, pick([`Năm ${year} có sự kiện gì?`, `Năm ${year} xảy ra chuyện gì?`, `${year}`, `Điều gì xảy ra vào năm ${year}?`])));
      if (i % 4 === 0) dates.push(turnCase(`date/${e.id}/year-ctx`, `Năm ${year} ông ấy làm gì?`, conversations(i)[2][1]));
    }
  });
  for (let y = 100; y <= 2025; y += 37) dates.push(turnCase(`date/sweep/${y}`, `Năm ${y} có gì?`));
  writeFile(outDir, 'turn-dates.json', 'turn', dates);

  // 5. Câu nối tiếp × trạng thái cuộc trò chuyện (carry / none / out_of_scope).
  const follow: Case<unknown>[] = [];
  FOLLOW_UPS.forEach((q, i) => {
    conversations(i).forEach(([label, conv]) => follow.push(turnCase(`follow/${i}/${label}`, q, conv)));
  });
  // Ngữ cảnh mở từ thực thể (contextKind=entity) và từ keypoint (≤ 5 thực thể).
  for (let i = 0; i < 60; i += 1) {
    const ctx = Array.from({ length: i % 6 }, () => pick(ids));
    follow.push(turnCase(`context/${i}`, pick(FOLLOW_UPS), { contextEntityIds: ctx, lastEntityIds: i % 3 ? [] : null }));
    follow.push(turnCase(`context-oos/${i}`, pick(['Hôm nay ăn gì?', 'Waterloo', 'Thời tiết thế nào?', 'ok']), { contextEntityIds: ctx }));
  }
  writeFile(outDir, 'turn-followups.json', 'turn', follow);

  // 6. Đồ thị tổng hợp.
  const synth: Case<unknown>[] = [];
  const synthIds = [...synthetic.entities.keys()];
  SYNTHETIC_QUESTIONS.forEach((q, i) => {
    synth.push(turnCase(`synthetic/${i}`, q, {}, undefined, synthetic));
    synth.push(turnCase(`synthetic/${i}/ctx`, q, { lastEntityIds: [synthIds[i % synthIds.length]], contextEntityIds: ['a_bare'] }, undefined, synthetic));
  });
  writeFile(outDir, 'turn-synthetic.json', 'turn', synth, SYNTHETIC_ROWS);

  // 7. coach_refs.
  const sourceIds = [...snapshot.sources.keys()];
  const refs: Case<unknown>[] = [];
  const refsCase = (name: string, request: RefsRequest, s = snapshot): Case<RefsRequest> => ({ name, request, expected: runRefs(request, s) });
  for (let i = 0; i < ids.length; i += 7) {
    const chunk = ids.slice(i, i + 7);
    refs.push(refsCase(`refs/all/${i}`, {
      entityIds: [...chunk, 'khong_co', chunk[0]],
      sourceIds: [sourceIds[i % sourceIds.length], 'nguon_la', sourceIds[(i + 1) % sourceIds.length], sourceIds[i % sourceIds.length]],
      contextEntityIds: chunk.slice(0, (i / 7) % 6),
      candidateEntityIds: [chunk[1], 'khong_co', chunk[1], ...chunk, ...chunk],
      ...(i % 2 ? { maxCandidates: (i / 7) % 8 } : {}),
    }));
  }
  refs.push(refsCase('refs/empty', { entityIds: [], sourceIds: [] }));
  refs.push(refsCase('refs/missing-keys', {}));
  refs.push(refsCase('refs/null-lists', { entityIds: [], sourceIds: [], contextEntityIds: null, candidateEntityIds: null }));
  refs.push(refsCase('refs/empty-context', { contextEntityIds: [], candidateEntityIds: [] }));
  refs.push(refsCase('refs/unknown-context', { contextEntityIds: ['khong_co', 'cung_khong'], candidateEntityIds: ['khong_co'] }));
  refs.push(refsCase('refs/non-string', { entityIds: [1, null, 'hue'], sourceIds: [2, sourceIds[0]], contextEntityIds: [3, 'hue'], candidateEntityIds: [4, 'hue', 'hue'] }));
  refs.push(refsCase('refs/all-sources', { sourceIds }));
  for (let i = 0; i < 80; i += 1) {
    const n = i % 6;
    refs.push(refsCase(`refs/context/${i}`, {
      entityIds: Array.from({ length: n }, () => pick(ids)),
      contextEntityIds: Array.from({ length: n }, () => pick(ids)),
      candidateEntityIds: Array.from({ length: (i * 3) % 11 }, () => (rand() < 0.2 ? 'khong_co' : pick(ids))),
      maxCandidates: [5, 5, 0, 1, 3, 10][i % 6],
    }));
  }
  writeFile(outDir, 'refs.json', 'refs', refs);
  const synthRefs = [
    refsCase('refs/synthetic/all', { entityIds: synthIds, sourceIds: ['src_a', 'src_b', 'src_missing'], contextEntityIds: synthIds.slice(0, 5), candidateEntityIds: synthIds }, synthetic),
    ...synthIds.map((id, i) => refsCase(`refs/synthetic/${id}`, { entityIds: [id], contextEntityIds: [id], candidateEntityIds: [id, 'x_bad'], maxCandidates: 1 + (i % 2) }, synthetic)),
    refsCase('refs/synthetic/none', { contextEntityIds: [] }, synthetic),
  ];
  writeFile(outDir, 'refs-synthetic.json', 'refs', synthRefs, SYNTHETIC_ROWS);
}

if (require.main === module) {
  main();
}
