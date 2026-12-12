# 🎓 Socratic AI Study Companion (`socraticai.study`)

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-3.5%20Flash%20Lite-4285F4?logo=google&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%26%20RLS-3ECF8E?logo=supabase&logoColor=white)
![Tests](https://img.shields.io/badge/Pytest-100%20passed-15803D)

Trợ lý học tập chủ động cho sinh viên, kết hợp **Gia sư AI theo phương pháp Socratic** (đa phương thức văn bản + hình ảnh), **thuật toán xếp lịch tối ưu toàn cục Min-Cost Max-Flow (MCMF)** với **11 công cụ điều chỉnh lịch qua chat (Human-in-the-loop)**, **Quiz thích ứng 5 cấp độ** và **Ôn tập giãn cách Leitner**.

---

## Tổng quan

Thay vì trả lời thẳng đáp án hay để AI tự bịa khung giờ rời rạc, hệ thống tách bạch rõ vai trò giữa AI và thuật toán:

- **Gia sư Socratic (Stateless & Multimodal):** Dẫn dắt người học tự suy luận qua 4 mức gợi ý (`hint_level` 1 → 4) bám sát tài liệu đã tải hoặc ảnh đề bài; trạng thái gia sư (`tutor_state`) được đồng bộ hai chiều qua SSE và lưu ở client/Supabase để không bị mất khi server khởi động lại.
- **Lõi xếp lịch toán học MCMF + Điều phối qua Tool Calling:** Thuật toán đồ thị **Min-Cost Max-Flow** tính lịch học tối ưu theo hạn nộp, thứ tự ưu tiên môn, khung giờ hiệu quả và hiệu ứng san tải (*Spacing Effect*). Khi người học nhắn yêu cầu đổi lịch, Gemini chỉ gọi 11 tool ràng buộc đã chuẩn hóa — backend chạy thử, xử lý đẩy giờ cục bộ nếu cần và trả về **thẻ xem trước thay đổi (Diff Preview)** để người học bấm **Chấp nhận / Hủy / Hoàn tác**.

---

## Tính năng nổi bật

### 1. Gia sư AI Socratic & Đa phương thức
- **Hai chế độ chuyên biệt:** `Giải thích khái niệm` (gợi mở từng bước, không giải hộ bài tập) và `Tóm tắt tài liệu`, kèm 3 mức độ giải thích (`Ngắn gọn`, `Vừa phải`, `Chi tiết`).
- **Thang gợi ý 4 cấp & Chuyển sang Quiz:** Theo dõi `hint_level` (1 → 4) và `beg_streak` (số lượt nài nỉ làm bài hộ liên tiếp). Khi `beg_streak` chạm mốc **5 lượt** (hoặc đủ ngữ cảnh học thuật), khung chat hiển thị thẻ CTA để người học chủ động bấm làm ngay bộ Quiz 5 câu theo đúng chủ đề đang trao đổi.
- **Đọc nhiều định dạng tài liệu:** Hỗ trợ tải và trích xuất văn bản từ **PDF** (`pypdf`), **DOCX** (`python-docx`), **PPTX** (`python-pptx`) và **TXT** (`UTF-8`, `UTF-16`, `CP1258`, `Latin-1`).
- **Gửi & dán tối đa 10 hình ảnh mỗi lượt chat:** Bấm nút `+` hoặc dán ảnh (`Ctrl + V`) vào ô nhập (cả trang **Gia sư AI** chính lẫn **Floating Chat Widget**). Ảnh được nén qua `<canvas>` (cạnh dài tối đa `1024px`, JPEG `0.78`) trước khi gửi lên Gemini; không lưu chuỗi base64 ảnh vào `localStorage`/Supabase để giữ dung lượng nhẹ.
- **Floating Chat đồng bộ:** Dùng chung lịch sử hội thoại, `tutor_state` và luồng SSE trên mọi trang (tự ẩn khi đang ở trang `Gia sư AI` hoặc trong `Góc tập trung`, hỗ trợ bấm ra ngoài hoặc nhấn `Esc` để đóng).

### 2. Xếp lịch tự học MCMF & Lịch tuần tương tác
- **Thuật toán Min-Cost Max-Flow (MCMF):** Cài đặt bằng *Successive Shortest Path + Dijkstra + Johnson Potentials* với hàm chi phí lồi theo bậc tải mỗi ngày (`_daily_load_edge_cost`) nhằm tạo hiệu ứng giãn cách (*Spacing Effect*), hạn chế dồn bài sát hạn.
- **Thứ tự ưu tiên ràng buộc rõ ràng:** `Buổi đã hoàn thành & Buổi đã ghim (locked_sessions)` > `Khung giờ bận (blocked_slots)` > `Tối ưu MCMF`. Bảo đảm thời gian nghỉ `break_minutes` (`5 / 15 / 30` phút) giữa các ca, không cắt vụn ca làm việc qua mốc `12:00` / `18:00`, hỗ trợ nhiều khung giờ ưu tiên (`Sáng`, `Chiều`, `Tối`) và mục **Ưu tiên mức độ quan trọng**.
- **Lịch tuần trực quan & chỉnh tay an toàn:**
  - Hiển thị song song **Lịch cố định**, **Lịch tự xếp**, phiên đã hoàn thành và **khối `Bận`** (sọc chéo viền nét đứt — **bấm 1 chạm để gỡ chặn** và xếp lại phần còn lại).
  - Bấm vào phiên trên lịch để mở modal chi tiết: bắt đầu tập trung ngay, điểm danh hoàn thành nhanh, bật/tắt **Ghim phiên** ngay cạnh tiêu đề, hoặc chỉnh Ngày / Giờ bắt đầu / Thời lượng linh hoạt trong `05:00–24:00` (kèm cảnh báo mềm khi làm việc quá sớm hoặc quá khuya).
  - Đồng bộ 2 chiều giữa checkbox từng dòng ở bảng **Công việc & Hạn chót** (hỗ trợ dán nhiều dòng từ Excel bằng `Ctrl + V`) với trạng thái hoàn thành bên **Lịch tuần** và tiến độ giờ đã thực hiện.
  - **Trích xuất bảng TKB & Công việc bằng AI (`POST /api/table/extract`):** Hỗ trợ dán văn bản rời hoặc tối đa **3 ảnh chụp** thời khóa biểu / danh sách bài tập để AI tự bóc tách và chuẩn hóa thành các dòng bảng sẵn sàng xếp lịch.

### 3. Điều chỉnh lịch qua Chat với 11 Tool Gemini (Human-in-the-loop)
Khi người học nhắn yêu cầu bằng tiếng Việt tự nhiên, backend khai báo 11 tool chuẩn OpenAPI cho Gemini:

| Nhóm | Công cụ (`SCHEDULE_TOOL_DECLARATIONS`) | Chức năng chính |
|---|---|---|
| Ràng buộc & Bài tập | `update_task_hours`, `update_preferred_slots` | Đổi tổng giờ bài tập (`0.5–40h`), đổi thứ tự ưu tiên `Sáng / Chiều / Tối` |
| Giờ bận | `add_blocked_slot`, `remove_blocked_slot` | Chặn / gỡ giờ bận theo `date_iso` hoặc lặp theo `weekday` (`0=T2..6=CN`); chỉ chạy lại MCMF nếu đụng buổi chưa ghim |
| Ghim & Hoàn thành | `pin_session`, `unpin_session`, `complete_sessions` | Ghim/dời buổi (`30–180p`), bỏ ghim giữ nguyên giờ, đánh dấu hoặc bỏ đánh dấu hoàn thành |
| Thao tác nâng cao | `add_study_session`, `resize_session`, `split_session`, `swap_sessions` | Thêm buổi mới (tự chọn bài ưu tiên nhất nếu không nêu môn), đổi thời lượng, tách ca, hoán đổi 2 buổi |

- Hỗ trợ truyền trực tiếp chuỗi giờ `start_time` / `end_time` dạng `HH:MM` (24h, gồm `24:00`) bên cạnh `start_min` / `end_min`.
- Tự động đẩy nhẹ các buổi chưa ghim bị đụng trong chính ngày đó (tôn trọng `break_minutes`, TKB, giờ bận) trước khi cân nhắc chạy lại MCMF toàn cục.
- Hiển thị thẻ **Đề xuất điều chỉnh lịch học** với mô tả tiếng Việt gộp cặp dễ hiểu, nút **Chấp nhận**, **Hủy** và **Hoàn tác** (khôi phục snapshot tức thì tại client).

### 4. Quiz trắc nghiệm thích ứng & Ôn tập giãn cách (Leitner)
- **Truy xuất ngữ cảnh BM25 tiếng Việt:** Hàm `select_relevant()` chia nhỏ tài liệu theo `[Trang N]` / `[Slide N]`, tính điểm BM25 kết hợp có dấu + không dấu + bigram + khớp cụm từ; khi không có chủ đề vẫn lấy mẫu rải đều toàn tài liệu.
- **3 nguồn tạo Quiz:** Theo tài liệu đã nạp, theo **hội thoại Gia sư gần nhất**, hoặc **tạo tự do theo chủ đề** không cần tải tài liệu.
- **Khắc phục điểm yếu & Chống trùng:** Hỗ trợ tự động ưu tiên các câu từng sai gần đây (`weak_points`), né 20 câu vừa làm gần nhất (`exclude_questions`), loại bỏ các đáp án bẫy kiểu `"Tất cả đều đúng/sai"`, và chuẩn hóa lỗi dính chữ khi trích xuất PDF.
- **Độ khó thích ứng 5 cấp + Hysteresis:** Tự nâng hoặc hạ cấp (`1 → 5`) dựa trên tỷ lệ đúng hiện tại kết hợp lịch sử gần nhất cùng cấp độ (`next_level`).
- **Ôn tập giãn cách Leitner:** Câu trả lời sai tự động vào hàng đợi ôn tập với chu kỳ hộp `1 → 3 → 7 → 14` ngày.

### 5. Góc tập trung (Pomodoro) & Bộ đếm siêng năng
- **Đồng hồ Pomodoro:** Hỗ trợ preset `25/5` hoặc `45/10`, chế độ toàn màn hình (`#focusOverlay`), gắn trực tiếp vào phiên **Lịch tự xếp** hoặc **Công việc** đang làm để tự cộng giờ hoàn thành, và tích hợp tìm kiếm/phát nhạc nền YouTube.
- **Bộ đếm siêng năng (00:00–23:59 giờ địa phương):** Hiển thị tổng số ngày đã học và chuỗi ngày học liên tiếp (`🔥`) trên trang **Tổng quan**, tự lọc bỏ mọi ngày tương lai ở cả client lẫn server.

### 6. Đồng bộ đám mây (Supabase), Chế độ khách & Giao diện Warm Paper EdTech
- **Chế độ khách hoàn chỉnh:** Có thể dùng ngay không cần tài khoản; menu tài khoản cho phép đổi **Giao diện (`Sáng` / `Tối`)**, **Cỡ chữ (`Nhỏ` / `Vừa` / `Lớn`)** và **Xuất dữ liệu (`.json`)**.
- **Supabase Auth + Row Level Security (RLS):** Đồng bộ thời khóa biểu, danh sách bài tập, tiến độ Quiz/Leitner, `studyDates`, `scheduleConstraints`, `completedTasks`, `scheduleResult`, `schedulerPrefs`, `userSettings`, `tutorState` và đoạn chat gần nhất.
- **Hệ thống giao diện `Warm Paper EdTech`:** Sử dụng duy nhất họ chữ `Be Vietnam Pro`, toàn bộ màu định nghĩa bằng CSS custom properties đạt chuẩn WCAG AA (`styles.css`), 3 breakpoint chuẩn (`1024px`, `768px`, `480px`), quản lý tiêu điểm & phím `Esc` cho các modal/drawer (chi tiết trong [`DESIGN.md`](DESIGN.md)).

---

## Cấu trúc dự án

```text
Socratic AI Study Companion/
├── app.py                  # Backend FastAPI: Gemini Chat/SSE, 11 tool lịch, MCMF, Quiz BM25, Upload, Supabase & Rate Limiter
├── index.html              # Giao diện đa trang SPA (Tổng quan, Gia sư AI, Tài liệu, Quiz, Lịch trình & Công việc, Xếp lịch tự động, Góc tập trung, Cài đặt)
├── styles.css              # Design system Warm Paper EdTech (Light/Dark tokens, responsive 3 breakpoint)
├── app.js                  # State management, chat SSE + đa ảnh, modal chỉnh/ghim lịch, Diff/Undo, Pomodoro, Supabase client
├── week.js                 # Lưới Lịch tuần (Lịch cố định, Lịch tự xếp, giờ bận bấm gỡ, hỗ trợ 06:00–22:30 & 05:00–24:00)
├── progress.js             # Bộ đếm siêng năng giờ địa phương, hộp Leitner, đồng bộ tiến độ Supabase (last-write-wins)
├── quiz.js                 # Trang Tổng quan (#todayCard), Quiz thích ứng 5 cấp, ôn tập giãn cách, hỏi lại Gia sư câu sai
├── DESIGN.md               # Tài liệu hệ thống thiết kế, color tokens, typography và quy tắc responsive
├── supabase_setup.sql      # Schema bảng timetable_entries, tasks + RLS + RPC save_my_data & delete_my_account
├── supabase_progress.sql   # Schema bảng learning_progress (JSONB <= 500 KB) + RLS + RPC save_my_progress
├── test_infra.py           # Kiểm thử hạ tầng: nạp .env, retry, SSE, rate limiter, model resolver, static whitelist, Supabase sync (12 test)
├── test_quiz.py            # Kiểm thử Quiz: tách trang, BM25 tiếng Việt + typo/PDF dính chữ, parser đáp án, hysteresis (16 test)
├── test_scheduler.py       # Kiểm thử MCMF: spacing bậc 2, precedence, break_minutes & 1.000 property test (15 test)
├── test_tools.py           # Kiểm thử 11 tool lịch, giờ tiếng Việt, dời cục bộ, hoàn thành 2 chiều, sanitize_progress, lọc intent (36 test)
├── test_tutor.py           # Kiểm thử Gia sư Socratic: lịch sử chat, trích xuất DOCX/PPTX/TXT, 4 cấp Socratic, đa ảnh (21 test)
├── requirements.txt        # Danh sách thư viện Python (có phiên bản tối thiểu)
├── requirements-dev.txt    # Thư viện phát triển & kiểm thử (bao gồm pytest)
├── render.yaml             # Cấu hình deploy Render Web Service
├── .env.example            # Mẫu biến môi trường chạy cục bộ
├── docs/
│   ├── 01_engineering_report/           # Hình minh họa và tài liệu tham khảo cho báo cáo kỹ thuật
│   │   ├── figures/
│   │   │   ├── evaluation_before_after.png
│   │   │   ├── mcmf_vs_greedy.png
│   │   │   ├── scheduler.png
│   │   │   └── weekly_schedule.png
│   │   └── references/
│   │       └── references.md
│   └── 04_evaluation/                   # Đánh giá và kiểm thử
│       ├── datasets/                    # Dữ liệu đầu vào cho 4 bộ benchmark
│       │   ├── bm25_queries.json
│       │   ├── mcmf_scenarios.json
│       │   ├── schedule_tools_benchmark.json
│       │   └── socratic_benchmark.json
│       ├── scripts/
│       │   └── run_eval.py              # Chạy đánh giá offline hoặc live
│       ├── results/
│       │   ├── results_v1_before.json   # Kết quả trước cải tiến
│       │   ├── results_v2_after.json    # Kết quả sau cải tiến
│       │   └── pytest_output.txt        # Nhật ký kiểm thử hồi quy trên Windows
│       ├── evaluation_report.md
│       └── evaluation_report.pdf
└── samples/                # Bộ dữ liệu mẫu sạch để kiểm thử nhanh không cần tự chuẩn bị
    ├── sample_lecture.txt          # Tài liệu bài giảng mẫu 4 trang (Tư duy tính toán, MCMF, BM25, Leitner)
    ├── sample_timetable_tasks.txt  # Thời khóa biểu & 5 deadline mẫu định dạng Tab để dán (Ctrl + V)
    └── sample_problem.png          # Ảnh bài tập mẫu dùng thử Gia sư Socratic đa phương thức
```

---

## Biến môi trường

| Biến | Bắt buộc | Mặc định | Mô tả |
|---|---|---|---|
| `GEMINI_API_KEY` | Có | — | API key Google Gemini cho Gia sư AI và sinh Quiz |
| `SUPABASE_URL` | Có (nếu dùng Cloud) | — | URL dự án Supabase (`https://<project-id>.supabase.co`) |
| `SUPABASE_KEY` | Có (nếu dùng Cloud) | — | Publishable / Anon key của Supabase |
| `YOUTUBE_API_KEY` | Không | — | API key YouTube Data v3 để tìm nhạc trong Góc tập trung (vẫn hỗ trợ dán link trực tiếp nếu không cấu hình) |
| `GEMINI_MODEL` | Không | `gemini-3.5-flash-lite` | Model Gemini sử dụng (tự kiểm tra an toàn và fallback về mặc định nếu sai định dạng) |
| `AI_CHAT_RPM` | Không | `20` | Giới hạn số lượt gọi chat/phút theo IP |
| `AI_QUIZ_RPM` | Không | `8` | Giới hạn số lượt tạo Quiz/phút theo IP |

---

## Cài đặt & Chạy cục bộ

### Bước 1: Cài đặt thư viện Python
```bash
git clone <url-repository-cua-ban>
cd "Socratic AI Study Companion"
pip install -r requirements.txt
```
*(Nếu muốn chạy thêm bộ kiểm thử tự động `pytest`, cài bằng `pip install -r requirements-dev.txt`. Khuyến nghị Python `3.10+`; kiểm thử tự động trong dự án đã xác nhận chạy xanh trên Python `3.15`.)*

### Bước 2: Thiết lập cơ sở dữ liệu Supabase *(tùy chọn nếu chỉ dùng Chế độ khách)*
Mở **Supabase → SQL Editor**, chạy lần lượt 2 tệp:
1. [`supabase_setup.sql`](supabase_setup.sql) — tạo bảng `timetable_entries`, `tasks`, bật RLS và tạo RPC `save_my_data`, `delete_my_account`.
2. [`supabase_progress.sql`](supabase_progress.sql) — tạo bảng `learning_progress` (JSONB), bật RLS và tạo RPC `save_my_progress`.

### Bước 3: Cấu hình biến môi trường & Khởi chạy

`app.py` tự động nạp tệp `.env` nằm cùng thư mục khi khởi động (và ưu tiên giữ nguyên nếu biến đã được đặt trực tiếp trên shell). Bạn chỉ cần sao chép `.env.example` thành `.env`, điền API key vào `.env` rồi chạy:

**Trên Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
# Mở .env để điền GEMINI_API_KEY (và SUPABASE_URL, SUPABASE_KEY nếu dùng Cloud)
uvicorn app:app --reload --port 8501
```

**Trên macOS / Linux:**
```bash
cp .env.example .env
# Mở .env để điền GEMINI_API_KEY (và SUPABASE_URL, SUPABASE_KEY nếu dùng Cloud)
uvicorn app:app --reload --port 8501
```

Mở trình duyệt tại `http://127.0.0.1:8501`.

---

## Dữ liệu mẫu để dùng thử nhanh (`samples/`)

Thư mục `samples/` cung cấp sẵn dữ liệu sạch để người chấm hoặc thành viên mới kiểm thử trọn bộ tính năng ngay:

- [`samples/sample_lecture.txt`](samples/sample_lecture.txt): Nạp ở trang **Tài liệu** hoặc **Gia sư AI** để thử tóm tắt, hỏi khái niệm và sinh Quiz bằng BM25 tiếng Việt.
- [`samples/sample_timetable_tasks.txt`](samples/sample_timetable_tasks.txt): Sao chép từng khối và nhấn `Ctrl + V` trực tiếp vào bảng **Lịch cố định** và **Công việc & Hạn chót**, sau đó chạy **Xếp lịch tự động (MCMF)**.
- [`samples/sample_problem.png`](samples/sample_problem.png): Dán hoặc tải lên khung chat **Gia sư AI** để thử chế độ gợi mở Socratic đa phương thức trên ảnh bài tập.

---

## Kiểm thử tự động

Dự án hiện có **100 unit test & property test (`pytest`)** chạy độc lập không cần kết nối mạng (cài `pip install -r requirements-dev.txt` trước khi chạy):

| Tệp kiểm thử | Số test | Phạm vi bao phủ |
|---|---:|---|
| [`test_infra.py`](test_infra.py) | 12 | Nạp `.env`, retry Gemini, đóng socket SSE, rate limiter sliding-window, fallback model, whitelist `/static/{filename}`, cô lập `user_id` & refresh JWT Supabase |
| [`test_quiz.py`](test_quiz.py) | 16 | Cắt trang PDF/Slide, BM25 tiếng Việt (gồm typo nhẹ & PDF dính chữ), lọc đáp án cấm, `next_level` hysteresis, tạo Quiz theo chủ đề/hội thoại & khắc phục điểm yếu |
| [`test_scheduler.py`](test_scheduler.py) | 15 | Bộ giải MCMF, spacing bậc 2, precedence ràng buộc, `break_minutes`, thứ tự ưu tiên môn & 1.000 test ngẫu nhiên |
| [`test_tools.py`](test_tools.py) | 36 | Schema OpenAPI 11 tool lịch, chuẩn hóa giờ tiếng Việt, dời cục bộ giữ khoảng nghỉ, bỏ ghim/tách/hoán đổi/hoàn thành 2 chiều, `sanitize_progress`, lọc intent lịch vs CS, trích xuất bảng `/api/table/extract` |
| [`test_tutor.py`](test_tutor.py) | 21 | Nén/neo lịch sử chat, trích xuất TXT/PPTX/DOCX, 4 cấp Socratic, nhận diện biến thể nài nỉ tiếng Việt, CTA Quiz sau 5 lượt, đa ảnh tối đa 10 ảnh |

Chạy toàn bộ bộ kiểm thử Python và kiểm tra cú pháp JavaScript:

```bash
# Chạy toàn bộ 100 test Python
pytest -v

# Kiểm tra cú pháp 4 tệp JavaScript
node --check app.js
node --check week.js
node --check progress.js
node --check quiz.js
```

---

## Triển khai lên Render

Dự án đi kèm [`render.yaml`](render.yaml) chuẩn để deploy nhanh bằng Render Blueprint:

1. Đẩy mã nguồn lên repository GitHub.
2. Vào **Render Dashboard → New + → Blueprint** (hoặc **Web Service**) và kết nối repository.
3. Cấu hình các biến môi trường trong mục Environment (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_KEY`, và `YOUTUBE_API_KEY` nếu muốn bật tìm nhạc).
4. Render tự chạy `pip install -r requirements.txt` và khởi động bằng `uvicorn app:app --host 0.0.0.0 --port $PORT`.

---

## Bảo mật & Độ tin cậy

- **Phục vụ tệp tĩnh theo whitelist:** `GET /static/{filename}` chỉ cho phép 5 tệp trong `STATIC_FILES` (`app.js`, `progress.js`, `quiz.js`, `week.js`, `styles.css`) kèm header `Cache-Control: no-cache`; mọi đường dẫn nhạy cảm khác (`.env`, `app.py`, file `.sql`, v.v.) đều trả về `404`.
- **Chống XSS ở Frontend:** Toàn bộ phản hồi Markdown từ AI đều được render qua `marked` và làm sạch bằng `DOMPurify` trước khi đưa vào DOM.
- **Cô lập dữ liệu Supabase & Xác thực phía server:** Backend xác thực token qua `/auth/v1/user` để lấy `uid` thật (từ chối `user_id` giả mạo từ client), tự động gia hạn JWT qua `sb_refresh()` khi gặp `401`, và ép `owner == uid` khi lưu; phía DB bật RLS theo `auth.uid()`, thu hồi quyền `anon` và giới hạn payload `learning_progress` tối đa `500 KB`.
- **Chống quá tải AI:** Rate limiter theo cửa sổ trượt (`_RateLimiter`) giới hạn tần suất gọi `/api/chat`, `/api/chat/stream` và `/api/quiz/generate`, trả về mã `429` kèm header `Retry-After`.
