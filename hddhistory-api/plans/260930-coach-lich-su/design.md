# Coach lịch sử — hỏi–đáp dựa trên đồ thị tri thức

Ngày: 2026-09-30 · Nhánh: `feature/coach-lich-su` (api, admin, flutter, knowledge-graph)

## 1. Mục tiêu

Thay coach thói quen/kỹ năng mềm thừa hưởng từ MeUp bằng một coach **hỏi–đáp
lịch sử Việt Nam**. Người học hỏi tự do, coach trả lời **chỉ từ dữ kiện trong đồ
thị tri thức** (Neo4j: 176 thực thể, 205 quan hệ, 12 thời kỳ, 11 nguồn), dẫn số
hiệu dữ kiện và nguồn, rồi gợi ý thực thể để hỏi tiếp.

Tiêu chí thành công:
- Câu hỏi có nhắc thực thể trong đồ thị → câu trả lời ngắn, mọi khẳng định có
  dẫn `[n]`, danh sách dữ kiện kèm nguồn hiển thị được.
- Câu trả lời không bao giờ chứa năm/con số hoặc thực thể đã biết mà không có
  trong dữ kiện đưa vào (server kiểm tra, không tin LLM).
- Đồ thị không có dữ liệu → nói rõ "tư liệu chưa có", gợi ý thực thể gần nhất.
- Câu hỏi không phải lịch sử → từ chối lịch sự.

## 2. Quyết định đã chốt

| # | Quyết định |
|---|---|
| D1 | Xoá sạch coach cũ ở api, admin, flutter và `coach-seed/`, viết lại từ đầu |
| D2 | Kiểu chat: hỏi–đáp tự do (không có chế độ đố) |
| D3 | Căn cứ: **chỉ từ đồ thị**; server loại câu trả lời có năm/thực thể ngoài dữ kiện |
| D4 | Lối vào Flutter: bubble nổi, trang hồ sơ thực thể, màn hình hoàn thành keypoint (+ deeplink `coach`) |
| D5 | Truy xuất hướng A: nhận diện thực thể → mở rộng lân cận → dữ kiện đánh số → Gemini → kiểm tra |
| D6 | LLM giữ Gemini (đã có `GEMINI_API_KEY`/`GEMINI_MODEL`), gọi REST không stream |
| D7 | Collection Mongo mới tiền tố `history_coach_*`; 22 collection `coach_*` cũ **giữ nguyên, không drop** |

Ngoài phạm vi: stream token, giọng nói, locale khác `vi`, web app
(`hddhistory-web`), drop collection cũ, chế độ đố.

## 3. Gỡ bỏ coach cũ (mỗi repo một commit `refactor(coach): gỡ bỏ coach thói quen cũ`)

### hddhistory-api
- Xoá cả `src/modules/coach/` (159 file) và `CoachModule` trong `src/app.module.ts`.
- `week-recap` (`src/modules/courses/src/modules/progress/src/modules/week-recap/`):
  bỏ khối coach (import CoachDayLog/Plan/Reflection module+service,
  `CHANGE_BLOCK_MIN_WEEKS`, `IWeekRecapCoach`, trường coach trong schema). Tuần
  tổng kết vẫn chạy, chỉ bớt phần coach.
- `analytics`: xoá `coach-dashboard.*` (service, repository, constant, interface,
  spec) và route `GET /analytics/dashboard/coach`.
- `notification`: bỏ `COACH_PLAN_REMINDER` (enum, template mặc định, luật skip
  trong dispatch). Kiểm tra DTO/validation template không vỡ khi DB còn bản ghi cũ
  mang type này (nếu có `@IsEnum` trên dữ liệu đọc ra thì giữ đọc được).
- `socket`: bỏ `COACH_CHUNK/STARTED/ENDED`, `coachRoomFor` và việc join room.
- `deeplink`: **giữ** key `coach` trong catalog (trỏ sang coach mới); sửa mô tả.
- `habit`: **giữ** giá trị `COACH` của nguồn check-in (dữ liệu cũ).
- `configuration.ts`: bỏ getter không còn ai dùng (`GEMINI_SCENE_MODEL`…); giữ
  `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_FALLBACK_MODELS`.
- Cổng: `npm run build` qua.

### hddhistory-admin
- Xoá `src/pages/coach/`, `services/coachService.ts`, `services/coachProfileService.ts`,
  `types/interface/coach.interface.ts`, `types/interface/coachStats.interface.ts`,
  `utils/coachContentKinds.ts`, 7 route coach, mục "AI Coach" ở Sidebar, khối coach
  profile trong `UserManagement.tsx`, lời gọi coach trong `dashboardService.ts`
  (và chỗ dùng), nhãn `coach_plan_reminder` ở trang Thông báo, nhãn audit coach.
- Cổng: `npx tsc --noEmit` qua.

### hddhistory-flutter
- Xoá `lib/src/coach/`, `assets/i18n/vi/coach.yaml`, `test/unit/coach/`, sự kiện
  tracking `coach_*`, phần coach trong model/entity week-recap (mood chip từ coach).
- Bỏ các chỗ gắn: `lib/src/src.dart`, `lib/core/utils/utils.dart`,
  `scaffod_layout.dart` (CoachBubbleHost, kCoachBubbleGap), `home_page.dart`
  (coachBubbleClearance), `keypoint_complete_page.dart` (CoachKeypointInvite),
  `deeplink_cubit.dart` (mở sheet coach — tạm thời no-op, coach mới nối lại).
- Gỡ `socket_io_client` khỏi `pubspec.yaml` nếu không còn ai dùng.
- Chạy lại `build_runner` + `slang`. Cổng: `flutter analyze` không thêm lỗi so với baseline.

### Root workspace
- `coach-seed/` chuyển vào `~/.Trash` (không nằm trong git; chứa `token.txt`,
  `token-live.txt` của API dev MeUp — nên thu hồi phía đó).

## 4. Dữ liệu đồ thị (hddhistory-api)

### 4a. Bí danh — ĐÃ LÀM
`aliases?: string[]` cho 107 thực thể (163 bí danh) trong
`src/modules/knowledge-graph/data/vn_history_seed.json`, chép giống hệt sang
`knowledge-graph/data/vn_history/vn_history_seed.json`. **Cần người rà nội dung.**
Phần trong ngoặc của tên (vd "Trần Hưng Đạo (Trần Quốc Tuấn)") KHÔNG tự thành bí
danh — những cái hợp lệ đã được liệt kê tay; những cái như "(Trung Quốc)",
"(1075–1077)" cố ý không dùng.

### 4b. Seeder Neo4j (`scripts/seed-knowledge-graph.ts`) — nạp thêm
- `Entity.date` (chuỗi, vd "1075–1077"), `Entity.aliases` (mảng chuỗi).
- `RELATION.sourceIds` (mảng id nguồn).
- Nhận định tranh cãi: `(:Claim {id, description})-[:ABOUT]->(:Entity)` và
  `(:Claim)-[:POSITION {text}]->(:Source)`; unique constraint `Claim.id`.
- `--reset` xoá cả `:Claim`. Vẫn MERGE, chạy lại được.
- Không đổi 3 endpoint REST hiện có (Flutter/web dùng).

### 4c. Bản chụp đồ thị trong bộ nhớ (module `knowledge-graph`, export)
- `KnowledgeGraphRepository.loadSnapshot()` — 4 truy vấn đọc: entities (+period_id,
  date, aliases, sourceIds), relations (head, type, tail, note, sourceIds),
  periods+sources, claims (+positions).
- `KnowledgeGraphSnapshotService.get(): Promise<KgSnapshot>`:
  - nạp lười lần đầu; sau 10 phút thì lần gọi kế tiếp trả bản cũ và nạp lại nền;
  - Neo4j lỗi khi chưa có bản nào → ném `ServiceUnavailableException` (503) thông
    điệp "Tư liệu lịch sử tạm thời chưa truy cập được"; đã có bản → giữ bản cũ.
- `KgSnapshot` (bất biến):
  ```ts
  interface KgSnapshotEntity { id; type: 'figure'|'event'|'organization'|'place';
    name; description?; note?; date?; aliases: string[]; periodId?; sourceIds: string[] }
  interface KgSnapshotRelation { head: string; type: string; tail: string;
    note?: string; sourceIds: string[] }
  interface KgSnapshotClaim { id; topicEntityId; description;
    positions: { sourceId: string; text: string }[] }
  interface KgSnapshot {
    entities: Map<string, KgSnapshotEntity>;
    periods: Map<string, IKgPeriod>;
    sources: Map<string, IKgSource>;
    outgoing: Map<string, KgSnapshotRelation[]>;  // theo head
    incoming: Map<string, KgSnapshotRelation[]>;  // theo tail
    claimsByEntity: Map<string, KgSnapshotClaim[]>;
    loadedAt: Date;
  }
  ```
- `kg-relation-labels.ts`: nhãn tiếng Việt cho 35 loại quan hệ, **lấy đúng cách
  gọi của Flutter** (`lib/src/knowledge_graph/presentation/widgets/kg_labels.dart`),
  kèm nhãn chiều ngược (incoming) nếu Flutter có; nhãn loại thực thể
  (nhân vật/sự kiện/tổ chức–triều đại/địa danh).

### 4d. Keypoint ↔ thực thể
- Schema Keypoint (Mongo) thêm `entityIds: string[]` (mặc định `[]`, index thường).
- `curriculum.builder.ts` ghi `entityIds` = hợp (giữ thứ tự, bỏ trùng) các
  `entityIds` của các thẻ trong bài vào keypoint (seed mới).
- Script `scripts/backfill-keypoint-entities.ts` + `npm run backfill:keypoint-entities`
  (`--dry-run`): đọc curriculum + seed, tính `lessonKey` y như builder, tìm keypoint
  có `tag` chứa `lessonKey`, **chỉ `$set: { entityIds }`**; in số đã cập nhật / không tìm thấy.

## 5. Coach mới — API (`src/modules/coach/`, viết lại)

### 5a. Cấu trúc
```
coach/
  coach.module.ts           imports: KnowledgeGraphModule, AuthModule(forwardRef nếu cần),
                            MongooseModule.forFeature, KeypointModule (repo keypoint)
  coach.controller.ts       người học
  coach-admin.controller.ts admin
  coach.service.ts          điều phối một lượt hỏi
  coach-admin.service.ts
  coach-di.check.ts         dựng module qua injector của Nest, không chạm DB
  retrieval/entity-linker.ts      (+ .spec.ts)  thuần
  retrieval/fact-builder.ts       (+ .spec.ts)  thuần
  retrieval/suggestions.ts        (+ .spec.ts)  thuần
  answer/answer-validator.ts      (+ .spec.ts)  thuần
  answer/coach-prompt.ts          thuần
  answer/fallback-answer.ts       thuần
  ai/coach-gemini.client.ts       HTTP Gemini
  dto/ interface/ enum/ repository/ schema/
```
Tuân thủ AGENTS.md: controller chỉ transport, service không chạm ORM, repository
là lớp duy nhất đụng DB.

Collections (Mongo):
- `history_coach_configs` — 1 bản ghi `{ key:'default', enabled:boolean=true,
  model:string|null=null, dailyQuestionLimit:number=50 }`. Thiếu → dùng mặc định.
- `history_coach_conversations` — `{ userId, contextKind:'free'|'entity'|'keypoint',
  entityId?, keypointId?, title?, contextEntityIds:string[], lastEntityIds:string[],
  turnCount, createdAt, updatedAt }`, index `{userId, updatedAt:-1}`.
- `history_coach_turns` — `{ conversationId, userId, question, linkMethod:
  'match'|'llm'|'carry'|'none', seedEntityIds, facts:[{n,text,entityIds,sourceIds}],
  citedFacts:number[], answer, status, followUpEntityIds, validationErrors:string[],
  model?, latencyMs, inputTokens?, outputTokens?, createdAt }`,
  index `{conversationId, createdAt}`, `{userId, createdAt}`, `{status, createdAt:-1}`.

### 5b. Hợp đồng HTTP (tất cả `@UseGuards(AuthGuard)`, prefix `/api/v1`)

Người học:
| Method | Path | Body/Query | Trả về |
|---|---|---|---|
| GET | `/coach/status` | — | `{ enabled: boolean }` |
| POST | `/coach/conversations` | `{ entityId?: string; keypointId?: string }` (tối đa một) | `CoachConversationView` |
| GET | `/coach/conversations/:id` | — | `CoachConversationView` (kèm `turns`) |
| POST | `/coach/conversations/:id/turns` | `{ text: string }` (trim, 1–500 ký tự) | `CoachTurnView` |

Admin (theo quy ước AuthGuard-only như `onboarding-taxonomy`):
| Method | Path | Body/Query | Trả về |
|---|---|---|---|
| GET | `/coach/admin/config` | — | `CoachConfigView` |
| PUT | `/coach/admin/config` | `{ enabled?: boolean; model?: string\|null; dailyQuestionLimit?: number (1–1000) }` | `CoachConfigView` |
| GET | `/coach/admin/turns` | `status?`, `q?` (tìm trong question), `page=1`, `limit=20 (≤100)` | `{ items: CoachAdminTurnView[]; total; page; limit }` |

Kiểu (JSON, ngày dạng ISO string):
```ts
type CoachEntityType = 'figure' | 'event' | 'organization' | 'place';
interface CoachEntityRef { id: string; type: CoachEntityType; name: string }
type CoachTurnStatus = 'answered' | 'no_data' | 'out_of_scope' | 'fallback';

interface CoachFactView { n: number; text: string; sources: string[] } // tên nguồn

interface CoachTurnView {
  id: string;
  question: string;
  answer: string;            // có marker [1], [2]… khớp facts[].n
  status: CoachTurnStatus;
  facts: CoachFactView[];    // chỉ dữ kiện được dẫn, đánh số lại 1..k theo thứ tự dẫn
  entities: CoachEntityRef[];   // thực thể coach dựa vào (seed)
  followUps: CoachEntityRef[];  // 0–3 thực thể gợi ý hỏi tiếp
  suggestions: string[];        // 0–3 câu hỏi gợi ý tiếp
  createdAt: string;
}

interface CoachConversationView {
  id: string;
  context: { kind: 'free' | 'entity' | 'keypoint'; title: string | null;
             entities: CoachEntityRef[] };
  suggestions: string[];     // câu hỏi gợi ý mở đầu (3)
  turns: CoachTurnView[];    // POST tạo mới → []
  createdAt: string;
}

interface CoachConfigView { enabled: boolean; model: string | null;
  defaultModel: string; dailyQuestionLimit: number }

interface CoachAdminTurnView extends CoachTurnView {
  conversationId: string; userId: string; linkMethod: string;
  allFacts: { n: number; text: string }[]; validationErrors: string[];
  model: string | null; latencyMs: number;
}
```

Lỗi (dùng exception filter chung của app; `message` tiếng Việt):
| HTTP | Khi nào |
|---|---|
| 400 | text rỗng/quá 500, gửi cả entityId lẫn keypointId, entityId không có trong đồ thị |
| 403 | `enabled=false` (trừ `/coach/status`) — "Coach đang tạm nghỉ" |
| 404 | conversation/keypoint không tồn tại hoặc không thuộc user |
| 429 | vượt `dailyQuestionLimit` (đếm turn của user từ 00:00 giờ Asia/Ho_Chi_Minh) |
| 503 | bản chụp đồ thị chưa có và Neo4j không truy cập được |

Lỗi Gemini **không** thành lỗi HTTP: lượt đó trả `status:'fallback'` (có dữ kiện)
hoặc `no_data`.

### 5c. Mở cuộc trò chuyện
- `entityId` → context `entity`, title = tên (bỏ phần ngoặc), `contextEntityIds=[id]`.
- `keypointId` → đọc keypoint (qua repository), title = `title.vi`,
  `contextEntityIds = keypoint.entityIds` (≤5 đầu tiên); rỗng thì vẫn mở được
  (context entities rỗng, gợi ý kiểu free).
- không có gì → `free`, title null.
- `suggestions` mở đầu: `suggestions.forContext(contextEntities, snapshot)` — 3 câu;
  free → lấy 3 thực thể bậc cao nhất khác loại (vd Trần Hưng Đạo, Nhà Lý, Điện Biên Phủ).

### 5d. Một lượt hỏi (`CoachService.ask`)
1. Kiểm tra config.enabled, quyền sở hữu conversation, giới hạn ngày.
2. `snapshot = await kgSnapshot.get()`.
3. **Nhận diện** `entityLinker.link(text, snapshot)`:
   - Dạng bề mặt của mỗi thực thể: tên đầy đủ, tên bỏ phần `( … )`, từng alias.
   - Chuẩn hoá: lowercase NFC, thay dấu câu/gạch nối bằng khoảng trắng, gộp khoảng
     trắng. Dạng bỏ dấu dùng `normalizeVietnamese` sẵn có.
   - Dạng **≥ 2 từ** khớp cả có dấu lẫn bỏ dấu; dạng **1 từ** chỉ khớp khi có dấu
     (tránh "hue" ⊂ "Nguyễn Huệ", "Huế" ≠ "huệ").
   - Khớp theo ranh giới từ, ưu tiên dạng dài nhất, không chồng lấn; thứ tự theo vị
     trí xuất hiện; tối đa 3 seed.
   - Denylist dạng bề mặt trùng từ thường: tối thiểu `đổi mới` (tên trần của
     `doi_moi_1986`); implementer rà danh sách tên để bổ sung nếu thấy tên trần là
     từ thông dụng.
   - Kết quả `method:'match'`.
4. Không khớp gì → **LLM linking** (`coach-gemini.client` với prompt ngắn): đưa
   danh sách `id | tên | bí danh` (≈176 dòng), tên các thực thể "gợi ý" (context +
   `lastEntityIds`), câu hỏi, 3 lượt trước (chỉ câu hỏi). Schema trả
   `{ isHistoryQuestion: boolean, entityIds: string[] }` (≤3, lọc id tồn tại).
   - `isHistoryQuestion=false` → trả `out_of_scope` (câu cố định), không gọi tiếp.
   - rỗng → `no_data`.
   - Gemini lỗi/không cấu hình → dùng `lastEntityIds` rồi `contextEntityIds`
     (`method:'carry'`); vẫn rỗng → `no_data` (`method:'none'`).
5. **Dữ kiện** `factBuilder.build(seedIds, snapshot, { maxFacts: 40 })` — thứ tự ưu tiên:
   1. hồ sơ mỗi seed: `"{tên} — {loại}; thời kỳ {period.name} ({start} – {end}); {date?}: {description} {note?}"`
   2. quan hệ 1 bước (ra và vào) của seed: `"{head} {nhãn quan hệ} {tail}{. note}"`
   3. nhận định tranh cãi về seed: `"Các nguồn chưa thống nhất: {description} {nguồn A}: {text}; {nguồn B}: {text}"`
   4. hồ sơ ngắn láng giềng 1 bước: `"{tên}: {description}"`
   5. quan hệ 2 bước (của láng giềng), nếu còn chỗ.
   Mỗi fact: `{ n, text, entityIds (mọi thực thể nhắc tới), sourceIds }`; tên
   nguồn lấy từ `sources`. Không lặp quan hệ.
6. **Sinh** (`coach-prompt.buildAnswerPrompt`): `systemInstruction` = luật, `contents`
   = 3 lượt trước (hỏi + trả lời), dữ kiện dạng `[F{n}] {text} (nguồn: …)`, câu hỏi.
   Luật chính:
   - Là "Coach lịch sử" của HDDhistory, tiếng Việt, xưng "mình", gọi "bạn", thân
     thiện, 2–5 câu, ≤ 120 từ.
   - Chỉ dùng dữ kiện được đánh số; mỗi câu khẳng định kết thúc bằng `[F{n}]`.
   - Không nêu năm, con số, tên người/địa danh/sự kiện không có trong dữ kiện.
   - Dữ kiện không đủ → `status:'insufficient'`. Câu hỏi không về lịch sử Việt Nam
     → `status:'out_of_scope'`.
   - Có nhận định tranh cãi liên quan → nêu các thuyết và nguồn, không phân xử.
   - `followUpEntityIds`: 0–3 id từ dữ kiện đáng hỏi tiếp.
   Schema JSON: `{ status: 'answered'|'insufficient'|'out_of_scope', answer: string,
   citedFacts: number[], followUpEntityIds: string[] }`. `temperature 0.2`.
7. **Kiểm tra** `answerValidator.validate(result, facts, snapshot)` → `errors[]`:
   - `answered` phải có ≥1 `citedFacts`, mọi số nằm trong 1..n; mọi marker `[F{k}]`
     trong answer nằm trong 1..n.
   - Mọi số nguyên ≥ 2 chữ số trong answer (năm, số lượng) phải xuất hiện như một
     token số trong văn bản của các dữ kiện đã đưa vào (vd "1288", "40", "938").
   - Mọi thực thể trong snapshot mà `entityLinker` nhận ra trong answer phải thuộc
     tập `entityIds` của các dữ kiện đã đưa vào.
   - `followUpEntityIds` không tồn tại → lọc bỏ (không tính là lỗi).
   Có lỗi → gọi lại **một lần**, kèm danh sách lỗi. Vẫn lỗi hoặc Gemini hỏng →
   `fallback`.
8. **Trạng thái**:
   - `answered` → giữ.
   - `insufficient` → `no_data`, câu cố định: "Tư liệu của app chưa có đủ thông tin
     để trả lời câu này. Bạn thử hỏi về {tên các followUps} nhé." (followUps từ láng giềng seed).
   - `out_of_scope` → câu cố định: "Mình chỉ trò chuyện được về lịch sử Việt Nam
     thôi. Bạn muốn tìm hiểu nhân vật, sự kiện hay triều đại nào?"
   - `fallback` → `fallbackAnswer(facts)`: "Mình chưa diễn đạt chắc chắn được, đây là
     những gì tư liệu ghi lại: {fact 1} [1] {fact 2} [2] {fact 3} [3]" (3 dữ kiện đầu của seed đầu tiên).
   - Không có seed → `no_data` câu: "Tư liệu của app chưa có thông tin về điều bạn
     hỏi. Bạn thử hỏi về một nhân vật, sự kiện hay triều đại cụ thể nhé."
9. **Hậu xử lý**: đánh số lại dữ kiện được dẫn theo thứ tự xuất hiện đầu tiên trong
   answer → `facts` 1..k, thay `[F{n}]` bằng `[k]`, bỏ marker lạ.
   `followUps`: id hợp lệ từ LLM (không phải seed), thiếu thì bù láng giềng 1 bước
   bậc cao của seed; tối đa 3. `suggestions = suggestions.forEntities(followUps)`.
10. Lưu turn; cập nhật conversation (`lastEntityIds = seeds` nếu có, `turnCount++`).

### 5e. Gợi ý câu hỏi (`suggestions.ts`, thuần, không LLM)
Theo loại thực thể (tên bỏ phần ngoặc):
- figure: "{tên} là ai?", "{tên} có vai trò gì trong {sự kiện liên quan}?" (nếu có quan hệ tới event)
- event: "{tên} diễn ra thế nào?", "Ai lãnh đạo {tên}?" (nếu có quan hệ `led`)
- organization: "{tên} được thành lập ra sao?"
- place: "{tên} gắn với những sự kiện nào?"
Tối đa 3, không trùng.

### 5f. Gemini client (`ai/coach-gemini.client.ts`)
- `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`,
  header `x-goog-api-key`, body `{ systemInstruction, contents, generationConfig:
  { temperature, responseMimeType:'application/json', responseSchema, maxOutputTokens: 1024 } }`.
- model = `config.model ?? GEMINI_MODEL`; 429/5xx → lần lượt `GEMINI_FALLBACK_MODELS`.
- timeout `GEMINI_TIMEOUT_MS` (AbortController). Không có API key →
  `isConfigured() = false` (service đi thẳng nhánh carry/fallback).
- Trả `{ data, model, inputTokens, outputTokens, latencyMs }`; log lỗi bằng logger
  của app, không log API key.

### 5g. Kiểm thử (chạy từng file, không chạy cả suite)
`entity-linker.spec.ts`, `fact-builder.spec.ts`, `answer-validator.spec.ts`,
`suggestions.spec.ts`, `coach.service.spec.ts` (mock repo, snapshot, gemini: các
nhánh match/llm/carry/none, retry rồi fallback, 403/429). Cổng: `npm run build`,
`npx ts-node -r tsconfig-paths/register src/modules/coach/coach-di.check.ts`.

## 6. Coach mới — Flutter (`lib/src/coach/`, viết lại)

- **data**: `coach_api.dart` (Retrofit, 4 endpoint người học, hằng số trong
  `lib/core/constants/manual/endpoint.dart`), model freezed/json khớp 5b,
  `coach_repository.dart`.
- **domain**: entities (`CoachConversation`, `CoachTurn`, `CoachFact`,
  `CoachEntityRef`, `CoachContext`, enum `CoachTurnStatus`), `ICoachRepository`,
  use case: `GetCoachStatus`, `StartCoachConversation`, `GetCoachConversation`, `AskCoach`.
- **presentation**:
  - `CoachStatusCubit` (enabled; nạp một lần khi vào shell, lỗi → ẩn bubble).
  - `CoachCubit` (conversation, turns, pending question, sending, error) qua
    `runUseCase` của `cubit_usecase_handler`.
  - `showCoachSheet(context, {String? entityId, String? keypointId, String? entryName})`
    — modal sheet cao ~90%: header (tiêu đề context), danh sách tin (câu hỏi phải,
    câu trả lời trái), marker `[n]` hiển thị dạng số nhỏ, mục "Nguồn" gập/mở liệt kê
    `facts` (text + nguồn), chip `followUps` (bấm → hỏi "Kể cho mình về {tên}"),
    chip `suggestions` (bấm → hỏi nguyên câu), trạng thái `no_data`/`out_of_scope`/
    `fallback` có kiểu hiển thị riêng nhẹ nhàng, chỉ báo "đang soạn…" khi chờ,
    composer (TextField ≤500, nút gửi, khoá khi đang gửi).
  - Lỗi: 403 "Coach đang tạm nghỉ", 429 "Hôm nay bạn đã hỏi đủ số câu, mai hỏi tiếp nhé",
    503 "Tư liệu lịch sử tạm thời chưa truy cập được", mạng → nút thử lại.
  - `AppText` truncate mặc định → nội dung câu trả lời dùng `maxLines: 100`.
- **Lối vào**:
  1. `CoachBubble` nổi trên các tab gốc Home/Khoá học/Thư viện (gắn lại ở
     `scaffod_layout.dart`, chừa chỗ ở `home_page.dart`), chỉ hiện khi enabled.
  2. Trang hồ sơ thực thể (`knowledge_graph_profile_page.dart`): nút
     "Hỏi Coach về {tên}" → `showCoachSheet(entityId)`.
  3. `keypoint_complete_page.dart`: nút "Hỏi Coach về bài này" → `showCoachSheet(keypointId)`.
  4. Deeplink `coach` (`deeplink_cubit.dart`) → `showCoachSheet()`.
- i18n: `assets/i18n/vi/coach.yaml` (repo chỉ có locale `vi`), rồi `dart run slang`.
- Tracking: `coach_open {entry}`, `coach_ask {status}`, `coach_follow_up_tap`.
- Codegen: `build_runner` rồi `slang`. Cổng: `flutter analyze` không thêm lỗi.

## 7. Coach mới — Admin

- Trang `src/pages/coach/CoachPage.tsx`, route `/coach`, mục Sidebar "Coach lịch sử".
- Khối cấu hình: công tắc bật/tắt, ô model (placeholder = `defaultModel`, để trống
  = dùng mặc định), số câu hỏi/ngày; nút Lưu.
- Bảng nhật ký câu hỏi: lọc trạng thái (tất cả/answered/no_data/out_of_scope/fallback),
  ô tìm; cột: thời gian, câu hỏi, chip trạng thái, thực thể, câu trả lời (rút gọn),
  model, độ trễ; mở dòng → toàn bộ câu trả lời, dữ kiện đã đưa vào, lỗi kiểm tra.
  Mục đích: thấy câu hỏi `no_data` để bổ sung đồ thị.
- `services/coachService.ts` qua `axiosClient`, `types/interface/coach.interface.ts`
  khớp 5b. Cổng: `npx tsc --noEmit`.

## 8. Thứ tự commit

- knowledge-graph: `feat(data): thêm bí danh…` — đã làm.
- api: (đã làm) `fix(curriculum)…`, `fix(community)…`, `feat(knowledge-graph): thêm bí danh…`;
  tiếp: `refactor(coach): gỡ bỏ coach thói quen cũ` →
  `feat(knowledge-graph): nạp ngày, nguồn quan hệ, nhận định và bí danh vào Neo4j` →
  `feat(knowledge-graph): bản chụp đồ thị trong bộ nhớ và nhãn quan hệ tiếng Việt` →
  `feat(keypoint): lưu entityIds của bài và script backfill` →
  `feat(coach): coach hỏi–đáp lịch sử dựa trên đồ thị tri thức` → `docs: spec coach lịch sử`.
- admin: `refactor(coach): gỡ bỏ các trang coach cũ` → `feat(coach): trang cấu hình và nhật ký coach lịch sử`.
- flutter: `refactor(coach): gỡ bỏ coach thói quen cũ` → `feat(coach): coach hỏi–đáp lịch sử`.

## 9. Triển khai

API và Flutter phải lên cùng nhau. Sau khi deploy API: chạy
`npm run seed:knowledge-graph` (nạp ngày/nguồn/claim/bí danh) và
`npm run backfill:keypoint-entities`. Coach mặc định bật; tắt ở admin nếu cần.
