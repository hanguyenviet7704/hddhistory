/**
 * Dump bộ đối chiếu bản chụp cho kg-service: các dòng thô Neo4j
 * (`KnowledgeGraphRepository.loadSnapshot`) và bản chụp TS dựng từ chúng.
 *
 *   NEO4J_URI=bolt://localhost:7687 npx ts-node -T -r tsconfig-paths/register \
 *     -r dotenv/config scripts/kg/kg-snapshot-fixtures.ts <outDir>
 */
import * as fs from 'fs';
import * as path from 'path';

import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { Neo4jProvider } from 'src/modules/knowledge-graph/neo4j/neo4j.provider';
import { KnowledgeGraphRepository } from 'src/modules/knowledge-graph/repository/knowledge-graph.repository';
import { buildKgSnapshot } from 'src/modules/knowledge-graph/util/kg-snapshot.builder';

export const FIXTURE_LOADED_AT = 1_700_000_000_000;

const dropUndefined = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Cùng hình với `snapshot_json` bên kg-service. */
export function snapshotJson(s: KgSnapshot) {
  const rel = (r: any) => dropUndefined({ head: r.head, type: r.type, tail: r.tail, note: r.note, sourceIds: [...r.sourceIds] });
  const mapOf = <T>(m: ReadonlyMap<string, readonly T[]>, f: (x: T) => unknown) =>
    Object.fromEntries([...m.entries()].map(([k, v]) => [k, v.map(f)]));
  return {
    version: String(s.loadedAt.getTime()),
    loadedAt: s.loadedAt.getTime(),
    entities: [...s.entities.values()].map(e =>
      dropUndefined({ id: e.id, type: e.type, name: e.name, description: e.description, note: e.note, date: e.date, aliases: [...e.aliases], periodId: e.periodId, sourceIds: [...e.sourceIds] }),
    ),
    periods: [...s.periods.values()].map(p => ({ id: p.id, name: p.name, start: p.start, end: p.end })),
    sources: [...s.sources.values()].map(x => dropUndefined({ id: x.id, title: x.title, note: x.note })),
    outgoing: mapOf(s.outgoing, rel),
    incoming: mapOf(s.incoming, rel),
    claimsByEntity: mapOf(s.claimsByEntity, (c: any) => ({
      id: c.id, topicEntityId: c.topicEntityId, description: c.description,
      positions: c.positions.map((p: any) => ({ sourceId: p.sourceId, text: p.text })),
    })),
  };
}

async function main() {
  const outDir = path.resolve(process.argv[2] ?? '.');
  const env = process.env;
  const provider = new Neo4jProvider({
    isNeo4jConfigured: true,
    neo4jUri: env.NEO4J_URI,
    neo4jUser: env.NEO4J_USER,
    neo4jPassword: env.NEO4J_PASSWORD,
  } as any);
  try {
    const rows = await new KnowledgeGraphRepository(provider).loadSnapshot();
    const snapshot = buildKgSnapshot(rows, new Date(FIXTURE_LOADED_AT));
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'snapshot-rows.json'), JSON.stringify(rows, null, 1));
    fs.writeFileSync(path.join(outDir, 'snapshot.json'), JSON.stringify(snapshotJson(snapshot), null, 1));
    console.log(`rows: ${rows.entities.length} thực thể, ${rows.relations.length} quan hệ, ${rows.claims.length} nhận định → ${outDir}`);
  } finally {
    await provider.onModuleDestroy();
  }
}

if (require.main === module) {
  main().catch(e => { console.error(e); process.exit(1); });
}
