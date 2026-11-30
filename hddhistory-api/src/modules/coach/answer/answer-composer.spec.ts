import { composeAnswer } from './answer-composer';
import { linkQuestion } from './link-question';
import {
  cited,
  claimSentences,
  profileSentence,
  rankSentence,
  relationSentence,
  whenSentence,
} from './sentence-templates';
import { buildFacts } from '../retrieval/fact-builder';
import { seedSnapshot } from '../testing/coach-test-snapshot';

const snapshot = seedSnapshot();
const entity = (id: string) => snapshot.entities.get(id)!;

function answer(question: string) {
  const link = linkQuestion(question, {}, snapshot, 3);
  const composed = composeAnswer(question, link.seeds, snapshot, buildFacts(link.seeds, snapshot));
  return { ...composed, link };
}

describe('sentence templates', () => {
  it('cites before the final period and capitalises', () => {
    expect(cited('nhà Trần đóng đô tại Thăng Long.', 3)).toBe('Nhà Trần đóng đô tại Thăng Long [F3].');
  });

  it('relation sentence keeps the note', () => {
    const rel = snapshot.outgoing.get('nha_tran')!.find(r => r.type === 'defeated')!;
    expect(relationSentence(rel, snapshot)).toBe(
      'Nhà Trần đánh bại Mông Cổ – nhà Nguyên (Ba lần: 1258, 1285, 1288)',
    );
  });

  it('profile, when and rank sentences', () => {
    expect(profileSentence(entity('hoi_nghi_dien_hong'))).toMatch(/^Hội nghị Diên Hồng là sự kiện \(1284\): /);
    expect(whenSentence(entity('nha_tran'))).toMatch(/^Nhà Trần tồn tại từ năm 1225 đến năm 1400\./);
    expect(rankSentence(entity('tran_canh_thai_tong'), entity('nha_tran'), 'first', 'vua trị vì')).toBe(
      'Trong tư liệu, vua trị vì sớm nhất gắn với Nhà Trần là Trần Thái Tông (sinh năm 1218, mất năm 1277; trị vì 1225–1258)',
    );
  });

  it('claim lists every position with its source', () => {
    const claim = snapshot.claimsByEntity.get('trieu_da')![0];
    const lines = claimSentences(claim, snapshot);
    expect(lines).toHaveLength(1 + claim.positions.length);
    expect(lines[1]).toMatch(/^Theo Đại Việt sử ký toàn thư: /);
  });
});

describe('composeAnswer on the real graph', () => {
  it('first ruler by reign year', () => {
    const r = answer('Ai là vua đầu tiên của nhà Trần?');
    expect(r.status).toBe('answered');
    expect(r.answer).toMatch(/^Trong tư liệu, vua trị vì sớm nhất gắn với Nhà Trần là Trần Thái Tông/);
  });

  it('alias Phú Xuân → Huế, dynasties that had their capital there', () => {
    const r = answer('Kinh đô Phú Xuân ở đâu và gắn với triều đại nào?');
    expect(r.subjects[0]).toBe('hue');
    expect(r.answer).toContain('Nhà Nguyễn đóng đô tại Huế');
    expect(r.answer).not.toContain('Cách mạng tháng Tám');
  });

  it('false premise: named enemy contradicts the graph', () => {
    const r = answer('Quang Trung đánh bại quân Minh năm 1789 đúng không?');
    expect(r.answer).toMatch(/^Không đúng theo tư liệu: tư liệu không ghi Nguyễn Huệ đánh bại Nhà Minh\./);
    expect(r.answer).toContain('Nguyễn Huệ đánh bại Nhà Thanh');
  });

  it('true premise is confirmed with its fact', () => {
    const r = answer('Ngô Quyền đánh bại quân Nam Hán đúng không?');
    expect(r.answer).toMatch(/^Đúng theo tư liệu\. Ngô Quyền đánh bại/);
  });

  it('disputed topic shows every position', () => {
    const r = answer('Triệu Đà thôn tính Âu Lạc năm nào?');
    expect(r.answer).toContain('Các nguồn chưa thống nhất');
    expect(r.answer).toContain('Theo Đại Việt sử ký toàn thư');
    expect(r.answer).toContain('Theo Lịch sử Việt Nam');
  });

  it('promotes the neighbouring event the question is about', () => {
    const r = answer('Pháp nổ súng xâm lược Việt Nam ở đâu năm 1858?');
    expect(r.answer).toContain('Đà Nẵng');
  });

  it('no direct relation between two figures is said plainly', () => {
    const r = answer('Ngô Quyền và Lý Thường Kiệt có quan hệ gì với nhau?');
    expect(r.answer).toMatch(/^Tư liệu không ghi quan hệ trực tiếp giữa Ngô Quyền và Lý Thường Kiệt\./);
  });

  it('every marker points at a returned fact', () => {
    const r = answer('Khởi nghĩa Lam Sơn kết thúc như thế nào?');
    const ns = new Set(r.facts.map(f => f.n));
    expect(r.citedFacts.length).toBeGreaterThan(0);
    r.citedFacts.forEach(n => expect(ns.has(n)).toBe(true));
    expect(r.answer).toContain('Hội thề Đông Quan');
  });
});
