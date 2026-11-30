/**
 * Bản chụp đồ thị dựng từ tệp seed thật, CHỈ cho các spec của coach.
 *
 * Dùng dữ liệu thật thay vì dựng tay vài thực thể: phần khó của linker và
 * fact-builder là va chạm giữa 176 tên + bí danh thật, thứ mà một fixture tự
 * chế sẽ không bao giờ có.
 */
import * as fs from 'fs';
import * as path from 'path';

import {
  KgSnapshot,
  KgSnapshotRows,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { buildKgSnapshot } from 'src/modules/knowledge-graph/util/kg-snapshot.builder';

interface SeedFile {
  periods: Array<{ id: string; name: string; start: string; end: string }>;
  sources: Array<{ id: string; title: string; note?: string }>;
  entities: Array<{
    id: string;
    type: string;
    name: string;
    aliases?: string[];
    date?: string | null;
    description?: string;
    note?: string;
    period_id?: string | null;
    source_ids?: string[];
  }>;
  relations: Array<{
    head: string;
    relation: string;
    tail: string;
    note?: string;
    source_ids?: string[];
  }>;
  claims?: Array<{
    id: string;
    topic_entity_id: string;
    description: string;
    positions: Array<{ source_id: string; claim: string }>;
  }>;
}

export const SEED_FILE = path.join(
  __dirname,
  '..',
  '..',
  'knowledge-graph',
  'data',
  'vn_history_seed.json',
);

export function seedRows(): KgSnapshotRows {
  const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf-8')) as SeedFile;

  return {
    entities: seed.entities.map(e => ({
      id: e.id,
      type: e.type,
      name: e.name,
      description: e.description ?? null,
      note: e.note ?? null,
      date: e.date ?? null,
      aliases: e.aliases ?? [],
      periodId: e.period_id ?? null,
      sourceIds: e.source_ids ?? [],
    })),
    relations: seed.relations.map(r => ({
      head: r.head,
      type: r.relation,
      tail: r.tail,
      note: r.note ?? null,
      sourceIds: r.source_ids ?? [],
    })),
    periods: seed.periods,
    sources: seed.sources,
    claims: (seed.claims ?? []).map(c => ({
      id: c.id,
      topicEntityId: c.topic_entity_id,
      description: c.description,
      positions: c.positions.map(p => ({ sourceId: p.source_id, text: p.claim })),
    })),
  };
}

let cached: KgSnapshot | null = null;

/** Một bản chụp dùng chung cho cả tệp spec (bản chụp bất biến). */
export function seedSnapshot(): KgSnapshot {
  if (!cached) {
    cached = buildKgSnapshot(seedRows(), new Date('2026-09-30T00:00:00Z'));
  }
  return cached;
}
