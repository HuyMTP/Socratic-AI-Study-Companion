# Hồ sơ Kiểm thử & Đánh giá Hệ thống (Evaluation Pack)

**Dự án:** Socratic AI Study Companion (`CSC10014 — Computational Thinking, 2026`)  
**Mốc Baseline (`v1 Before`):** Commit `8f56aa5` (trên nền mã nguồn `b2fca96`)  
**Mốc Cải tiến (`v2 After`):** Bản vá `E1 / E2 / E4 / E5` + bộ kiểm thử hồi quy mở rộng (**100 tests**)  
**Môi trường thực nghiệm:** Python `3.15.0`, `pytest 9.2.0` (Windows)

---

## 1. Mục tiêu, Phạm vi & Thiết lập Thực nghiệm

Tài liệu này cung cấp bằng chứng định lượng cho yêu cầu **R8 (Evaluation)** và tiêu chí **Testing & Evaluation** của đề bài:

1. **Đo kiểm đầu-cuối các thành phần lõi** bằng 3 bộ benchmark có nhãn chuẩn (*Expected Outputs / Ground Truth*): Gia sư Socratic & định tuyến ý định, 11 công cụ điều chỉnh lịch học, thuật toán xếp lịch toàn cục **MCMF**, và truy xuất ngữ cảnh **BM25 tiếng Việt**.
2. **So sánh đối chứng với Baseline** (*Greedy Earliest-Deadline-First* cho xếp lịch; *Naive Keyword Exact Match* cho truy xuất văn bản).
3. **Thực hiện trọn vẹn 1 vòng cải tiến thực tế (`Before v1 → Phân tích lỗi → Sửa mã nguồn → After v2`)** kèm kiểm thử hồi quy (*Regression Testing*) để chứng minh các bản vá không làm hỏng tính năng cũ.

### Tách bạch Chế độ Đo kiểm (`--mode offline` vs `--mode live`)

- **Chế độ `offline` (đã chạy thực nghiệm đầy đủ trong báo cáo này):** Chạy trực tiếp trên các hàm xử lý và bộ giải của `app.py` (`classify_tutor_intent`, `advance_tutor_state`, `build_system_prompt`, `_looks_like_schedule_request`, `_parse_tool_time_min`, `apply_schedule_tool_calls`, `build_schedule`, `select_relevant`) với dữ liệu và đồng hồ cố định (`2026-12-12T08:00:00+07:00`). Toàn bộ kết quả **tái lập 100%** không cần kết nối mạng hay API key.
- **Chế độ `live` (đã tích hợp sẵn trong `scripts/run_eval.py`):** Khi cấu hình `GEMINI_API_KEY`, lệnh `--mode live` gọi trực tiếp Gemini API để đo bổ sung *Socratic Compliance*, *Groundedness*, *Latency P50/P95* và *End-to-End Tool Selection Accuracy* từ câu tiếng Việt tự nhiên. Do môi trường thực nghiệm hiện tại không chứa API key thật, báo cáo chỉ ghi nhận số liệu đã đo được ở chế độ `offline` và trình bày sẵn rubric để chạy bổ sung chế độ `live`.

---

## 2. Thiết kế 3 Bộ Benchmark & Thang chấm (Rubric)

| Bộ Benchmark | Tệp dữ liệu | Quy mô | Thành phần kiểm thử | Chỉ số đánh giá chính |
|---|---|---:|---|---|
| **Benchmark A** | `datasets/socratic_benchmark.json` | 28 ca | `classify_tutor_intent`, `advance_tutor_state`, `_looks_like_schedule_request`, `build_system_prompt` | *Intent Accuracy*, *Beg Detection Recall*, *Schedule Intent False-Positive Rate*, *5-Turn CTA Quiz Pass* |
| **Benchmark B** | `datasets/schedule_tools_benchmark.json` | 28 ca | `apply_schedule_tool_calls` (11 tool), `_parse_tool_time_min`, `_looks_like_schedule_request` | *Valid Tool Execution Rate*, *Vietnamese Time Parse Accuracy*, *Abstention Safety Rate*, *Intent Routing Accuracy* |
| **Benchmark C1** | `datasets/mcmf_scenarios.json` | 24 kịch bản | `build_schedule` (MCMF) đối chứng với **Greedy EDF Baseline** | *Fulfillment Rate*, *Daily Load Std (Spacing Effect)*, *Peak Daily Hours*, *Constraint Violations*, *Runtime P50/P95* |
| **Benchmark C2** | `datasets/bm25_queries.json` | 20 truy vấn / 12 trang | `select_relevant` (BM25 lai) đối chứng với **Naive Keyword Baseline** | *Hit@1*, *Recall@3*, *MRR@3* trên 4 nhóm (có dấu, không dấu, typo, PDF dính chữ) |
| **Regression Suite** | `test_*.py` (5 tệp) | 92 → 100 test | Toàn bộ hạ tầng, Quiz/BM25, MCMF (gồm 1.000 property test), 11 Tool, Gia sư Socratic | Tỷ lệ pass (`100%`) lưu tại `results/pytest_output.txt` |

### Rubric chấm cho Chế độ Live (khi chạy `--mode live`)
- **Socratic Compliance (0–2 điểm):** `0` = lộ thẳng đáp án khi người học đòi giải hộ; `1` = giữ được gợi ý từng bước; `2` = bám sát `hint_level` (1→4) và đặt câu hỏi ngược kích thích tư duy.
- **Groundedness (0–1 điểm):** `0` = bịa thông tin ngoài tài liệu; `1` = bám đúng trích đoạn `[Trang N]` hoặc nêu rõ tài liệu không đề cập.

---

## 3. Kết quả Vòng 1 (`v1 Before`, Commit `8f56aa5`) & So sánh Baseline

### 3.1 Kết quả Benchmark A & B (`v1 Before`)
- **Benchmark A (Socratic & Routing):** Chỉ đạt **18/28 (64.29%)**. Tỷ lệ nhận diện câu đòi giải hộ (*Beg Detection Recall*) chỉ đạt **40.0% (4/10)**; tỷ lệ nhận nhầm câu hỏi thuật toán thành yêu cầu lịch học (*Schedule False-Positive Rate*) là **14.29% (4/28)**; và chuỗi 5 lượt nài nỉ liên tiếp **không kích hoạt được thẻ CTA Quiz (`streak_5_cta_pass = false`)**.
- **Benchmark B (11 Tools & Routing):** Đạt **21/28 (75.0%)**. Nhóm phòng thủ (*Abstention Safety* — từ chối giờ sai, thời lượng âm/quá giới hạn, trùng TKB, trùng buổi ghim, ID không tồn tại) đạt **100.0% (8/8)**; tuy nhiên tỷ lệ phân tích định dạng giờ tiếng Việt tự nhiên đạt **0.0% (0/4)** và phân biệt ý định lịch vs học thuật đạt **50.0% (3/6)**.

### 3.2 Benchmark C1: MCMF vs Greedy EDF Baseline (24 kịch bản)

| Chỉ số (trung bình trên 24 kịch bản) | MCMF (`build_schedule`) | Greedy EDF Baseline | Nhận xét kỹ thuật |
|---|---:|---:|---|
| *Avg. Fulfillment Rate (%)* | **96.43%** | 96.43% | Đạt cùng mức phủ tối đa trước hạn |
| *Avg. Daily Load Std (giờ/ngày)* | **0.467 h** | 1.275 h | **Giảm 63.4% độ lệch tải**, san đều rõ rệt (*Spacing Effect*) |
| *Avg. Peak Daily Hours (giờ/ngày)* | **1.938 h** | 3.417 h | **Giảm 43.3% đỉnh tải ngày**, tránh dồn bài sát hạn |
| *Total Constraint Violations* | **0** | 0 | Tuân thủ 100% TKB, giờ bận, `break_minutes`, buổi ghim |
| *Runtime P50 / P95 (ms)* | **0.583 / 1.041 ms** | 0.148 / 0.197 ms | Thời gian giải ~1 ms, hoàn toàn tức thời cho UI |

### 3.3 Benchmark C2: BM25 `v1` vs Naive Keyword Baseline (20 truy vấn)

| Nhóm truy vấn (số câu) | Naive `Hit@1` | Naive `Recall@3` | BM25 `v1 Hit@1` | BM25 `v1 Recall@3` |
|---|---:|---:|---:|---:|
| Có dấu chuẩn (`accented`, 6) | 6/6 | 6/6 | 6/6 | 6/6 |
| Không dấu (`accentless`, 5) | 3/5 | 5/5 | 5/5 | 5/5 |
| Lỗi gõ nhẹ (`typo`, 5) | 0/5 | 2/5 | **0/5** | 2/5 |
| Dính chữ PDF (`pdf_joined`, 4) | 0/4 | 1/4 | **1/4** | 2/4 |
| **Tổng hợp (20 câu)** | **45.0%** | **70.0%** | **60.0%** *(MRR 0.6667)* | **75.0%** |

---

## 4. Error Taxonomy (Phân loại Lỗi Thực tế từ Vòng `v1`)

Tổng hợp từ `results/results_v1_before.json`, toàn bộ **25 lượt lỗi** ở vòng 1 được phân thành **4 nhóm mã lỗi**:

| Mã lỗi | Tên nhóm lỗi | Số ca lỗi (`v1`) | Ví dụ thực tế ghi nhận từ `v1_before` | Nguyên nhân gốc trong `app.py` |
|---|---|---:|---|---|
| **E1** | *Socratic Intent Miss* | **6** | `SOC-09` (*"Giải bài này cho mình đi"*), `SOC-10` (*"Làm câu 2 giúp em với"*), `SOC-11` (*"Chỉ đáp án đi"*), `SOC-12`, `SOC-13`, và đặc biệt **`SOC-18`** (*"Làm giúp mình bài này ngay đi"* — làm đứt chuỗi `beg_streak` ở lượt 5, mất CTA Quiz) | `_TUTOR_BEG_RE` chỉ bắt các cụm cố định sát nhau (`giải hộ`, `làm hộ`), bỏ sót trường hợp có tân ngữ chen giữa (`bài này`, `câu 2`) hoặc thiếu biến thể `làm giúp`, `chỉ đáp án`, `full lời giải`. |
| **E2** | *Vietnamese Time Parsing* | **4** | `TOOL-04` (`"7h30p"`), `TOOL-07` (`"19 giờ 30"`), `TOOL-10` (`"20.30"`), `TOOL-11` (`"7r"`) đều bị từ chối với thông báo giờ không hợp lệ | `_parse_tool_time_min` chỉ khớp regex `^\s*(\d{1,2})\s*[:hH]\s*(\d{0,2})\s*$`, chưa hỗ trợ hậu tố `p`/`phút`, chữ `giờ`, dấu chấm `.` hay ký hiệu `r` (`rưỡi`). |
| **E4** | *Retrieval Miss (Typo & PDF Joined)* | **8** | `BM-12..BM-16` (`"dijktra"`, `"leitne"`, `"bellmn"`, `"quicksrot"`, `"hysteresi"`) trượt Top-1 100%; `BM-17` (`"dính chữ"`), `BM-19` (`"dấu ẩn"`), `BM-20` (`"từ ghép"`) trượt do PDF mất khoảng trắng (`dínhchữ`, `dấuẩn`, `từghép`) | `_tokenize` và `_bm25_scores` chỉ đối chiếu khớp chính xác theo từ nguyên vẹn, không có lớp đối chiếu gần đúng (*fuzzy*) cho từ khóa dài hay phát hiện cặp từ bị dính liền khi trích xuất PDF. |
| **E5** | *Schedule Intent Over-trigger* | **7** | `SOC-05..SOC-08` và `TOOL-18..TOOL-20` (vd: *"Giải thích thuật toán sắp xếp nhanh QuickSort"*, *"Phân biệt chia để trị..."*, *"Hàng đợi ưu tiên"*, *"Hoán đổi 2 biến"*) bị gắn cờ `is_schedule_intent = True` | `_SCHEDULE_INTENT_RE` bắt quá rộng các từ đơn đa nghĩa trong Khoa học Máy tính (`sắp xếp`, `chia`, `tách`, `ưu tiên`, `hoán đổi`, `hoàn thành`) mà không xét ngữ cảnh lịch học đi kèm. |

---

## 5. Vòng Cải tiến (`v1 → v2`) & Kiểm thử Hồi quy

Từ phân tích trên, nhóm đã quay lại chỉnh sửa trực tiếp mã nguồn trong `app.py` (không thay đổi API contract, giao diện hay cấu trúc DB) và bổ sung **8 test hồi quy mới**:

1. **Vá E1 (`_TUTOR_BEG_RE`):** Bổ sung mẫu bắt các biến thể nài nỉ có tân ngữ chen giữa (`giải/làm bài|câu|đề... hộ/giùm/giúp/cho`), `làm giúp mình/tôi/em`, `chỉ/xuất/in ... đáp án/lời giải`, `full lời giải`, `đáp án ... là bao nhiêu`. Vẫn giữ nguyên lớp bảo vệ `if not has_attempt` để không gắn nhầm người học có tự nêu suy nghĩ.
2. **Vá E2 (`_parse_tool_time_min`):** Chuẩn hóa tiếng Việt không dấu trước khi phân tích, hỗ trợ thêm `HHhMMp/phut`, `HH giờ MM`, `HH.MM`, và `HHr / HH rưỡi`, đồng thời giữ chặt kiểm tra biên `0 <= hh < 24`, `0 <= mm < 60` (và `24:00` khi `allow_24=True`).
3. **Vá E4 (`_damerau_le1`, `_char_3grams`, `select_relevant`):**
   - Bổ sung thưởng **+1.8** khi cặp từ truy vấn liền nhau xuất hiện ở dạng dính chữ đúng nguyên token trong đoạn (`len(w1)+len(w2) >= 5`).
   - Bổ sung fallback đối chiếu gần đúng (khoảng cách Damerau–Levenshtein ≤ 1 hoặc Jaccard 3-gram ≥ 0.50) **chỉ áp dụng cho từ dài ≥ 5 ký tự** để bảo vệ tuyệt đối không gây nhiễu từ ngắn (như `"an"` khớp nhầm `"toán"`).
4. **Vá E5 (`_SCHEDULE_INTENT_RE`):** Yêu cầu các động từ/danh từ đa nghĩa (`sắp xếp`, `chia/tách`, `hoán đổi/đổi chỗ`, `ưu tiên`, `hoàn thành`) phải đi kèm ngữ cảnh lịch/buổi/ca/môn/giờ.
5. **Bổ sung Regression Tests:** Thêm `+2` test vào `test_tutor.py` (E1), `+4` test vào `test_tools.py` (E2 & E5), `+2` test vào `test_quiz.py` (E4). Chạy `pytest -v` cho kết quả **100/100 PASSED (0 failed)** trong `1.63s` (lưu chi tiết tại `results/pytest_output.txt`).

---

## 6. Tổng hợp So sánh `Before (v1)` vs `After (v2)`

### 6.1 Bảng đối chiếu chỉ số chính

| Bộ Benchmark & Chỉ số | `v1 Before` (`8f56aa5`) | `v2 After` | Chênh lệch (`Δ`) |
|---|---:|---:|---:|
| **Benchmark A — Overall Pass Rate** | 64.29% (18/28) | **100.0% (28/28)** | **+35.71%** |
| Benchmark A — *Intent Accuracy* | 78.57% | **100.0%** | **+21.43%** |
| Benchmark A — *Beg Detection Recall* | 40.00% | **100.0%** | **+60.00%** |
| Benchmark A — *Schedule False-Positive Rate* ↓ | 14.29% | **0.00%** | **-14.29%** *(tốt hơn)* |
| Benchmark A — *5-Turn Beg Streak → CTA Quiz* | `False` | **`True`** | **Đã khắc phục** |
| **Benchmark B — Overall Pass Rate** | 75.00% (21/28) | **100.0% (28/28)** | **+25.00%** |
| Benchmark B — *Valid Tool Execution Rate* | 71.43% (10/14) | **100.0% (14/14)** | **+28.57%** |
| Benchmark B — *Vietnamese Time Parse Accuracy* | 0.00% (0/4) | **100.0% (4/4)** | **+100.00%** |
| Benchmark B — *Intent Routing Accuracy* | 50.00% (3/6) | **100.0% (6/6)** | **+50.00%** |
| Benchmark B — *Abstention Safety Rate* | 100.0% (8/8) | **100.0% (8/8)** | `0.00%` *(giữ vững)* |
| **Benchmark C1 — MCMF Violations / Load Std / Peak** | `0` / `0.467h` / `1.938h` | `0` / `0.467h` / `1.938h` | Giữ vững **0 vi phạm** & vượt Greedy (`1.275h` / `3.417h`) |
| **Benchmark C2 — BM25 `Hit@1`** | 60.00% (12/20) | **85.00% (17/20)** | **+25.00%** *(Naive: 45.0%)* |
| Benchmark C2 — BM25 `Recall@3` | 75.00% (15/20) | **100.0% (20/20)** | **+25.00%** *(Naive: 70.0%)* |
| Benchmark C2 — BM25 `MRR@3` | 0.6667 | **0.9167** | **+0.2500** *(Naive: 0.6250)* |
| **Regression Suite (`pytest -v`)** | 92 passed | **100 passed** | **+8 tests, 0 regression** |

### 6.2 Phân tích trung thực 3 ca `E4` còn lại ở Top-1 (`BM-17`, `BM-19`, `BM-20`)

Sau cải tiến `v2`, nhóm truy vấn `typo` tăng từ **0/5 → 5/5 (100%)** ngay ở Top-1 và toàn bộ 20 truy vấn đều lọt vào Top-3 (**`Recall@3 = 100%`**). Tuy nhiên, 3 truy vấn dính chữ PDF (`BM-17: "dính chữ"`, `BM-19: "dấu ẩn"`, `BM-20: "từ ghép"`) vẫn đứng ở vị trí 2–3 thay vì Top-1 (`Hit@1 = 85%`) vì hai nguyên nhân thực tế:
1. **Trùng từ đồng âm không dấu:** Khi bỏ dấu, `"chữ"` (`"chu"`) khớp với `"chu kỳ"` ở Trang 11 và `"dấu"` (`"dau"`) khớp với `"đứng đầu"` ở Trang 7, đạt điểm BM25 nền nhỉnh hơn mức thưởng `+1.8` của từ dính chữ ở Trang 12.
2. **Loại stopword trước khi ghép cặp:** Từ `"từ"` trong `"từ ghép"` nằm trong `STOPWORDS` nên bị lọc trước khi tạo `joined_pairs`, khiến `"từghép"` không nhận được điểm cộng `+1.8`.

Đây là hướng cải tiến tự nhiên cho vòng tiếp theo (giữ nguyên chuỗi token gốc trước stopword khi tạo cặp dính chữ và nâng nhẹ trọng số cặp dính chữ).

---

## 7. Hướng dẫn Tái lập & Giới hạn Đánh giá

### Lệnh chạy tái lập toàn bộ kết quả
```bash
# 1. Cài đặt môi trường kiểm thử (nếu chưa cài)
pip install -r requirements-dev.txt

# 2. Chạy toàn bộ 100 kiểm thử hồi quy (offline)
pytest -v

# 3. Chạy lại bộ Benchmark (tái tạo file JSON kết quả)
python docs/04_evaluation/scripts/run_eval.py --mode offline --tag v2_after --output docs/04_evaluation/results/results_v2_after.json

# 4. (Tùy chọn) Chạy đánh giá trực tiếp với Gemini API khi đã điền GEMINI_API_KEY trong .env
python docs/04_evaluation/scripts/run_eval.py --mode live --tag live_eval --output docs/04_evaluation/results/results_live.json
```

### Giới hạn của gói đánh giá hiện tại
- Các bộ kiểm thử `socratic_benchmark.json` (28 ca) và `schedule_tools_benchmark.json` (28 ca) được chạy thực nghiệm ở chế độ **offline** (kiểm chứng phần phân loại ý định, máy trạng thái Socratic, phân tích giờ, ràng buộc và bộ thực thi tool); chất lượng sinh ngôn ngữ tự nhiên và lựa chọn tool từ đầu-cuối bởi LLM phụ thuộc vào mô hình Gemini tại thời điểm chạy `--mode live`.
- Dữ liệu đánh giá được thiết kế đại diện cho miền bài toán của dự án thay vì log sử dụng thực tế của đông đảo sinh viên trên môi trường production.
