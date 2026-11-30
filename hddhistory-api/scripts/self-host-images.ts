/**
 * Kéo ảnh bài học đang hotlink từ Wikimedia về kho của chính dự án (Cloudflare R2,
 * qua R2Service của module file), rồi đổi URL trong Mongo.
 *
 * Phạm vi (Mongo, DB trong MONGODB_URI):
 *   - trường `image` của courses, lessons, keypoints, learning_item;
 *   - khối ảnh `documents[].document[].data.url.<locale>` của learning_item.
 * MySQL không chứa URL ảnh ngoài (đã quét), nên không đụng.
 *
 * Mỗi URL ngoài: tải một lần -> thu về tối đa 1280px cạnh dài -> WebP q82 ->
 * PUT lên R2 với key cố định `self-hosted/wikimedia/<sha1(url)[:16]>.webp`
 * (chạy lại thì ghi đè đúng object đó, không sinh rác) -> URL mới =
 * `${CLOUDFLARE_R2_CDN}/<key>`.
 *
 * Ghi DB (chỉ thêm, app cũ vẫn chạy): URL đổi tại chỗ; URL gốc giữ trong
 * `imageOriginalUrl` (cạnh `image`) và `data.originalUrl.<locale>` (cạnh
 * `data.url`). Dòng ghi công `data.content` KHÔNG bị sửa. Chạy lại an toàn: chỉ
 * xử lý URL còn trỏ ra host ngoài.
 *
 * Bắt buộc chọn một chế độ:
 *   npx ts-node scripts/self-host-images.ts --dry-run   (tải + nén để đo, không upload, không ghi DB)
 *   npx ts-node scripts/self-host-images.ts --apply     (upload R2 + ghi DB)
 * Tuỳ chọn: --seed-file=scripts/data/vn-history-curriculum.json (cũng chuyển ảnh
 *           của file seed và ghi lại `image` + thêm `imageOriginalUrl`), --limit=N, --out=<mapping.json> (mặc định ./self-host-images-mapping.json),
 *           --cache-dir=<thư mục tải về> (mặc định tmp).
 *
 * Chế độ thay ảnh (`--replace=<spec.json>`, đi cùng --dry-run/--apply): dùng khi
 * ảnh gốc đã bị Wikimedia xoá. Spec là mảng
 *   { learningItemId, sectionTitle, oldUrl, sourceUrl, originalUrl, caption }
 * Khối ảnh được chọn = khối ảnh đầu tiên sau khối tiêu đề `sectionTitle` trong
 * learning_item đó, và chỉ khi `data.url.vi` vẫn bằng `oldUrl` (chạy lại thì bỏ
 * qua). Ảnh mới tải từ `sourceUrl`, nén, lưu R2 như trên; ghi `data.url.vi`,
 * `data.originalUrl.vi` = `originalUrl`, `data.content.vi` = `caption` (ghi công
 * của ảnh mới), và thêm `data.replacedUrl.vi` = URL ảnh cũ.
 */
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { config as loadEnv } from 'dotenv';
import * as mongoose from 'mongoose';
import * as sharp from 'sharp';

import { R2Service } from '../src/modules/file/cloudflare/config/r2.config';

import { serialize } from './fetch-card-images';

loadEnv({ quiet: true } as never);

const HOST_RE = /^https?:\/\/(upload|thumb)\.wikimedia\.org\//i;
const MAX_SIDE = 1280;
const WEBP_QUALITY = 82;
const MIN_INTERVAL_MS = 3000;
/** Trần thời gian chờ theo Retry-After của Wikimedia cho mỗi lần thử. */
const MAX_RETRY_AFTER_MS = 15 * 60 * 1000;
/** Script chỉ ghi dưới prefix này; không bao giờ xoá hay ghi đè object đã có. */
const KEY_PREFIX = 'self-hosted/wikimedia/';
const USER_AGENT =
  'HDDhistoryImageSelfHost/1.0 (Vietnamese history learning app) node-fetch';
const TOP_LEVEL_COLLECTIONS = ['courses', 'lessons', 'keypoints', 'learning_item'];

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) =>
  args.find((a) => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=');
const DRY = flag('dry-run');
const APPLY = flag('apply');
const LIMIT = Number(opt('limit') || 0);
const OUT = path.resolve(opt('out') || 'self-host-images-mapping.json');
const SEED_FILE = opt('seed-file') ? path.resolve(opt('seed-file')) : undefined;
const REPLACE = opt('replace') ? path.resolve(opt('replace')) : undefined;
const CACHE_DIR = path.resolve(
  opt('cache-dir') || path.join(os.tmpdir(), 'hddhistory-self-host-images'),
);

interface MapEntry {
  oldUrl: string;
  newUrl: string;
  key: string;
  bytesBefore?: number;
  bytesAfter?: number;
  width?: number;
  height?: number;
  status: 'planned' | 'uploaded' | 'existing' | 'failed';
  error?: string;
}

const keyFor = (url: string) =>
  `${KEY_PREFIX}${createHash('sha1').update(url).digest('hex').slice(0, 16)}.webp`;

let lastFetch = 0;
async function download(url: string): Promise<Buffer> {
  const file = path.join(CACHE_DIR, createHash('sha1').update(url).digest('hex'));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  let retryAfterMs = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    const backoff = Math.max(MIN_INTERVAL_MS * 2 ** attempt, retryAfterMs);
    const wait = lastFetch + backoff - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastFetch = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 429 || res.status >= 500) {
      // Wikimedia trả Retry-After (thường 600 s) khi chặn theo IP; thử lại
      // sớm hơn chỉ kéo dài lệnh chặn.
      const sec = Number(res.headers.get('retry-after'));
      retryAfterMs = Number.isFinite(sec) && sec > 0
        ? Math.min(sec * 1000, MAX_RETRY_AFTER_MS)
        : 0;
      if (retryAfterMs) {
        console.warn(`  ${res.status}, chờ ${Math.round(retryAfterMs / 1000)} s theo Retry-After`);
      }
      continue;
    }
    if (res.status === 404 || res.status === 410) {
      throw new Error(
        `HTTP ${res.status}: file không còn trên Wikimedia (có thể đã bị xoá), cần thay ảnh`,
      );
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(file, buf);
    return buf;
  }
  throw new Error('HTTP retry exhausted');
}

async function collectUrls(db: mongoose.Connection['db']): Promise<Set<string>> {
  const urls = new Set<string>();
  for (const c of TOP_LEVEL_COLLECTIONS) {
    for (const u of await db.collection(c).distinct('image', { image: HOST_RE })) {
      urls.add(u);
    }
  }
  const cur = db
    .collection('learning_item')
    .find({ 'documents.document.data.url': { $exists: true } }, { projection: { documents: 1 } });
  for await (const d of cur) {
    for (const block of blocks(d)) {
      for (const u of Object.values(block.data.url)) {
        if (typeof u === 'string' && HOST_RE.test(u)) urls.add(u);
      }
    }
  }
  return urls;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function blocks(d: any): any[] {
  const out = [];
  for (const doc of d.documents ?? []) {
    for (const b of doc?.document ?? []) {
      if (b?.data?.url && typeof b.data.url === 'object') out.push(b);
    }
  }
  return out;
}

async function rewriteDb(db: mongoose.Connection['db'], map: Map<string, string>) {
  let top = 0;
  let blk = 0;
  for (const c of TOP_LEVEL_COLLECTIONS) {
    for (const [oldUrl, newUrl] of map) {
      const r = await db
        .collection(c)
        .updateMany({ image: oldUrl }, { $set: { image: newUrl, imageOriginalUrl: oldUrl } });
      top += r.modifiedCount;
    }
  }
  const cur = db
    .collection('learning_item')
    .find({ 'documents.document.data.url': { $exists: true } }, { projection: { documents: 1 } });
  for await (const d of cur) {
    let changed = false;
    for (const b of blocks(d)) {
      for (const [loc, u] of Object.entries(b.data.url)) {
        const nu = typeof u === 'string' ? map.get(u) : undefined;
        if (!nu) continue;
        b.data.originalUrl = { ...(b.data.originalUrl ?? {}), [loc]: u };
        b.data.url[loc] = nu;
        changed = true;
        blk++;
      }
    }
    if (changed) {
      await db
        .collection('learning_item')
        .updateOne({ _id: d._id }, { $set: { documents: d.documents } });
    }
  }
  return { top, blk };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedImageHolders(v: any, out: any[] = []): any[] {
  if (Array.isArray(v)) v.forEach((x) => seedImageHolders(x, out));
  else if (v && typeof v === 'object') {
    if (typeof v.image === 'string') out.push(v);
    Object.values(v).forEach((x) => seedImageHolders(x, out));
  }
  return out;
}

/**
 * Đổi `image` trong file seed; URL gốc vào `imageOriginalUrl` (đặt ngay sau
 * `image`). imageSource/imageAuthor/imageLicense/imageFile giữ nguyên.
 */
function rewriteSeed(file: string, map: Map<string, string>): number {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  let n = 0;
  for (const h of seedImageHolders(data)) {
    const nu = map.get(h.image);
    if (!nu) continue;
    const old = h.image;
    const entries = Object.entries(h);
    for (const k of Object.keys(h)) delete h[k];
    for (const [k, v] of entries) {
      if (k === 'imageOriginalUrl') continue;
      h[k] = k === 'image' ? nu : v;
      if (k === 'image') h.imageOriginalUrl = old;
    }
    n++;
  }
  fs.writeFileSync(file, serialize(data) + '\n');
  return n;
}

interface ReplaceSpec {
  learningItemId: string;
  sectionTitle: string;
  oldUrl: string;
  sourceUrl: string;
  originalUrl: string;
  caption: string;
}

/** Thay khối ảnh có ảnh gốc đã mất bằng ảnh mới (xem chú thích đầu file). */
async function runReplace(
  db: mongoose.Connection['db'],
  r2: R2Service | null,
  cdn: string,
  specFile: string,
) {
  const specs: ReplaceSpec[] = JSON.parse(fs.readFileSync(specFile, 'utf8'));
  const hosted = new Map<string, MapEntry>();
  const results = [];
  for (const s of specs) {
    const r: Record<string, unknown> = { ...s, status: 'planned' };
    try {
      const item = await db
        .collection('learning_item')
        .findOne({ _id: new mongoose.Types.ObjectId(s.learningItemId) }, { projection: { documents: 1 } });
      if (!item) throw new Error('không thấy learning_item');
      // Tìm khối ảnh đầu tiên sau khối tiêu đề sectionTitle.
      let target: { di: number; bi: number } | undefined;
      (item.documents ?? []).forEach((doc, di) => {
        const bl = doc?.document ?? [];
        const ti = bl.findIndex((b) => b?.type === 'title' && b?.data?.content?.vi === s.sectionTitle);
        if (ti < 0 || target) return;
        const bi = bl.findIndex((b, i) => i > ti && b?.type === 'image');
        if (bi >= 0) target = { di, bi };
      });
      if (!target) throw new Error(`không thấy khối ảnh sau tiêu đề "${s.sectionTitle}"`);
      const block = item.documents[target.di].document[target.bi];
      if (block?.data?.url?.vi !== s.oldUrl) {
        r.status = 'skipped';
        r.note = 'khối ảnh không còn trỏ oldUrl (đã thay rồi?)';
        results.push(r);
        console.log(`skipped  ${s.sectionTitle}`);
        continue;
      }
      let e = hosted.get(s.sourceUrl);
      if (!e) {
        const key = keyFor(s.sourceUrl);
        if (!key.startsWith(KEY_PREFIX) || key.includes('..')) throw new Error(`key ngoài prefix: ${key}`);
        e = { oldUrl: s.sourceUrl, newUrl: `${cdn}/${key}`, key, status: 'planned' };
        const src = await download(s.sourceUrl);
        const out = await sharp(src, { failOn: 'none' })
          .rotate()
          .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY })
          .toBuffer({ resolveWithObject: true });
        Object.assign(e, {
          bytesBefore: src.length,
          bytesAfter: out.data.length,
          width: out.info.width,
          height: out.info.height,
        });
        if (r2 && (await r2.getFileInfo(key)).exists) {
          e.status = 'existing';
        } else if (r2) {
          await r2.uploadFile(key, out.data, 'image/webp', { sourceUrl: s.sourceUrl }, {
            cacheControl: 'public, max-age=31536000, immutable',
            contentLength: out.data.length,
          });
          e.status = 'uploaded';
        }
        hosted.set(s.sourceUrl, e);
      }
      Object.assign(r, { newUrl: e.newUrl, key: e.key, bytesBefore: e.bytesBefore, bytesAfter: e.bytesAfter, upload: e.status });
      if (r2 && e.status !== 'planned') {
        const p = `documents.${target.di}.document.${target.bi}.data`;
        const res = await db.collection('learning_item').updateOne(
          { _id: item._id, [`${p}.url.vi`]: s.oldUrl },
          {
            $set: {
              [`${p}.url.vi`]: e.newUrl,
              [`${p}.originalUrl.vi`]: s.originalUrl,
              [`${p}.content.vi`]: s.caption,
              [`${p}.replacedUrl.vi`]: s.oldUrl,
            },
          },
        );
        r.status = res.modifiedCount ? 'replaced' : 'skipped';
      }
    } catch (err) {
      r.status = 'failed';
      r.error = (err as Error).message;
    }
    results.push(r);
    console.log(`${r.status} ${r.bytesBefore ?? '-'} -> ${r.bytesAfter ?? '-'} ${s.sectionTitle} => ${r.newUrl ?? '-'}`);
  }
  const summary = {
    mode: `${DRY ? 'dry-run' : 'apply'} replace`,
    at: new Date().toISOString(),
    total: results.length,
    replaced: results.filter((x) => x.status === 'replaced').length,
    failed: results.filter((x) => x.status === 'failed').length,
  };
  fs.writeFileSync(OUT, JSON.stringify({ summary, entries: results }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Mapping: ${OUT}`);
}

async function main() {
  if (DRY === APPLY) {
    console.error('Chọn đúng một chế độ: --dry-run hoặc --apply');
    process.exit(2);
  }
  const cdn = process.env.CLOUDFLARE_R2_CDN;
  if (!cdn || !process.env.MONGODB_URI) throw new Error('Thiếu CLOUDFLARE_R2_CDN / MONGODB_URI');
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const r2 = APPLY
    ? new R2Service(
        {
          accountId: process.env.CLOUDFLARE_R2_ACCOUNT_ID,
          accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
          secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
          bucketName: process.env.CLOUDFLARE_R2_BUCKET_NAME,
        },
        // R2Service chỉ đọc CLOUDFLARE_R2_CDN qua configService.get.
        { get: (k: string) => process.env[k] } as never,
      )
    : null;

  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  if (REPLACE) {
    await runReplace(db, r2, cdn, REPLACE);
    await mongoose.disconnect();
    return;
  }
  const urlSet = await collectUrls(db);
  if (SEED_FILE) {
    for (const h of seedImageHolders(JSON.parse(fs.readFileSync(SEED_FILE, 'utf8')))) {
      if (HOST_RE.test(h.image)) urlSet.add(h.image);
    }
  }
  let urls = [...urlSet];
  if (LIMIT) urls = urls.slice(0, LIMIT);
  console.log(`${DRY ? '[dry-run] ' : ''}${urls.length} URL ngoài cần chuyển; CDN host ${new URL(cdn).host}`);

  const entries: MapEntry[] = [];
  const done = new Map<string, string>();
  for (const [i, url] of urls.entries()) {
    const key = keyFor(url);
    const e: MapEntry = { oldUrl: url, newUrl: `${cdn}/${key}`, key, status: 'planned' };
    try {
      const src = await download(url);
      const out = await sharp(src, { failOn: 'none' })
        .rotate()
        .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer({ resolveWithObject: true });
      Object.assign(e, {
        bytesBefore: src.length,
        bytesAfter: out.data.length,
        width: out.info.width,
        height: out.info.height,
      });
      if (!key.startsWith(KEY_PREFIX) || key.includes('..')) {
        throw new Error(`key ngoài prefix: ${key}`);
      }
      if (r2 && (await r2.getFileInfo(key)).exists) {
        e.status = 'existing';
        done.set(url, e.newUrl);
      } else if (r2) {
        await r2.uploadFile(key, out.data, 'image/webp', { sourceUrl: url }, {
          cacheControl: 'public, max-age=31536000, immutable',
          contentLength: out.data.length,
        });
        e.status = 'uploaded';
        done.set(url, e.newUrl);
      }
    } catch (err) {
      e.status = 'failed';
      e.error = (err as Error).message;
    }
    entries.push(e);
    console.log(`${i + 1}/${urls.length} ${e.status} ${e.bytesBefore ?? '-'} -> ${e.bytesAfter ?? '-'} ${url.slice(0, 90)}`);
  }

  let dbResult = { top: 0, blk: 0 };
  let seedRewritten = 0;
  if (APPLY && done.size) {
    dbResult = await rewriteDb(db, done);
    if (SEED_FILE) seedRewritten = rewriteSeed(SEED_FILE, done);
  }

  const sum = (k: 'bytesBefore' | 'bytesAfter') =>
    entries.reduce((s, e) => s + (e[k] ?? 0), 0);
  const summary = {
    mode: DRY ? 'dry-run' : 'apply',
    at: new Date().toISOString(),
    cdnHost: new URL(cdn).host,
    total: entries.length,
    failed: entries.filter((e) => e.status === 'failed').length,
    uploaded: entries.filter((e) => e.status === 'uploaded').length,
    alreadyInBucket: entries.filter((e) => e.status === 'existing').length,
    seedImagesRewritten: seedRewritten,
    bytesBefore: sum('bytesBefore'),
    bytesAfter: sum('bytesAfter'),
    dbUpdated: { topLevelImageDocs: dbResult.top, documentBlocks: dbResult.blk },
  };
  // Giữ lại các dòng đã chuyển ở lần chạy trước (lần sau chúng không còn là URL ngoài).
  let previous: MapEntry[] = [];
  if (fs.existsSync(OUT)) {
    try {
      previous = (JSON.parse(fs.readFileSync(OUT, 'utf8')).entries ?? []).filter(
        (p: MapEntry) => (p.status === 'uploaded' || p.status === 'existing') && !entries.some((e) => e.oldUrl === p.oldUrl),
      );
    } catch {
      previous = [];
    }
  }
  fs.writeFileSync(OUT, JSON.stringify({ summary, entries: [...previous, ...entries] }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Mapping: ${OUT}`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
