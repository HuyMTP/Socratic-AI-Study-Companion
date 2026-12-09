from collections import defaultdict
from datetime import datetime, timedelta, timezone
import importlib.machinery
import importlib.util
import math
import random
import re
import sys
import types


def _make_stub_module(name):
    mod = types.ModuleType(name)
    mod.__spec__ = importlib.machinery.ModuleSpec(name, None)
    return mod


def _ensure_scheduler_test_deps():
    """Nạp stub nhẹ khi môi trường cục bộ chưa cài pandas/fastapi/pydantic/requests."""
    if "requests" not in sys.modules and importlib.util.find_spec("requests") is None:
        req_mod = _make_stub_module("requests")

        class _RequestException(Exception):
            pass

        class _Session:
            def post(self, *a, **kw):
                raise NotImplementedError

        req_mod.RequestException = _RequestException
        req_mod.Session = _Session
        sys.modules["requests"] = req_mod

    try:
        import zoneinfo as _zi
        _zi.ZoneInfo("Asia/Ho_Chi_Minh")
    except Exception:
        zi = _make_stub_module("zoneinfo")
        zi.ZoneInfo = lambda key: timezone(timedelta(hours=7))
        sys.modules["zoneinfo"] = zi

    if "fastapi" not in sys.modules and importlib.util.find_spec("fastapi") is None:
        fa = _make_stub_module("fastapi")

        class _App:
            def __init__(self, **kw):
                pass

            def post(self, *a, **kw):
                return lambda f: f

            def get(self, *a, **kw):
                return lambda f: f

        class _Request:
            def __init__(self, headers=None, client_host="127.0.0.1"):
                self.headers = headers or {}
                self.client = types.SimpleNamespace(host=client_host)

        fa.FastAPI = _App
        fa.UploadFile = object
        fa.File = lambda *a, **kw: None
        fa.HTTPException = Exception
        fa.Request = _Request
        sys.modules["fastapi"] = fa

        fa_conc = _make_stub_module("fastapi.concurrency")
        fa_conc.run_in_threadpool = lambda f, *a, **kw: f(*a, **kw)
        sys.modules["fastapi.concurrency"] = fa_conc

        fa_resp = _make_stub_module("fastapi.responses")

        class _JSONResponse:
            def __init__(self, status_code=200, content=None, headers=None):
                self.status_code = status_code
                self.content = content
                self.headers = headers or {}

        class _StreamingResponse:
            def __init__(self, content, media_type=None, headers=None):
                self.content = content
                self.media_type = media_type
                self.headers = headers or {}

        fa_resp.HTMLResponse = object
        fa_resp.FileResponse = object
        fa_resp.JSONResponse = _JSONResponse
        fa_resp.StreamingResponse = _StreamingResponse
        sys.modules["fastapi.responses"] = fa_resp

    if "pydantic" not in sys.modules and importlib.util.find_spec("pydantic") is None:
        pyd = _make_stub_module("pydantic")

        class _BaseModel:
            def __init__(self, **kw):
                for k, v in self.__class__.__dict__.items():
                    if not k.startswith("_") and not callable(v):
                        setattr(self, k, list(v) if isinstance(v, list) else (dict(v) if isinstance(v, dict) else v))
                for k, v in kw.items():
                    setattr(self, k, v)

        pyd.BaseModel = _BaseModel
        sys.modules["pydantic"] = pyd

    if "pandas" not in sys.modules and importlib.util.find_spec("pandas") is None:
        sys.modules["pandas"] = _make_stub_module("pandas")

    pd_mod = sys.modules.get("pandas")
    if pd_mod is not None and not hasattr(pd_mod, "DataFrame"):
            class _MiniSeries:
                def __init__(self, values):
                    self._values = list(values)

                def __iter__(self):
                    return iter(self._values)

                def __len__(self):
                    return len(self._values)

                def __getitem__(self, idx):
                    return self._values[idx]

                def map(self, fn):
                    return _MiniSeries([fn(v) for v in self._values])

                def __eq__(self, other):
                    return _MiniSeries([v == other for v in self._values])

                def __ne__(self, other):
                    return _MiniSeries([v != other for v in self._values])

                def __invert__(self):
                    return _MiniSeries([not bool(v) for v in self._values])

                def __and__(self, other):
                    other_vals = list(other)
                    return _MiniSeries([bool(a) and bool(b) for a, b in zip(self._values, other_vals)])

                def nunique(self):
                    return len(set(self._values))

                def unique(self):
                    out, seen = [], set()
                    for v in self._values:
                        if v not in seen:
                            seen.add(v)
                            out.append(v)
                    return out

            class _RowIloc:
                def __init__(self, row_vals):
                    self._row = row_vals

                def __getitem__(self, idx):
                    return self._row[idx]

            class _MiniRow:
                def __init__(self, row_vals, col_map):
                    self._row = row_vals
                    self._col_map = col_map
                    self.iloc = _RowIloc(row_vals)

                def __getitem__(self, key):
                    if isinstance(key, int):
                        return self._row[key]
                    return self._row[self._col_map[key]]

            class _DfIloc:
                def __init__(self, df):
                    self._df = df

                def __getitem__(self, key):
                    if isinstance(key, tuple):
                        r_sel, c_sel = key
                        if isinstance(r_sel, slice):
                            rows = self._df._rows[r_sel]
                            return _MiniSeries([r[c_sel] for r in rows])
                        return self._df._rows[r_sel][c_sel]
                    return _MiniRow(self._df._rows[key], self._df._col_map)

            class _MiniValues:
                def __init__(self, rows):
                    self._rows = rows

                def tolist(self):
                    return [list(r) for r in self._rows]

            class _MiniDataFrame:
                def __init__(self, data=None, columns=None):
                    self.columns = list(columns or [])
                    self._rows = [list(r) for r in (data or [])]
                    self._col_map = {c: i for i, c in enumerate(self.columns)}
                    self.iloc = _DfIloc(self)

                def __len__(self):
                    return len(self._rows)

                def __getitem__(self, key):
                    if isinstance(key, str):
                        c_idx = self._col_map[key]
                        return _MiniSeries([r[c_idx] for r in self._rows])
                    mask = list(key)
                    filtered = [r for r, keep in zip(self._rows, mask) if keep]
                    return _MiniDataFrame(filtered, columns=self.columns)

                def reset_index(self, drop=True):
                    return _MiniDataFrame(self._rows, columns=self.columns)

                def iterrows(self):
                    for idx, r in enumerate(self._rows):
                        yield idx, _MiniRow(r, self._col_map)

                def groupby(self, col):
                    c_idx = self._col_map[col]
                    groups = {}
                    for r in self._rows:
                        groups.setdefault(r[c_idx], []).append(r)
                    for k, rows in groups.items():
                        yield k, _MiniDataFrame(rows, columns=self.columns)

                def sort_values(self, col):
                    c_idx = self._col_map[col]
                    return _MiniDataFrame(sorted(self._rows, key=lambda r: r[c_idx]), columns=self.columns)

                def to_dict(self, orient="records"):
                    return [dict(zip(self.columns, r)) for r in self._rows]

                @property
                def values(self):
                    return _MiniValues(self._rows)

            pd_mod.DataFrame = _MiniDataFrame
            pd_mod.Series = _MiniSeries


_ensure_scheduler_test_deps()

from zoneinfo import ZoneInfo
import pandas as pd
import pytest

from app import (
    BUFFER,
    DAY_NAMES,
    DEADLINE_HEADERS,
    MAX_SESSION,
    MIN_SESSION,
    SCHEDULE_COLUMNS,
    TIMETABLE_HEADERS,
    UNIT_MIN,
    WINDOWS,
    SchedulePayload,
    api_schedule,
    build_schedule,
    free_blocks,
    parse_due,
    parse_hours,
    parse_time,
    parse_weekday,
)

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
NOW = datetime(2026, 11, 25, 8, 0, tzinfo=TZ)  # Thứ 4, 25/11/2026 lúc 08:00


def _to_min(hhmm: str) -> int:
    h, m = map(int, hhmm.split(":"))
    return h * 60 + m


def test_parsers_valid_and_invalid():
    assert parse_weekday("2") == 0
    assert parse_weekday("Thứ 2") == 0
    assert parse_weekday("CN") == 6
    assert parse_weekday("9") is None

    assert parse_time("07:30") == 450
    assert parse_time("7h30") == 450
    assert parse_time("13h00") == 780
    assert parse_time("25:00") is None

    assert parse_due("30/11", NOW.date()).day == 30
    assert parse_due("30-11", NOW.date()).day == 30
    assert parse_due("10/01", NOW.date()).year == 2027  # quá 60 ngày -> năm sau
    assert parse_due("31/02", NOW.date()) is None

    assert parse_hours("2,5") == 2.5
    assert parse_hours("-1") is None
    assert parse_hours(None) is None
    assert parse_hours(float("nan")) is None


def test_free_blocks_respects_class_and_buffer():
    # Lớp học 08:00-10:00 (480-600), buffer 15p -> bận từ 07:45 (465) đến 10:15 (615)
    blocks = free_blocks([(480, 600)], earliest=360)
    for start, end, _ in blocks:
        assert end <= 465 or start >= 615


def test_build_schedule_prefers_chosen_window():
    tt = pd.DataFrame([["Giải tích", "4", "07:00", "11:00", "A101"]], columns=TIMETABLE_HEADERS)
    dl = pd.DataFrame([["Ôn giữa kỳ", "Giải tích", "28/11", "2"]], columns=DEADLINE_HEADERS)

    sched, warnings = build_schedule(tt, dl, hours_per_day=3.0, preferred="Tối", now=NOW)
    assert not warnings
    assert len(sched) > 0
    first_slot = sched.iloc[0]["Khung giờ"]
    assert first_slot.startswith("18:") or first_slot.startswith("19:")


def test_build_schedule_warns_when_not_enough_time():
    tt = pd.DataFrame([], columns=TIMETABLE_HEADERS)
    # Cần 20 giờ nhưng hạn là ngay hôm nay, tối đa 2h/ngày -> chắc chắn thiếu giờ
    dl = pd.DataFrame([["Đồ án lớn", "CNTT", "25/11", "20"]], columns=DEADLINE_HEADERS)

    _, warnings = build_schedule(tt, dl, hours_per_day=2.0, preferred="Tối", now=NOW)
    assert any("Chưa đủ thời gian" in w for w in warnings)


def test_build_schedule_skips_past_deadline():
    tt = pd.DataFrame([], columns=TIMETABLE_HEADERS)
    dl = pd.DataFrame([["Bài cũ", "Toán", "01/11", "2"]], columns=DEADLINE_HEADERS)

    sched, warnings = build_schedule(tt, dl, hours_per_day=3.0, preferred="Tối", now=NOW)
    assert len(sched) == 0
    assert any("Bỏ qua công việc" in w for w in warnings)


def test_reversed_class_time_and_tie_breaking():
    # Giờ kết thúc <= giờ bắt đầu phải bị bỏ qua kèm cảnh báo
    tt = pd.DataFrame([["Vật lý", "4", "10:00", "08:00", "B102"]], columns=TIMETABLE_HEADERS)
    # Hai việc cùng hạn ngày hôm nay, ngân sách chỉ đủ 1 giờ -> ưu tiên việc nhập trước
    dl = pd.DataFrame(
        [
            ["Việc A", "Môn 1", "25/11", "1"],
            ["Việc B", "Môn 2", "25/11", "1"],
        ],
        columns=DEADLINE_HEADERS,
    )

    sched, warnings = build_schedule(tt, dl, hours_per_day=1.0, preferred="Tối", now=NOW)
    assert any("Bỏ qua TKB 'Vật lý'" in w for w in warnings)
    assert list(sched["Nội dung"]) == ["Việc A (Môn 1)"]
    assert any("Chưa đủ thời gian cho 'Việc B (Môn 2)'" in w for w in warnings)


def test_property_500_random_cases():
    """Kiểm tra 6 tính chất bất biến trên 500 bộ dữ liệu ngẫu nhiên (cố định seed để tái lập)."""
    rng = random.Random(42)
    day_lo, day_hi = WINDOWS["Sáng"][0], WINDOWS["Tối"][1]
    window_names = list(WINDOWS.keys())

    for case_idx in range(500):
        now = datetime(2026, 10, 26, rng.randint(0, 23), rng.randint(0, 59), tzinfo=TZ)
        today = now.date()
        now_mins = now.hour * 60 + now.minute
        today_label = f"{DAY_NAMES[today.weekday()]} {today:%d/%m}"

        # Sinh ngẫu nhiên 0–6 môn học
        tt_rows = []
        classes_by_wd = defaultdict(list)
        for i in range(rng.randint(0, 6)):
            wd = rng.randint(0, 6)
            start = rng.randint(7, 19) * 60 + rng.choice([0, 15, 30, 45])
            end = min(22 * 60, start + rng.choice([60, 90, 120, 150, 180]))
            wd_str = "CN" if wd == 6 else str(wd + 2)
            tt_rows.append([
                f"Môn {i}",
                wd_str,
                f"{start // 60:02d}:{start % 60:02d}",
                f"{end // 60:02d}:{end % 60:02d}",
                f"P{i}",
            ])
            classes_by_wd[wd].append((start, end))

        # Sinh ngẫu nhiên 1–5 công việc hợp lệ
        dl_rows = []
        expected = defaultdict(int)
        for j in range(rng.randint(1, 5)):
            due = today + timedelta(days=rng.randint(0, 14))
            hrs = rng.choice([0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6])
            name, subj = f"Việc {j}", f"Môn {j}"
            dl_rows.append([name, subj, f"{due:%d/%m}", str(hrs)])
            expected[f"{name} ({subj})"] += int(math.ceil(hrs * 2)) * 30

        hours_per_day = rng.choice([1, 1.5, 2, 2.5, 3, 4, 5, 6])
        preferred = rng.choice(window_names)

        tt_df = pd.DataFrame(tt_rows, columns=TIMETABLE_HEADERS)
        dl_df = pd.DataFrame(dl_rows, columns=DEADLINE_HEADERS)
        sched, warnings = build_schedule(tt_df, dl_df, hours_per_day, preferred, now=now)

        daily_total = defaultdict(int)
        scheduled = defaultdict(int)

        for _, row in sched.iterrows():
            day_str = row["Ngày"]
            wd = DAY_NAMES.index(day_str.split()[0])
            s_str, e_str = re.split(r"[–-]", row["Khung giờ"])
            s, e = _to_min(s_str), _to_min(e_str)
            dur = e - s

            # 1. Mọi buổi học dài từ 30 đến 90 phút
            assert MIN_SESSION <= dur <= MAX_SESSION, f"Case {case_idx}: buổi {dur}p ngoài [30, 90]"

            # 2. Mọi buổi nằm trong khung 06:00–22:30
            assert day_lo <= s < e <= day_hi, f"Case {case_idx}: khung {s}-{e} ngoài 06:00-22:30"

            # 3. Không trùng giờ học trên trường (kể cả đệm 15 phút hai đầu)
            for cs, ce in classes_by_wd[wd]:
                assert e <= cs - BUFFER or s >= ce + BUFFER, (
                    f"Case {case_idx}: trùng TKB {cs}-{ce} với {s}-{e}"
                )

            # 5. Không xếp vào khoảng giờ đã trôi qua của hôm nay
            if day_str == today_label:
                assert s >= now_mins, f"Case {case_idx}: xếp vào quá khứ ({s} < {now_mins})"

            daily_total[day_str] += dur
            scheduled[row["Nội dung"]] += dur

        # 4. Tổng giờ một ngày không vượt ngân sách người dùng chọn
        max_daily = int(hours_per_day * 60)
        for day_str, total_mins in daily_total.items():
            assert total_mins <= max_daily, f"Case {case_idx}: {day_str} vượt {max_daily}p"

        # 6. Bảo toàn thời lượng (đủ giờ yêu cầu hoặc cảnh báo đúng phần thiếu)
        missing = defaultdict(float)
        for w in warnings:
            m = re.match(r"Chưa đủ thời gian cho '(.+)': thiếu ([\d.]+)h", w)
            if m:
                missing[m.group(1)] += float(m.group(2)) * 60

        for label, req_mins in expected.items():
            got_mins = scheduled[label]
            if got_mins < req_mins:
                assert label in missing, f"Case {case_idx}: thiếu cảnh báo cho '{label}'"
                assert abs((got_mins + missing[label]) - req_mins) <= 1, (
                    f"Case {case_idx}: lệch giờ '{label}' ({got_mins} + {missing[label]} != {req_mins})"
                )
            else:
                assert got_mins == req_mins, f"Case {case_idx}: xếp dư giờ '{label}'"
                assert label not in missing, f"Case {case_idx}: đủ giờ nhưng vẫn cảnh báo '{label}'"


def test_mcmf_global_lookahead_with_busy_days():
    """Ngày đầu gần như kín lịch (chỉ rảnh 1h), ngày sau rảnh 4h; MCMF nhìn trước toàn cục nên xếp đủ không báo thiếu."""
    # NOW là Thứ 4 25/11/2026 08:00; T5 26/11 (weekday=3) kín cả ngày trừ 19:00-20:00 (1h)
    tt = pd.DataFrame(
        [
            ["Học sáng T4", "4", "08:00", "17:45", "A1"],
            ["Học tối T4", "4", "18:00", "22:30", "A2"],
            ["Học sáng-chiều T5", "5", "07:00", "18:45", "B1"],
            ["Học tối muộn T5", "5", "20:15", "22:30", "B2"],
        ],
        columns=TIMETABLE_HEADERS,
    )
    # Hai việc: việc A cần 2h hạn 27/11, việc B cần 2h hạn 27/11 -> tổng 4h, ngày 26/11 có 1h, ngày 27/11 rảnh full
    dl = pd.DataFrame(
        [
            ["Việc A", "Toán", "27/11", "2"],
            ["Việc B", "Lý", "27/11", "2"],
        ],
        columns=DEADLINE_HEADERS,
    )
    sched, warnings = build_schedule(tt, dl, hours_per_day=3.0, preferred="Tối", now=NOW)
    assert not warnings
    assert sum(sched["duration_min"]) == 240


def test_mcmf_piecewise_spacing_no_fragmentation():
    """Bài nhỏ (3h, hạn 14 ngày) không bị xé vụn thành 6 ca 30p; bài lớn được san tải qua nhiều ngày."""
    tt = pd.DataFrame([], columns=TIMETABLE_HEADERS)
    dl_small = pd.DataFrame([["Ôn tập", "Toán", "09/12", "3"]], columns=DEADLINE_HEADERS)
    sched_small, warnings_small = build_schedule(tt, dl_small, hours_per_day=3.0, preferred="Tối", now=NOW)
    assert not warnings_small
    assert sum(sched_small["duration_min"]) == 180
    # Nhờ độ dốc c_2=4 < d_cost=6, không xé thành 6 buổi 30p
    assert len(sched_small) <= 4

    dl_big = pd.DataFrame([["Đồ án", "CNTT", "02/12", "12"]], columns=DEADLINE_HEADERS)
    sched_big, warnings_big = build_schedule(tt, dl_big, hours_per_day=4.0, preferred="Tối", now=NOW)
    assert not warnings_big
    assert sum(sched_big["duration_min"]) == 720
    # San đều ra nhiều ngày thay vì dồn hết 4h/ngày vào 3 ngày đầu
    assert sched_big["date_iso"].nunique() >= 5


def test_break_minutes_enforced_between_sessions():
    """Mọi cặp ca tự học liên tiếp trong cùng ngày phải cách nhau ít nhất break_minutes."""
    tt = pd.DataFrame([], columns=TIMETABLE_HEADERS)
    dl = pd.DataFrame(
        [
            ["Bài 1", "Toán", "26/11", "3"],
            ["Bài 2", "Lý", "26/11", "3"],
        ],
        columns=DEADLINE_HEADERS,
    )
    for brk in (5, 15, 30):
        sched, warnings = build_schedule(
            tt,
            dl,
            hours_per_day=5.0,
            preferred="Tối",
            now=NOW,
            break_minutes=brk,
        )
        assert not warnings
        for _, grp in sched.groupby("date_iso"):
            ordered = grp.sort_values("start_min")
            intervals = list(zip(ordered["start_min"], ordered["end_min"]))
            for i in range(len(intervals) - 1):
                assert intervals[i + 1][0] - intervals[i][1] >= brk


def test_no_artificial_split_across_noon_and_evening():
    """Khoảng trống bắc cầu qua mốc 12:00 (11:35-12:25) hoặc 18:00 (17:35-18:25) không bị cắt đôi làm mất giờ."""
    # Chỉ chừa đúng 11:35-12:25 (tức TKB kết thúc 11:20 và bắt đầu 12:40 với BUFFER=15)
    tt = pd.DataFrame(
        [
            ["Sáng", "4", "07:00", "11:20", "A1"],
            ["Chiều-Tối", "4", "12:40", "22:30", "A2"],
        ],
        columns=TIMETABLE_HEADERS,
    )
    dl = pd.DataFrame([["Bài gấp", "Anh", "25/11", "0.5"]], columns=DEADLINE_HEADERS)
    sched, warnings = build_schedule(tt, dl, hours_per_day=2.0, preferred="Sáng", now=NOW)
    assert not warnings
    assert len(sched) == 1
    assert sched.iloc[0]["start_min"] == 11 * 60 + 35
    assert sched.iloc[0]["end_min"] == 12 * 60 + 5


def test_subject_priority_and_multi_preferred_slots():
    """Kiểm tra đa khung giờ ưu tiên (Sáng > Chiều) và subject_priority tác động cả khi đủ giờ lẫn thiếu giờ."""
    # Thứ 4 25/11 lúc 08:00 -> ưu tiên Sáng rồi đến Chiều (khi Sáng không đủ thì dùng Chiều thay vì Tối)
    tt = pd.DataFrame([["Lớp sáng", "4", "07:00", "10:45", "A1"]], columns=TIMETABLE_HEADERS)  # rảnh Sáng 11:00-12:00 (1h)
    dl = pd.DataFrame(
        [
            ["Bài Hóa", "Hóa", "25/11", "1.5"],
            ["Bài Toán", "Toán", "25/11", "1"],
        ],
        columns=DEADLINE_HEADERS,
    )
    sched, warnings = build_schedule(
        tt,
        dl,
        hours_per_day=4.0,
        preferred="Tối",
        now=NOW,
        preferred_slots=["Sáng", "Chiều"],
        subject_priority=["Toán", "Hóa"],
    )
    assert not warnings
    toan_rows = sched[sched["subject"] == "Toán"]
    assert len(toan_rows) == 1
    # Toán ưu tiên #1 chiếm suất Sáng 11:00-12:00
    assert toan_rows.iloc[0]["start_min"] == 11 * 60
    hoa_rows = sched[sched["subject"] == "Hóa"]
    # Hóa rơi sang ưu tiên #2 là Chiều (12:00-18:00), không bị đẩy sang Tối
    assert all(12 * 60 <= s < 18 * 60 for s in hoa_rows["start_min"])

    # Trường hợp thiếu giờ: ưu tiên môn #1 (Toán) và cảnh báo môn #2 (Hóa)
    dl_tight = pd.DataFrame(
        [
            ["Bài Hóa", "Hóa", "25/11", "2"],
            ["Bài Toán", "Toán", "25/11", "2"],
        ],
        columns=DEADLINE_HEADERS,
    )
    sched_t, warn_t = build_schedule(
        pd.DataFrame([], columns=TIMETABLE_HEADERS),
        dl_tight,
        hours_per_day=2.0,
        preferred="Tối",
        now=NOW,
        subject_priority=["Toán", "Hóa"],
    )
    assert list(sched_t["subject"].unique()) == ["Toán"]
    assert any("Bài Hóa (Hóa)" in w for w in warn_t)


def test_constraint_precedence_completed_locked_blocked_timetable():
    """Kiểm tra precedence completed & locked > blocked > MCMF, trừ giờ, tải nền ngày và trừ giờ completed."""
    tt = pd.DataFrame([["Lớp sáng", "4", "08:00", "10:00", "A1"]], columns=TIMETABLE_HEADERS)
    dl = pd.DataFrame([["Ôn Giải tích", "Giải tích", "26/11", "4"]], columns=DEADLINE_HEADERS)

    # Completed 1h (10:30-11:30 ngày 25/11) + Locked 1h (19:00-20:00 ngày 25/11 trùng blocked 18:30-20:30)
    # -> tổng đã có 2h, chỉ cần xếp thêm 2h.
    # -> trên 25/11 (cap 3h/ngày), tải nền đã là 2h nên tối đa chỉ nhận thêm 1h vào 25/11 và không được trùng 10:30-11:30 hay 18:30-20:30.
    completed = [
        {"session_id": "c1", "task_index": 0, "date_iso": "2026-11-25", "start_min": 630, "end_min": 690, "duration_min": 60}
    ]
    locked = [
        {"session_id": "l1", "task_index": 0, "date_iso": "2026-11-25", "start_min": 1140, "end_min": 1200},
        # Buổi ghim trùng lớp sáng (08:00-10:00 + buffer) -> phải bị từ chối kèm warning
        {"session_id": "l_bad", "task_index": 0, "date_iso": "2026-11-25", "start_min": 540, "end_min": 600},
    ]
    blocked = [
        {"date_iso": "2026-11-25", "start_min": 1110, "end_min": 1230, "reason": "Họp CLB"},
    ]

    sched, warnings = build_schedule(
        tt,
        dl,
        hours_per_day=3.0,
        preferred="Tối",
        now=NOW,
        break_minutes=15,
        locked_sessions=locked,
        completed_sessions=completed,
        blocked_slots=blocked,
    )
    assert any("Từ chối buổi đã ghim" in w for w in warnings)
    assert any("trùng khung giờ bận" in w for w in warnings)
    # Tổng giờ toàn bộ = 4h (240p): 60p completed + 60p locked + 120p auto
    assert sum(sched["duration_min"]) == 240
    # Ngày 25/11 không vượt 3h (180p)
    day25 = sched[sched["date_iso"] == "2026-11-25"]
    assert sum(day25["duration_min"]) <= 180

    # Các buổi auto-scheduled ngày 25/11 không trùng completed (630-690 +- 15) hay blocked (1110-1230)
    auto25 = day25[(~day25["locked"]) & (~day25["completed"])]
    for _, row in auto25.iterrows():
        s, e = row["start_min"], row["end_min"]
        assert e <= 630 - 15 or s >= 690 + 15
        assert e <= 1110 or s >= 1230


def test_schedule_output_metadata_and_api_endpoint():
    """Kiểm tra đầy đủ metadata cột mới + tương thích ngược API /api/schedule."""
    payload = SchedulePayload(
        timetable=[["Giải tích", "4", "07:00", "09:00", "A1"]],
        deadlines=[["Bài tập 1", "Giải tích", "30/12", "1.5"]],
        hours_per_day=3.0,
        preferred="Tối",
        break_minutes=15,
        preferred_slots=["Tối", "Chiều"],
        subject_priority=["Giải tích"],
    )
    res = api_schedule(payload)
    assert "schedule" in res and "warnings" in res
    assert len(res["schedule"]) >= 1
    first = res["schedule"][0]
    for col in SCHEDULE_COLUMNS:
        assert col in first
    assert first["task_index"] == 0
    assert first["task_title"] == "Bài tập 1"
    assert first["subject"] == "Giải tích"
    assert first["duration_min"] == first["end_min"] - first["start_min"]
    assert first["locked"] is False
    assert first["completed"] is False


def test_property_500_random_cases_mcmf_extended():
    """Kiểm tra bất biến cứng (bao gồm break_minutes, blocked_slots, locked_sessions, completed_sessions) trên 500 case."""
    rng = random.Random(123)
    day_lo, day_hi = WINDOWS["Sáng"][0], WINDOWS["Tối"][1]
    window_names = list(WINDOWS.keys())

    for case_idx in range(500):
        now = datetime(2026, 10, 26, rng.randint(0, 23), rng.randint(0, 59), tzinfo=TZ)
        today = now.date()
        now_mins = now.hour * 60 + now.minute
        today_label = f"{DAY_NAMES[today.weekday()]} {today:%d/%m}"

        tt_rows = []
        classes_by_wd = defaultdict(list)
        for i in range(rng.randint(0, 5)):
            wd = rng.randint(0, 6)
            start = rng.randint(7, 19) * 60 + rng.choice([0, 15, 30, 45])
            end = min(22 * 60, start + rng.choice([60, 90, 120]))
            wd_str = "CN" if wd == 6 else str(wd + 2)
            tt_rows.append([f"Môn {i}", wd_str, f"{start // 60:02d}:{start % 60:02d}", f"{end // 60:02d}:{end % 60:02d}", f"P{i}"])
            classes_by_wd[wd].append((start, end))

        dl_rows = []
        expected_req = {}
        for j in range(rng.randint(1, 4)):
            due = today + timedelta(days=rng.randint(0, 12))
            hrs = rng.choice([0.5, 1, 1.5, 2, 3, 4])
            name, subj = f"Việc {j}", f"Môn {j}"
            dl_rows.append([name, subj, f"{due:%d/%m}", str(hrs)])
            expected_req[j] = (f"{name} ({subj})", int(math.ceil(hrs * 2)) * 30)

        brk = rng.choice([5, 15, 30])
        hours_per_day = rng.choice([1.5, 2, 3, 4, 5])
        pref_slots = rng.sample(window_names, k=rng.randint(1, 3))
        subj_prio = rng.sample([f"Môn {j}" for j in range(len(dl_rows))], k=len(dl_rows))

        blocked = []
        blocked_by_date = defaultdict(list)
        for _ in range(rng.randint(0, 2)):
            bd = today + timedelta(days=rng.randint(1, 5))
            bs = rng.randint(8, 19) * 60
            be = min(day_hi, bs + rng.choice([60, 90]))
            blocked.append({"date_iso": bd.isoformat(), "start_min": bs, "end_min": be})
            blocked_by_date[bd].append((bs, be))

        completed = []
        if rng.random() < 0.4:
            completed.append({
                "session_id": f"c_{case_idx}",
                "task_index": 0,
                "date_iso": (today - timedelta(days=1)).isoformat(),
                "duration_min": 30,
            })

        tt_df = pd.DataFrame(tt_rows, columns=TIMETABLE_HEADERS)
        dl_df = pd.DataFrame(dl_rows, columns=DEADLINE_HEADERS)
        sched, warnings = build_schedule(
            tt_df,
            dl_df,
            hours_per_day,
            pref_slots[0],
            now=now,
            break_minutes=brk,
            preferred_slots=pref_slots,
            subject_priority=subj_prio,
            completed_sessions=completed,
            blocked_slots=blocked,
        )

        daily_total = defaultdict(int)
        scheduled_by_task = defaultdict(int)
        auto_by_date = defaultdict(list)

        for _, row in sched.iterrows():
            day_str = row["Ngày"]
            d_iso = row["date_iso"]
            d_obj = datetime.strptime(d_iso, "%Y-%m-%d").date()
            wd = d_obj.weekday()
            s, e = int(row["start_min"]), int(row["end_min"])
            dur = int(row["duration_min"])

            assert MIN_SESSION <= dur <= MAX_SESSION
            assert day_lo <= s < e <= day_hi
            for cs, ce in classes_by_wd[wd]:
                assert e <= cs - BUFFER or s >= ce + BUFFER
            for bs, be in blocked_by_date[d_obj]:
                assert e <= bs or s >= be
            if day_str == today_label:
                assert s >= now_mins

            daily_total[d_iso] += dur
            scheduled_by_task[int(row["task_index"])] += dur
            auto_by_date[d_iso].append((s, e))

        max_daily = int(hours_per_day * 60)
        for d_iso, total_mins in daily_total.items():
            assert total_mins <= max_daily

        for d_iso, intervals in auto_by_date.items():
            intervals.sort()
            for i in range(len(intervals) - 1):
                assert intervals[i + 1][0] - intervals[i][1] >= brk, (
                    f"Case {case_idx} ({d_iso}): break < {brk} between {intervals[i]} and {intervals[i + 1]}"
                )

        comp_0 = 30 if completed else 0
        missing = defaultdict(float)
        for w in warnings:
            m = re.match(r"Chưa đủ thời gian cho '(.+)': thiếu ([\d.]+)h", w)
            if m:
                missing[m.group(1)] += float(m.group(2)) * 60

        for t_idx, (label, req_mins) in expected_req.items():
            target_mins = max(0, req_mins - (comp_0 if t_idx == 0 else 0))
            got_mins = scheduled_by_task[t_idx]
            if got_mins < target_mins:
                assert label in missing
                assert abs((got_mins + missing[label]) - target_mins) <= 1
            else:
                assert got_mins == target_mins
                assert label not in missing