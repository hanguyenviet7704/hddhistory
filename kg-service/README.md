# kg-service

Đồ thị tri thức lịch sử của HDDhistory. Đây là nơi **duy nhất** chạm Neo4j và chạy logic trên đồ thị. `hddhistory-api` (NestJS) chỉ giữ endpoint, kiểm tra đầu vào, Mongo và Gemini, và gọi sang service này qua HTTP.

| Phần | Endpoint | Trước đây ở hddhistory-api |
|---|---|---|
| Tra cứu | `GET /v1/overview`, `/v1/entities`, `/v1/entities/{id}`, `/v1/entities/{id}/related` | `knowledge-graph/repository` |
| Bản chụp trong bộ nhớ | `GET /v1/snapshot`, `POST /v1/snapshot/refresh` | `KnowledgeGraphSnapshotService` + `kg-snapshot.builder` |
| Coach lịch sử | `POST /v1/coach/turn`, `/v1/coach/refs` | `coach/answer`, `coach/retrieval` |
| Sinh câu hỏi | `POST /v1/questions/paths`, `/validate`, `/validate-draft`, `/check-entities` | `generated-question/util` |
| Sửa đồ thị (trang admin) | `GET /v1/admin/meta`, `POST /v1/admin/entities`, `PUT /v1/admin/entities/{id}`, `POST`/`DELETE /v1/admin/relations` | (mới) |
| Nạp Neo4j từ tệp / xuất ra tệp | `uv run kg-seed`, `uv run kg-export` | `npm run seed:knowledge-graph` |

## Chạy

```bash
uv sync
cp .env.example .env          # NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD, KG_SERVICE_TOKEN
uv run kg-seed                # Neo4j trống: nạp data/vn_history_seed.json (xem "Neo4j là nguồn chuẩn")
uv run uvicorn kg_service.app:app --port 8200
```

Docker: `docker build -t kg-service .` rồi chạy với các biến trên, cổng 8200, **một worker** (bản chụp nằm trong RAM của tiến trình). Nạp dữ liệu trong container bằng `uv run --no-sync kg-seed`. Chạy seeder kèm `--refresh-url http://kg:8200` thì service nạp lại bản chụp ngay, không phải chờ 10 phút.

Phía `hddhistory-api`: `KG_SERVICE_HOST=http://kg:8200`, `KG_SERVICE_TOKEN` trùng với ở đây. Nếu chưa đặt host, các tính năng đồ thị trả 503 nhưng app vẫn khởi động.

## Neo4j là nguồn chuẩn

Đồ thị được sửa trên trang admin "Đồ thị tri thức": thêm và sửa thực thể (tên, loại, thời kỳ, tên gọi khác, mốc thời gian, mô tả, nguồn), thêm và xoá quan hệ. Admin gọi `hddhistory-api` (`/knowledge-graph/admin/*`), API chuyển sang `/v1/admin/*` ở đây, và service ghi thẳng vào Neo4j.
- Kiểm tra trước khi ghi: loại thực thể, loại quan hệ (39 loại trong `labels.py`), thời kỳ, nguồn, thực thể ở hai đầu. Sai đầu vào trả 400, không tìm thấy trả 404, trùng trả 409.
- Ghi trong một transaction, kèm `createdAt/createdBy/updatedAt/updatedBy`. Riêng việc xoá quan hệ chỉ ghi vào log.
- Ghi xong thì nạp lại bản chụp ngay, nên tra cứu, Coach và sinh câu hỏi thấy dữ liệu mới.
- Chưa xoá được thực thể, vì ý chính, video và câu hỏi sinh tự động trong Mongo trỏ tới thực thể bằng id.

Tệp `data/vn_history_seed.json` giờ chỉ là bản xuất:
- `uv run kg-export` xuất Neo4j ra tệp. Thứ tự và `_meta` giữ theo tệp cũ để diff gọn. Dùng khi muốn lưu một bản vào git, hoặc chép sang `knowledge-graph/` và `hddhistory-api/src/modules/knowledge-graph/data/` (seed chương trình học kiểm `entityIds` trên tệp đó).
- `uv run kg-seed` chỉ tự chạy khi Neo4j còn trống. Đồ thị đã có dữ liệu thì phải thêm `--force` (nạp đè) hoặc `--reset` (xoá rồi nạp), vì nạp tệp sẽ ghi đè chỉnh sửa trên admin.

Test phần ghi cần một Neo4j dùng xong bỏ. Test xoá sạch đồ thị, nên dùng biến riêng chứ không phải `NEO4J_URI`:

```bash
docker run -d --rm --name kg-neo4j-test -p 17687:7687 -e NEO4J_AUTH=neo4j/testpass123 neo4j:5-community
KG_TEST_NEO4J_URI=bolt://localhost:17687 KG_TEST_NEO4J_USER=neo4j KG_TEST_NEO4J_PASSWORD=testpass123 \
  uv run pytest -q tests/test_editor.py
```

## Bản chụp

Bản chụp được nạp lười ở lần gọi đầu, và các lần gọi đồng thời dùng chung một lượt nạp. Mỗi lần sửa qua `/v1/admin/*` thì nạp lại ngay. Ngoài ra, quá 10 phút thì request vẫn nhận bản cũ ngay, còn bản mới nạp ở nền. Nếu Neo4j hỏng khi chưa có bản nào, service trả 503 `{code: snapshot_unavailable}`. Nếu đã có bản, nó giữ bản cũ và thử lại sau ít nhất 60 giây.

## Đối chiếu với bản TypeScript

Mọi phần đều là port 1-1 từ TypeScript. Bản TS đã bị xoá khỏi API sau khi bộ đối chiếu xác nhận hai bên khớp tuyệt đối: chuỗi trùng từng byte, thứ tự trùng, số trùng. Các fixture trong `tests/fixtures/` do chính code TS sinh ra trước khi bị xoá. Script sinh fixture được lưu ở `tools/ts-fixtures/` để truy nguồn; chúng không chạy được nữa vì code TS đã xoá.

| Bộ | Ca | Test |
|---|---|---|
| Bản chụp từ 350 thực thể / 852 quan hệ / 14 nhận định | 1 (cả đồ thị) | `test_snapshot.py` |
| Tra cứu: phản hồi chụp từ API TS trên cùng Neo4j | 1 935 | `test_http_parity.py` (cần Neo4j) |
| Coach lịch sử | xem `tests/fixtures/coach/` | `test_coach_parity.py` |
| Sinh câu hỏi | 2 138 | `test_questions_parity.py` |

Một số chỗ Python khác JS đủ để làm lệch kết quả trên dữ liệu thật. Những chỗ đó được viết lại trong `jstext.py` theo đúng ngữ nghĩa JS:
- `trim()` và `\s`;
- regex có cờ `i` (không theo `re.IGNORECASE`);
- `\w`, `\b`, `\d` chỉ ASCII;
- `JSON.parse`, `Number()`, `String(number)`;
- sắp xếp theo code unit UTF-16;
- PRNG mulberry32 32-bit.

```bash
uv run pytest -q                       # mọi test; bộ tra cứu tự bỏ qua nếu thiếu Neo4j
NEO4J_URI=... NEO4J_USER=... NEO4J_PASSWORD=... uv run pytest -q tests/test_http_parity.py
```

`tools/capture_http_goldens.py` chụp lại phản hồi tra cứu từ một API đang chạy, nếu cần dựng lại bộ đó.
