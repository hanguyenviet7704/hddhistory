/**
 * Seeds official Ministry exam papers from scripts/data/exam-*.json into
 * `exam_papers`, so "Luyện đề THPT" has content on a fresh environment.
 *
 * Idempotent: upserts by (year, code). Existing papers are left untouched, so
 * edits made in hddhistory-admin (teacher-approved answers/explanations) are
 * never clobbered. Papers are inserted as DRAFT — publish them from the admin
 * panel once the answer key has been checked against the Ministry's key.
 *
 * Run: npm run seed:exams          (reads MONGODB_URI from env/.env)
 */
import 'dotenv/config';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import mongoose from 'mongoose';

const PaperSchema = new mongoose.Schema(
  {
    code: String,
    title: String,
    year: Number,
    subject: String,
    source: String,
    durationMinutes: Number,
    questions: [mongoose.Schema.Types.Mixed],
    questionCount: Number,
    status: String,
    answerSource: String,
    answerVerified: Boolean,
    explanationStatus: String,
  },
  { collection: 'exam_papers', timestamps: true },
);

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(uri);
  const Paper = mongoose.model('SeedExamPaper', PaperSchema);

  const dir = join(__dirname, 'data');
  const files = readdirSync(dir).filter((f) => /^exam-.*\.json$/.test(f));
  for (const f of files) {
    const doc = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const res = await Paper.updateOne(
      { year: doc.year, code: doc.code },
      { $setOnInsert: { ...doc, questionCount: doc.questions.length } },
      { upsert: true },
    );
    console.log(
      `${f}: ${res.upsertedCount ? 'inserted' : 'already present (left as is)'}`,
    );
  }
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
