import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { normalizeVietnamese } from 'src/modules/knowledge-graph/util/normalize-vietnamese.util';

import { stripParenthetical } from './kg-graph.util';

/**
 * Nhận diện thực thể đồ thị trong một đoạn chữ, không cần LLM.
 *
 * Dùng ở hai chỗ, và PHẢI là cùng một bộ luật ở cả hai:
 * - câu hỏi → seed (bước 3 của một lượt hỏi);
 * - câu trả lời → các thực thể nó nhắc tới, để validator đối chiếu với tập
 *   thực thể của dữ kiện (bước 7).
 *
 * Luật:
 * - Dạng bề mặt của một thực thể: tên đầy đủ, tên bỏ phần `( … )`, từng bí
 *   danh. Tách từ bằng cách coi mọi dấu câu, gạch nối, gạch ngang là khoảng
 *   trắng ("Mông-Nguyên" = "Mông Nguyên", "1075–1077" = "1075 1077").
 * - Dạng ≥ 2 từ khớp khi người gõ đúng dấu, HOẶC gõ hoàn toàn không dấu. Một
 *   đoạn gõ dấu khác ("to như") không khớp dạng bỏ dấu của "Tố Như".
 * - Dạng 1 từ chỉ khớp khi đúng dấu ("Huế" ≠ "huệ", "hue" không khớp gì).
 * - So dấu không phân biệt kiểu bỏ dấu cũ/mới ("hoà" = "hòa", "thuỷ" =
 *   "thủy"): dấu thanh được dời về cuối âm tiết trước khi so.
 * - Khớp theo ranh giới từ, dạng dài nhất thắng, không chồng lấn; kết quả
 *   theo vị trí xuất hiện.
 */

/**
 * Dạng bề mặt KHÔNG BAO GIỜ dùng để khớp — trùng từ thường tới mức khớp nhầm
 * nhiều hơn khớp đúng. Các thực thể này vẫn nhận ra được qua dạng khác.
 *
 * - `đổi mới`: tên trần của `doi_moi_1986`; "đổi mới" là động từ thông dụng
 *   ("đổi mới cách học"). Vẫn khớp "công cuộc Đổi mới", "Đổi mới năm 1986".
 */
export const DENYLISTED_SURFACE_FORMS: readonly string[] = Object.freeze([
  'đổi mới',
]);

/**
 * Dạng bỏ dấu KHÔNG được khớp (người gõ không dấu sẽ không nhận ra các dạng
 * này; gõ đúng dấu thì vẫn khớp), vì bản không dấu trùng một cụm từ thường:
 *
 * - `to nhu`     Tố Như (Nguyễn Du)        ↔ "to như"
 * - `de tham`    Đề Thám                   ↔ "để thăm" ("đi Huế để thăm…")
 * - `dang trong` Đàng Trong                ↔ "đang trong"
 * - `dang ngoai` Đàng Ngoài                ↔ "đang ngoài"
 * - `trieu dinh` triều Đinh (Nhà Đinh)     ↔ "triều đình"
 * - `thuoc minh` thuộc Minh                ↔ "thuộc mình"
 * - `chong my`   chống Mỹ                  ↔ "chồng Mỹ"
 * - `chua tien`  chúa Tiên (Nguyễn Hoàng)  ↔ "chưa tiện"
 * - `dong da`    Đống Đa                   ↔ "đông đá"
 * - `chiem thanh` Chiêm Thành              ↔ "chiếm thành"
 * - `nha minh`   nhà Minh                  ↔ "nhà mình"
 * - `gia dinh`   Gia Định (Sài Gòn)        ↔ "gia đình"
 * - `my chau`    Mỵ Châu                   ↔ "Mỹ châu"
 * - `dong do`    Đông Đô (Thăng Long)      ↔ "đóng đô"
 * - `dong quan`  Đông Quan (Thăng Long)    ↔ "đông quân"
 *
 * Rà từ cả 176 tên + bí danh (2026-09-30), rồi 13 thực thể và 3 bí danh thêm
 * ngày 2026-10-27: đây là những cặp mà nghĩa thường của bản không dấu hay xuất
 * hiện trong câu hỏi thật. Cặp hiếm gặp (vd "hy van", "le hoan") cố ý không
 * liệt kê.
 */
export const ACCENTED_ONLY_SURFACE_FORMS: readonly string[] = Object.freeze([
  'to nhu',
  'de tham',
  'dang trong',
  'dang ngoai',
  'trieu dinh',
  'thuoc minh',
  'chong my',
  'chua tien',
  'dong da',
  'chiem thanh',
  'nha minh',
  'gia dinh',
  'my chau',
  'dong do',
  'dong quan',
]);

/**
 * Cụm từ không phải thực thể nhưng CHIẾM chỗ của nó khi so, để một thực thể
 * ngắn hơn không khớp lấn vào giữa:
 *
 * - `việt nam`: "miền Nam Việt Nam" chứa "Nam Việt" (nước của Triệu Đà).
 * - `thành phố hồ chí minh`, `tp hồ chí minh`: thành phố, không phải con người.
 *
 * Dạng thực thể DÀI HƠN vẫn thắng ("Việt Nam Cộng hòa", "Chiến tranh Việt
 * Nam"); bằng độ dài thì cụm chặn thắng.
 */
export const NON_ENTITY_PHRASES: readonly string[] = Object.freeze([
  'việt nam',
  'thành phố hồ chí minh',
  'tp hồ chí minh',
]);

export interface EntityMention {
  entityId: string;
  /** Chỉ số từ (token) đầu, tính cả. */
  start: number;
  /** Chỉ số từ cuối, không tính. */
  end: number;
  /** Đoạn đã khớp, dạng đã tách từ. */
  text: string;
}

export interface EntityLinkResult {
  /** Tối đa `max`, theo vị trí xuất hiện đầu tiên. */
  entityIds: string[];
  mentions: EntityMention[];
}

/** Dấu thanh (huyền, sắc, ngã, hỏi, nặng) ở dạng tổ hợp NFD. */
const TONE_MARKS = /[̣̀́̃̉]/g;

/** Chữ thường NFC, mọi thứ không phải chữ/số thành khoảng trắng, tách từ. */
export function tokenize(text: string): string[] {
  return (text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Khoá so có dấu của một từ: dấu thanh dời về cuối, dấu mũ/móc/trăng giữ nguyên. */
function toneKey(token: string): string {
  const decomposed = token.normalize('NFD');
  const tones = (decomposed.match(TONE_MARKS) ?? []).sort().join('');
  return decomposed.replace(TONE_MARKS, '') + tones;
}

function plainKey(token: string): string {
  return normalizeVietnamese(token);
}

interface SurfaceForm {
  entityIds: string[];
  accented: string[];
  plain: string[];
  /** Dạng bỏ dấu có được khớp không. */
  allowPlain: boolean;
  blocker: boolean;
}

interface LinkerIndex {
  byAccented: Map<string, SurfaceForm[]>;
  byPlain: Map<string, SurfaceForm[]>;
}

const DENYLIST_KEYS = new Set(
  DENYLISTED_SURFACE_FORMS.map(form => tokenize(form).map(toneKey).join(' ')),
);
const ACCENTED_ONLY_KEYS = new Set(
  ACCENTED_ONLY_SURFACE_FORMS.map(form => tokenize(form).map(plainKey).join(' ')),
);

/** Dạng bề mặt có bị loại khỏi việc khớp không (vd "Đổi Mới"). */
export function isDenylistedSurfaceForm(text: string): boolean {
  return DENYLIST_KEYS.has(tokenize(text).map(toneKey).join(' '));
}

function addForm(
  forms: Map<string, SurfaceForm>,
  surface: string,
  entityId: string | null,
): void {
  const tokens = tokenize(surface);
  if (!tokens.length) return;

  const accented = tokens.map(toneKey);
  const key = accented.join(' ');
  if (entityId && DENYLIST_KEYS.has(key)) return;

  const existing = forms.get(key);
  if (existing) {
    if (entityId && !existing.entityIds.includes(entityId)) {
      existing.entityIds.push(entityId);
      existing.blocker = false;
    }
    return;
  }

  const plain = tokens.map(plainKey);
  forms.set(key, {
    entityIds: entityId ? [entityId] : [],
    accented,
    plain,
    allowPlain: tokens.length >= 2 && !ACCENTED_ONLY_KEYS.has(plain.join(' ')),
    blocker: !entityId,
  });
}

function pushTo(map: Map<string, SurfaceForm[]>, key: string, form: SurfaceForm) {
  const list = map.get(key);
  if (list) list.push(form);
  else map.set(key, [form]);
}

function buildIndex(snapshot: KgSnapshot): LinkerIndex {
  const forms = new Map<string, SurfaceForm>();
  for (const entity of snapshot.entities.values()) {
    addForm(forms, entity.name, entity.id);
    addForm(forms, stripParenthetical(entity.name), entity.id);
    for (const alias of entity.aliases) addForm(forms, alias, entity.id);
  }
  for (const phrase of NON_ENTITY_PHRASES) addForm(forms, phrase, null);

  const byAccented = new Map<string, SurfaceForm[]>();
  const byPlain = new Map<string, SurfaceForm[]>();
  for (const form of forms.values()) {
    pushTo(byAccented, form.accented[0], form);
    if (form.allowPlain) pushTo(byPlain, form.plain[0], form);
  }
  return { byAccented, byPlain };
}

// Một chỉ mục cho mỗi bản chụp: bản chụp bất biến và được thay nguyên khối
// khi nạp lại, nên WeakMap vừa đúng vừa tự dọn khi bản cũ bị bỏ.
const INDEX_CACHE = new WeakMap<KgSnapshot, LinkerIndex>();

function indexFor(snapshot: KgSnapshot): LinkerIndex {
  let index = INDEX_CACHE.get(snapshot);
  if (!index) {
    index = buildIndex(snapshot);
    INDEX_CACHE.set(snapshot, index);
  }
  return index;
}

function sameAt(keys: string[], at: number, form: string[]): boolean {
  if (at + form.length > keys.length) return false;
  for (let i = 0; i < form.length; i += 1) {
    if (keys[at + i] !== form[i]) return false;
  }
  return true;
}

interface Candidate {
  form: SurfaceForm;
  start: number;
  end: number;
}

/** Mọi thực thể được nhắc tới trong `text`, theo vị trí, không chồng lấn. */
export function findEntityMentions(
  text: string,
  snapshot: KgSnapshot,
): EntityMention[] {
  const tokens = tokenize(text);
  if (!tokens.length) return [];

  const index = indexFor(snapshot);
  const accented = tokens.map(toneKey);
  const plain = tokens.map(plainKey);
  const unaccented = tokens.map((token, i) => plain[i] === token);

  const candidates: Candidate[] = [];
  for (let start = 0; start < tokens.length; start += 1) {
    const seen = new Set<SurfaceForm>();
    for (const form of index.byAccented.get(accented[start]) ?? []) {
      if (sameAt(accented, start, form.accented)) {
        seen.add(form);
        candidates.push({ form, start, end: start + form.accented.length });
      }
    }
    for (const form of index.byPlain.get(plain[start]) ?? []) {
      if (seen.has(form) || !sameAt(plain, start, form.plain)) continue;
      const end = start + form.plain.length;
      // Chỉ nhận dạng bỏ dấu khi cả đoạn được gõ không dấu.
      if (unaccented.slice(start, end).every(Boolean)) {
        candidates.push({ form, start, end });
      }
    }
  }

  candidates.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) ||
      Number(b.form.blocker) - Number(a.form.blocker) ||
      a.start - b.start,
  );

  const taken = new Array<boolean>(tokens.length).fill(false);
  const picked: Candidate[] = [];
  for (const candidate of candidates) {
    let free = true;
    for (let i = candidate.start; i < candidate.end; i += 1) {
      if (taken[i]) {
        free = false;
        break;
      }
    }
    if (!free) continue;
    for (let i = candidate.start; i < candidate.end; i += 1) taken[i] = true;
    picked.push(candidate);
  }

  return picked
    .filter(candidate => !candidate.form.blocker)
    .sort((a, b) => a.start - b.start)
    .flatMap(candidate =>
      candidate.form.entityIds.map(entityId => ({
        entityId,
        start: candidate.start,
        end: candidate.end,
        text: tokens.slice(candidate.start, candidate.end).join(' '),
      })),
    );
}

/** Seed của một câu hỏi: tối đa `max` thực thể, theo vị trí xuất hiện. */
export function linkEntities(
  text: string,
  snapshot: KgSnapshot,
  max = 3,
): EntityLinkResult {
  const mentions = findEntityMentions(text, snapshot);
  const entityIds: string[] = [];
  for (const mention of mentions) {
    if (entityIds.length >= max) break;
    if (!entityIds.includes(mention.entityId)) entityIds.push(mention.entityId);
  }
  return { entityIds, mentions };
}
