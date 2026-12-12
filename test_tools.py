import copy
import json
from datetime import datetime

import app as backend
from app import (
    LEVELS,
    MODES,
    SCHEDULE_TOOL_DECLARATIONS,
    TZ,
    ChatPayload,
    TableExtractPayload,
    api_chat,
    api_chat_stream,
    api_table_extract,
    apply_schedule_tool_calls,
    sanitize_progress,
)


def _sample_schedule_ctx():
    # Thứ 2 07/12/2026 -> hạn 11/12/2026
    return {
        "timetable": [["Giải tích 1", "2", "07:00", "11:00", "A101"]],
        "deadlines": [
            ["Bài tập lớn Giải tích", "Giải tích 1", "11/12", "3"],
            ["Ôn tập Cấu trúc dữ liệu", "CTDL", "12/12", "2"],
        ],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": ["Giải tích 1", "CTDL"],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "T3 08/12",
                "Khung giờ": "19:00–20:30",
                "Nội dung": "Bài tập lớn Giải tích (Giải tích 1)",
                "session_id": "s_2026-12-08_1140_1230_t0",
                "task_index": 0,
                "date_iso": "2026-12-08",
                "start_min": 1140,
                "end_min": 1230,
                "duration_min": 90,
                "locked": False,
            }
        ],
    }


def test_schedule_tool_declarations_gemini_openapi_schema():
    expected_names = {
        "update_task_hours",
        "add_blocked_slot",
        "remove_blocked_slot",
        "update_preferred_slots",
        "pin_session",
        "complete_sessions",
        "unpin_session",
        "add_study_session",
        "resize_session",
        "split_session",
        "swap_sessions",
    }
    names = {t["name"] for t in SCHEDULE_TOOL_DECLARATIONS}
    assert names == expected_names

    pref_decl = next(t for t in SCHEDULE_TOOL_DECLARATIONS if t["name"] == "update_preferred_slots")
    assert pref_decl["parameters"]["properties"]["preferred_slots"]["items"]["enum"] == ["Sáng", "Chiều", "Tối"]

    allowed_schema_keys = {"type", "properties", "required", "items", "enum"}

    def _walk(node):
        assert isinstance(node, dict)
        assert set(node.keys()).issubset(allowed_schema_keys)
        assert "additionalProperties" not in node
        assert "$schema" not in node
        for prop in (node.get("properties") or {}).values():
            _walk(prop)
        if isinstance(node.get("items"), dict):
            _walk(node["items"])

    for decl in SCHEDULE_TOOL_DECLARATIONS:
        assert set(decl.keys()) == {"name", "description", "parameters"}
        _walk(decl["parameters"])


def test_apply_multi_tool_calls_dry_run_and_diff_preview():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    orig_snapshot = copy.deepcopy(ctx)

    calls = [
        {"name": "update_task_hours", "args": {"task_index": 0, "hours": 2.0}},
        {
            "name": "add_blocked_slot",
            "args": {"date_iso": "2026-12-08", "start_min": 18 * 60, "end_min": 22 * 60 + 30, "reason": "Họp nhóm"},
        },
        {"name": "update_preferred_slots", "args": {"preferred_slots": ["Chiều", "Tối"]}},
    ]
    proposal = apply_schedule_tool_calls(calls, ctx, now=now)

    # Dữ liệu đầu vào gốc không bị mutate (Dry-run)
    assert ctx == orig_snapshot
    assert proposal["can_apply"] is True
    assert proposal["conflicts"] == []
    assert len(proposal["summary"]) == 3
    assert proposal["proposed_deadlines"][0][3] == "2"
    assert proposal["proposed_preferred_slots"] == ["Chiều", "Tối"]
    assert len(proposal["proposed_constraints"]["blockedSlots"]) == 1

    # Không có buổi nào được xếp vào buổi tối T3 2026-12-08 (đã bị chặn)
    for r in proposal["proposed_schedule"]:
        if r["date_iso"] == "2026-12-08":
            assert r["end_min"] <= 18 * 60

    assert isinstance(proposal["diff"]["removed"], list)
    assert len(proposal["diff"]["removed"]) >= 1
    assert len(proposal["diff"]["added"]) >= 1


def test_pin_session_validation_rules_and_conflicts():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()

    # 1) Ghim hợp lệ 60p vào tối T3 2026-12-08 19:00
    ok_prop = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-08", "start_min": 19 * 60, "duration_min": 60}}],
        ctx,
        now=now,
    )
    assert ok_prop["can_apply"] is True
    assert ok_prop["conflicts"] == []
    locked_rows = [r for r in ok_prop["proposed_schedule"] if r["locked"]]
    assert len(locked_rows) == 1
    assert locked_rows[0]["start_min"] == 19 * 60
    assert locked_rows[0]["end_min"] == 20 * 60

    # 2) Từ chối thời lượng không phải bội số 30p (45p)
    bad_dur = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-08", "start_min": 19 * 60, "duration_min": 45}}],
        ctx,
        now=now,
    )
    assert bad_dur["can_apply"] is False
    assert any("bội số" in c.lower() for c in bad_dur["conflicts"])

    # 3) Từ chối trùng TKB trên trường (T2 2026-12-07 có tiết 07:00-11:00 + 15p đệm -> 09:00 bị chặn)
    bad_tt = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-07", "start_min": 9 * 60, "duration_min": 60}}],
        ctx,
        now=now,
    )
    assert bad_tt["can_apply"] is False
    assert any("cố định" in c.lower() for c in bad_tt["conflicts"])

    # 4) Từ chối trùng với buổi đã ghim khác và vượt quá giờ còn lại
    ctx_locked = copy.deepcopy(ctx)
    existing_sid = locked_rows[0]["session_id"]
    ctx_locked["locked_sessions"] = [dict(ok_prop["proposed_constraints"]["lockedSessions"][0])]
    bad_overlap = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 1, "date_iso": "2026-12-08", "start_min": 19 * 60, "duration_min": 60}}],
        ctx_locked,
        now=now,
    )
    assert bad_overlap["can_apply"] is False
    assert any("đã ghim" in c.lower() for c in bad_overlap["conflicts"])

    # Task 0 có 3h = 180p, đã ghim 60p -> còn 120p; đòi ghim thêm 120p là tối đa, nhưng thêm nữa phải báo vượt giờ
    ctx_locked_full = copy.deepcopy(ctx)
    ctx_locked_full["locked_sessions"] = [
        {"session_id": existing_sid, "task_index": 0, "date_iso": "2026-12-08", "start_min": 19 * 60, "end_min": 21 * 60, "duration_min": 120}
    ]
    bad_over_hours = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-09", "start_min": 19 * 60, "duration_min": 90}}],
        ctx_locked_full,
        now=now,
    )
    assert bad_over_hours["can_apply"] is False
    assert any("vượt quá" in c.lower() for c in bad_over_hours["conflicts"])

    # 5) Dời buổi ghim hiện có bằng source_session_id thành công ngay cả khi phần giờ cũ chiếm chỗ
    moved = apply_schedule_tool_calls(
        [{
            "name": "pin_session",
            "args": {
                "task_index": 0,
                "date_iso": "2026-12-09",
                "start_min": 20 * 60,
                "duration_min": 120,
                "source_session_id": existing_sid,
            },
        }],
        ctx_locked_full,
        now=now,
    )
    assert moved["can_apply"] is True
    assert moved["conflicts"] == []
    assert len(moved["proposed_constraints"]["lockedSessions"]) == 1
    assert moved["proposed_constraints"]["lockedSessions"][0]["date_iso"] == "2026-12-09"


def test_remove_blocked_slot_restores_availability():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    ctx["blocked_slots"] = [
        {"date_iso": "2026-12-07", "start_min": 18 * 60, "end_min": 22 * 60 + 30},
        {"date_iso": "2026-12-08", "start_min": 18 * 60, "end_min": 22 * 60 + 30},
    ]
    res = apply_schedule_tool_calls(
        [{"name": "remove_blocked_slot", "args": {"date_iso": "2026-12-08"}}],
        ctx,
        now=now,
    )
    assert res["can_apply"] is True
    assert len(res["proposed_constraints"]["blockedSlots"]) == 1
    assert res["proposed_constraints"]["blockedSlots"][0]["date_iso"] == "2026-12-07"


def _sse_events(response):
    """Đọc các sự kiện JSON của /api/chat/stream trong test đồng bộ."""
    import asyncio

    async def collect(iterator):
        return [chunk async for chunk in iterator]

    if hasattr(response, "body_iterator"):
        chunks = asyncio.run(collect(response.body_iterator))
    else:
        chunks = response.content

    # Ghép byte trước khi giải mã để giữ đúng ký tự UTF-8 qua ranh giới chunk.
    raw = b"".join(c.encode("utf-8") if isinstance(c, str) else c for c in chunks)
    text = raw.decode("utf-8").replace("\r\n", "\n")
    return [
        json.loads(event.removeprefix("data:").strip())
        for event in text.split("\n\n") if event.strip()
    ]


def test_api_chat_stream_emits_schedule_proposal_on_function_call(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    class _ToolOnlyStreamResp:
        def __init__(self):
            self.status_code = 200
            self.encoding = None

        def iter_lines(self, decode_unicode=True):
            yield 'data: {"candidates": [{"content": {"parts": [{"functionCall": {"name": "update_task_hours", "args": {"task_index": 0, "hours": 4}}}]}}]}'

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

    class _FakeSession:
        def post(self, url, headers=None, json=None, timeout=None, stream=False):
            # Bảo đảm đã gửi declaration 5 tools lên Gemini
            assert json["tools"][0]["functionDeclarations"] == SCHEDULE_TOOL_DECLARATIONS
            return _ToolOnlyStreamResp()

    monkeypatch.setattr(backend, "_get_http_session", lambda: _FakeSession())
    ctx = _sample_schedule_ctx()
    req = ChatPayload(
        mode=MODES[0],
        level=LEVELS[1],
        context_text="",
        messages=[{"role": "user", "content": "Chỉnh giúp mình bài Giải tích lên 4 giờ và xếp lại lịch"}],
        tutor_state={"hint_level": 0, "beg_streak": 0, "topic_key": "", "academic_turns": 0, "quiz_suggested_at": 0},
        schedule_context=ctx,
    )
    resp = api_chat_stream(req)
    events = _sse_events(resp)

    # Khi Gemini chỉ trả functionCall (không trả text), phải tự phát fallback delta lời dẫn
    assert "delta" in events[0]
    assert "điều chỉnh lịch" in events[0]["delta"]
    assert "schedule_proposal" in events[1]
    assert events[1]["schedule_proposal"]["can_apply"] is True
    assert events[1]["schedule_proposal"]["proposed_deadlines"][0][3] == "4"
    assert events[2] == {"done": True}

    # Kiểm tra cả đường fallback không stream (/api/chat)
    class _SyncResp:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"functionCall": {"name": "update_preferred_slots", "args": {"preferred_slots": ["Sáng"]}}}]}}
                ]
            }

    monkeypatch.setattr(backend, "_get_http_session", lambda: type("_S", (), {"post": lambda *a, **kw: _SyncResp()})())
    sync_out = api_chat(req)
    assert "điều chỉnh lịch" in sync_out["reply"]
    assert sync_out["schedule_proposal"]["proposed_preferred_slots"] == ["Sáng"]


def test_sanitize_progress_preserves_and_clamps_cloud_sync_fields():
    raw = {
        "v": 1,
        "updatedAt": 1733760000000,
        "xp": 120,
        "level": 3,
        "studyDates": ["2026-12-09", "2026-02-31", "not-a-date", "2099-01-01", "2026-12-07"],
        "activity": ["2026-12-08", "2026-12-09"],
        "levels": {"Đệ quy": 9},
        "scheduleConstraints": {
            "lockedSessions": [{"session_id": "s1", "task_index": 0, "date_iso": "2026-12-10", "start_min": 1140, "end_min": 1200, "duration_min": 60, "locked": True}],
            "blockedSlots": [
                {"date_iso": "2026-12-11", "start_min": 1080, "end_min": 1350, "weekday": 9},
                {"date_iso": "2026-12-11", "start_min": 1000, "end_min": 900},  # không hợp lệ -> loại
            ],
            "completedSessions": [{"session_id": "c1", "task_index": 0, "duration_min": 60, "source": "manual"}],
        },
        "completedTasks": {
            "bài tập lớn giải tích||giải tích 1": {"completedAt": 1733760000000, "title": "Bài tập lớn Giải tích", "subject": "Giải tích 1"},
            "": {"completedAt": 1},
        },
        "tutorState": {"hint_level": 9, "beg_streak": -2, "topic_key": "  Đệ quy  ", "academic_turns": 100, "quiz_suggested_at": 2},
        "schedulerPrefs": {"studyPace": "invalid_pace", "hoursPerDay": 25, "breakMinutes": 99, "preferredSlots": ["Sáng", "Đêm"], "subjectPriority": ["Toán"]},
        "userSettings": {"pomoPreset": "45-10", "pomoStrictMode": True, "weekRange": "extended", "deadlineAlertHours": 999},
        "focusTasks": {"items": [{"id": "f1", "text": "  Làm bài  ", "done": False}, {"id": "f2", "text": "   "}], "pinnedId": "f1"},
        "recentChat": [{"role": "user", "content": "Hỏi 1"}, {"role": "assistant", "content": "Đáp 1"}],
    }
    clean = sanitize_progress(raw)
    assert "xp" not in clean
    assert "level" not in clean
    assert "activity" not in clean
    assert clean["studyDates"] == ["2026-12-07", "2026-12-08", "2026-12-09"]
    assert clean["levels"]["Đệ quy"] == 5
    assert len(clean["scheduleConstraints"]["lockedSessions"]) == 1
    assert len(clean["scheduleConstraints"]["blockedSlots"]) == 1
    assert clean["scheduleConstraints"]["blockedSlots"][0]["weekday"] == 6
    assert "bài tập lớn giải tích||giải tích 1" in clean["completedTasks"]
    assert "" not in clean["completedTasks"]
    assert clean["tutorState"] == {"hint_level": 4, "beg_streak": 0, "topic_key": "Đệ quy", "academic_turns": 50, "quiz_suggested_at": 2}
    assert clean["schedulerPrefs"]["studyPace"] == "balanced"
    assert clean["schedulerPrefs"]["hoursPerDay"] == 8.0
    assert clean["schedulerPrefs"]["breakMinutes"] == 15
    assert clean["schedulerPrefs"]["preferredSlots"] == ["Sáng"]
    assert clean["userSettings"]["pomoPreset"] == "45-10"
    assert clean["userSettings"]["pomoStrictMode"] is True
    assert clean["userSettings"]["deadlineAlertHours"] == 48
    assert clean["focusTasks"]["items"] == [{"id": "f1", "text": "Làm bài", "done": False}]
    assert len(clean["recentChat"]) == 2


def test_update_preferred_slots_normalization_and_friendly_conflict():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()

    prop = apply_schedule_tool_calls(
        [{"name": "update_preferred_slots", "args": {"preferred_slots": ["buổi sáng", "sang", "buổi chiều", "toi"]}}],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    assert prop["proposed_preferred_slots"] == ["Sáng", "Chiều", "Tối"]
    assert any("Ưu tiên học buổi sáng, chiều, tối" in h for h in prop["human_changes"])

    bad = apply_schedule_tool_calls(
        [{"name": "update_preferred_slots", "args": {"preferred_slots": ["đêm khuya"]}}],
        ctx,
        now=now,
    )
    assert bad["can_apply"] is False
    assert "Chỉ hỗ trợ chọn ưu tiên buổi Sáng, Chiều hoặc Tối." in bad["conflicts"]


def test_complete_sessions_tool_no_reshuffle_and_two_way_unmark():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    ctx["current_schedule"] = [
        {
            "Ngày": "T3 08/12",
            "Khung giờ": "19:00–20:30",
            "Nội dung": "Bài tập lớn Giải tích (Giải tích 1)",
            "session_id": "s_2026-12-08_1140_1230_t0",
            "task_index": 0,
            "task_title": "Bài tập lớn Giải tích",
            "subject": "Giải tích 1",
            "date_iso": "2026-12-08",
            "start_min": 1140,
            "end_min": 1230,
            "duration_min": 90,
            "locked": False,
            "completed": False,
        },
        {
            "Ngày": "T4 09/12",
            "Khung giờ": "19:00–20:00",
            "Nội dung": "Ôn tập Cấu trúc dữ liệu (CTDL)",
            "session_id": "s_2026-12-09_1140_1200_t1",
            "task_index": 1,
            "task_title": "Ôn tập Cấu trúc dữ liệu",
            "subject": "CTDL",
            "date_iso": "2026-12-09",
            "start_min": 1140,
            "end_min": 1200,
            "duration_min": 60,
            "locked": False,
            "completed": False,
        },
    ]

    # 1) Đánh dấu hoàn thành theo date_iso -> không làm xáo trộn buổi ngày khác
    done_day = apply_schedule_tool_calls(
        [{"name": "complete_sessions", "args": {"date_iso": "2026-12-08", "completed": True}}],
        ctx,
        now=now,
    )
    assert done_day["can_apply"] is True
    assert done_day["diff"]["added"] == []
    assert done_day["diff"]["removed"] == []
    assert done_day["proposed_schedule"][0]["completed"] is True
    assert done_day["proposed_schedule"][1]["completed"] is False
    assert done_day["proposed_schedule"][1]["Khung giờ"] == "19:00–20:00"
    assert any("Đánh dấu xong Bài tập lớn Giải tích vào tối T3 08/12 (19:00–20:30)" == h for h in done_day["human_changes"])

    # 2) Đánh dấu xong toàn bài task_index=0 -> bật completed_tasks & thêm task_done_0, rồi bỏ đánh dấu qua chat phải gỡ cả hai
    done_task = apply_schedule_tool_calls(
        [{"name": "complete_sessions", "args": {"task_index": 0, "completed": True}}],
        ctx,
        now=now,
    )
    t_key = "bài tập lớn giải tích||giải tích 1"
    assert t_key in done_task["proposed_completed_tasks"]
    assert any(c.get("session_id") == "task_done_0" for c in done_task["proposed_constraints"]["completedSessions"])

    ctx_done = copy.deepcopy(ctx)
    ctx_done["current_schedule"] = done_task["proposed_schedule"]
    ctx_done["completed_sessions"] = done_task["proposed_constraints"]["completedSessions"]
    ctx_done["completed_tasks"] = done_task["proposed_completed_tasks"]

    undone = apply_schedule_tool_calls(
        [{"name": "complete_sessions", "args": {"session_ids": ["s_2026-12-08_1140_1230_t0"], "completed": False}}],
        ctx_done,
        now=now,
    )
    assert undone["can_apply"] is True
    assert undone["proposed_schedule"][0]["completed"] is False
    assert t_key not in undone["proposed_completed_tasks"]
    assert not any(c.get("source") == "task_checkbox" for c in undone["proposed_constraints"]["completedSessions"])
    assert any("Bỏ đánh dấu xong Bài tập lớn Giải tích vào tối T3 08/12 (19:00–20:30)" == h for h in undone["human_changes"])


def test_human_changes_pairs_moved_sessions_into_natural_sentences():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    ctx["current_schedule"] = [
        {
            "Ngày": "CN 13/12",
            "Khung giờ": "18:00–19:00",
            "Nội dung": "Bài tập lớn Lập trình (Lập trình)",
            "session_id": "s_old",
            "task_index": 0,
            "task_title": "Bài tập lớn Lập trình",
            "subject": "Lập trình",
            "date_iso": "2026-12-13",
            "start_min": 18 * 60,
            "end_min": 19 * 60,
            "duration_min": 60,
            "locked": False,
        }
    ]
    ctx["deadlines"] = [
        ["Bài tập lớn Lập trình", "Lập trình", "13/12", "1"],
    ]

    prop = apply_schedule_tool_calls(
        [{
            "name": "pin_session",
            "args": {"task_index": 0, "date_iso": "2026-12-13", "start_min": 9 * 60, "duration_min": 60},
        }],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    assert prop["human_changes"] == [
        "Đổi Bài tập lớn Lập trình từ tối CN 13/12 (18:00–19:00) sang sáng CN 13/12 (09:00–10:00)"
    ]


def test_locked_session_outside_standard_hours_0500_to_2400_preserved():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    tt_df = backend.to_df([["Giải tích 1", "2", "07:00", "11:00", "A101"]], backend.TIMETABLE_HEADERS, backend.MAX_TT_ROWS)
    dl_df = backend.to_df([["Bài tập lớn Giải tích", "Giải tích 1", "11/12", "4"]], backend.DEADLINE_HEADERS, backend.MAX_TASKS)

    locked = [
        {"session_id": "lk_early", "task_index": 0, "date_iso": "2026-12-08", "start_min": 5 * 60, "end_min": 6 * 60, "duration_min": 60, "locked": True},
        {"session_id": "lk_late", "task_index": 0, "date_iso": "2026-12-08", "start_min": 22 * 60 + 30, "end_min": 24 * 60, "duration_min": 90, "locked": True},
        {"session_id": "lk_too_early", "task_index": 0, "date_iso": "2026-12-09", "start_min": 4 * 60, "end_min": 5 * 60, "duration_min": 60, "locked": True},
    ]
    sched_df, warns = backend.build_schedule(
        tt_df,
        dl_df,
        4.0,
        "Tối",
        now=now,
        locked_sessions=locked,
    )
    rows = sched_df.to_dict(orient="records")
    locked_rows = {r["session_id"]: r for r in rows if r["locked"]}
    assert set(locked_rows.keys()) == {"lk_early", "lk_late"}
    assert locked_rows["lk_early"]["start_min"] == 300 and locked_rows["lk_early"]["end_min"] == 360
    assert locked_rows["lk_late"]["start_min"] == 1350 and locked_rows["lk_late"]["end_min"] == 1440
    assert any("05:00–24:00" in w for w in warns)

    # Các buổi do MCMF tự xếp vẫn nằm gọn trong 07:00–22:30
    auto_rows = [r for r in rows if not r["locked"]]
    assert auto_rows
    for r in auto_rows:
        assert backend.WINDOWS["Sáng"][0] <= r["start_min"] < r["end_min"] <= backend.WINDOWS["Tối"][1]

    # Tool pin_session cho phép 22:30–24:00 và 05:30–06:30 kèm cảnh báo mềm đúng ngữ cảnh, nhưng chặn < 05:00
    ctx = _sample_schedule_ctx()
    late_prop = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-08", "start_min": 22 * 60 + 30, "duration_min": 90}}],
        ctx,
        now=now,
    )
    assert late_prop["can_apply"] is True
    assert late_prop["conflicts"] == []
    assert any("Khung giờ này hơi trễ rồi. Hãy nghỉ ngơi đủ nhé." in w for w in late_prop["warnings"])

    early_prop = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-08", "start_min": 5 * 60 + 30, "duration_min": 60}}],
        ctx,
        now=now,
    )
    assert early_prop["can_apply"] is True
    assert early_prop["conflicts"] == []
    assert any("Khung giờ này hơi sớm rồi. Hãy nghỉ ngơi đủ nhé." in w for w in early_prop["warnings"])

    too_early_prop = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-08", "start_min": 4 * 60, "duration_min": 60}}],
        ctx,
        now=now,
    )
    assert too_early_prop["can_apply"] is False
    assert any("05:00–24:00" in c for c in too_early_prop["conflicts"])

    # sanitize_progress giữ nguyên khung 05:00–24:00 cho Cloud Sync
    synced = sanitize_progress({
        "v": 1,
        "updatedAt": 1733760000000,
        "scheduleConstraints": {"lockedSessions": [locked[0], locked[1]]},
        "scheduleResult": [
            {
                "Ngày": "T3 08/12",
                "Khung giờ": "22:30–24:00",
                "Nội dung": "Bài tập lớn Giải tích",
                "session_id": "lk_late",
                "task_index": 0,
                "date_iso": "2026-12-08",
                "start_min": 1350,
                "end_min": 1440,
                "duration_min": 90,
                "locked": True,
                "completed": False,
            }
        ],
    })
    assert synced["scheduleConstraints"]["lockedSessions"][0]["start_min"] == 300
    assert synced["scheduleConstraints"]["lockedSessions"][1]["end_min"] == 1440
    assert synced["scheduleResult"][0]["end_min"] == 1440


def test_schedule_request_does_not_increment_academic_turns_or_trigger_proactive_quiz(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    class _StreamToolResp:
        def __init__(self):
            self.status_code = 200
            self.encoding = None

        def iter_lines(self, decode_unicode=True):
            yield 'data: {"candidates": [{"content": {"parts": [{"functionCall": {"name": "complete_sessions", "args": {"date_iso": "2026-12-08", "completed": true}}}]}}]}'

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

    class _SyncToolResp:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"functionCall": {"name": "complete_sessions", "args": {"date_iso": "2026-12-08", "completed": True}}}]}}
                ]
            }

    ctx = _sample_schedule_ctx()
    # Đặt sẵn academic_turns == 3: nếu tăng nhầm lên 4 sẽ kích hoạt proactive_review ("Gợi ý ôn tập nhanh")
    start_state = {
        "hint_level": 1,
        "beg_streak": 0,
        "topic_key": "Giải tích 1",
        "academic_turns": 3,
        "quiz_suggested_at": 0,
    }
    req = ChatPayload(
        mode=MODES[0],
        level=LEVELS[1],
        context_text="",
        messages=[{"role": "user", "content": "bài hôm nay xong hết r"}],
        tutor_state=dict(start_state),
        schedule_context=ctx,
    )

    monkeypatch.setattr(
        backend,
        "_get_http_session",
        lambda: type("_S", (), {"post": lambda *a, **kw: _StreamToolResp()})(),
    )
    stream_events = _sse_events(api_chat_stream(req))
    meta = next(ev for ev in stream_events if "tutor_state" in ev)
    assert meta["tutor_state"]["academic_turns"] == 3
    assert meta["suggest_quiz"] is None
    assert meta["schedule_proposal"]["can_apply"] is True

    monkeypatch.setattr(
        backend,
        "_get_http_session",
        lambda: type("_S", (), {"post": lambda *a, **kw: _SyncToolResp()})(),
    )
    sync_out = api_chat(req)
    assert sync_out["tutor_state"]["academic_turns"] == 3
    assert sync_out["suggest_quiz"] is None
    assert sync_out["schedule_proposal"]["can_apply"] is True

    # Kể cả câu ngắn có prefer_tools=True khi Gemini gọi tool lịch cũng không kích hoạt proactive_review
    pref_ctx = copy.deepcopy(ctx)
    pref_ctx["prefer_tools"] = True
    req_pref = ChatPayload(
        mode=MODES[0],
        level=LEVELS[1],
        context_text="",
        messages=[{"role": "user", "content": "Cập nhật giúp mình mục vừa rồi nhé"}],
        tutor_state=dict(start_state),
        schedule_context=pref_ctx,
    )
    sync_pref_out = api_chat(req_pref)
    assert sync_pref_out["tutor_state"]["academic_turns"] == 3
    assert sync_pref_out["suggest_quiz"] is None


def test_unpin_session_keeps_time_and_does_not_reshuffle():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    sid1 = "s_2026-12-08_1140_1230_t0_L"
    sid2 = "s_2026-12-09_1140_1200_t1"
    ctx["current_schedule"] = [
        {
            "Ngày": "T3 08/12",
            "Khung giờ": "19:00–20:30",
            "Nội dung": "Bài tập lớn Giải tích (Giải tích 1)",
            "session_id": sid1,
            "task_index": 0,
            "task_title": "Bài tập lớn Giải tích",
            "subject": "Giải tích 1",
            "date_iso": "2026-12-08",
            "start_min": 1140,
            "end_min": 1230,
            "duration_min": 90,
            "locked": True,
            "completed": False,
        },
        {
            "Ngày": "T4 09/12",
            "Khung giờ": "19:00–20:00",
            "Nội dung": "Ôn tập Cấu trúc dữ liệu (CTDL)",
            "session_id": sid2,
            "task_index": 1,
            "task_title": "Ôn tập Cấu trúc dữ liệu",
            "subject": "CTDL",
            "date_iso": "2026-12-09",
            "start_min": 1140,
            "end_min": 1200,
            "duration_min": 60,
            "locked": False,
            "completed": False,
        },
    ]
    ctx["locked_sessions"] = [copy.deepcopy(ctx["current_schedule"][0])]

    prop = apply_schedule_tool_calls(
        [{"name": "unpin_session", "args": {"session_id": sid1}}],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert not prop["conflicts"]
    assert prop["proposed_constraints"]["lockedSessions"] == []
    row1 = next(r for r in prop["proposed_schedule"] if r["session_id"] == sid1)
    row2 = next(r for r in prop["proposed_schedule"] if r["session_id"] == sid2)
    assert row1["locked"] is False
    assert row1["date_iso"] == "2026-12-08" and row1["start_min"] == 1140
    assert row2["date_iso"] == "2026-12-09" and row2["start_min"] == 1140
    assert any("Bỏ ghim buổi" in line for line in prop["human_changes"])


def test_add_study_session_creates_deadline_checks_conflict_and_warns_late():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()

    # Thêm môn mới chưa có trong danh sách bài tập + giờ học khuya (22:30–23:30)
    prop = apply_schedule_tool_calls(
        [
            {
                "name": "add_study_session",
                "args": {
                    "title": "Ôn từ vựng TOEIC",
                    "subject": "Tiếng Anh",
                    "date_iso": "2026-12-10",
                    "start_min": 22 * 60 + 30,
                    "duration_min": 60,
                },
            }
        ],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert not prop["conflicts"]
    assert len(prop["proposed_deadlines"]) == 3
    assert prop["proposed_deadlines"][2][0] == "Ôn từ vựng TOEIC"
    assert prop["proposed_deadlines"][2][3] == "1"
    added = next(r for r in prop["proposed_schedule"] if r.get("task_title") == "Ôn từ vựng TOEIC")
    assert added["locked"] is True
    assert added["start_min"] == 22 * 60 + 30
    assert added["end_min"] == 23 * 60 + 30
    assert len(prop["proposed_constraints"]["lockedSessions"]) == 1
    assert any("hơi trễ" in w for w in prop["warnings"])
    assert any("Thêm buổi tự học Ôn từ vựng TOEIC" in line for line in prop["human_changes"])

    # Trùng TKB sáng Thứ 2 (07:00–11:00) -> từ chối
    conflict_prop = apply_schedule_tool_calls(
        [
            {
                "name": "add_study_session",
                "args": {
                    "title": "Ôn Tiếng Anh",
                    "subject": "Tiếng Anh",
                    "date_iso": "2026-12-07",
                    "start_min": 9 * 60,
                    "duration_min": 60,
                },
            }
        ],
        ctx,
        now=now,
    )
    assert conflict_prop["can_apply"] is False
    assert any("trùng" in c.lower() for c in conflict_prop["conflicts"])


def test_resize_session_auto_grows_deadline_hours_and_detects_conflict():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    sid = "s_2026-12-08_1140_1200_t1"
    # Bài số 1 đang ghi 2h; kéo dài buổi 60p -> 90p kết hợp 1 buổi 60p khác của cùng bài (tổng 2.5h) -> tự tăng lên 2.5h
    ctx["current_schedule"] = [
        {
            "Ngày": "T3 08/12",
            "Khung giờ": "19:00–20:00",
            "Nội dung": "Ôn tập Cấu trúc dữ liệu (CTDL)",
            "session_id": sid,
            "task_index": 1,
            "task_title": "Ôn tập Cấu trúc dữ liệu",
            "subject": "CTDL",
            "date_iso": "2026-12-08",
            "start_min": 1140,
            "end_min": 1200,
            "duration_min": 60,
            "locked": False,
            "completed": False,
        },
        {
            "Ngày": "T4 09/12",
            "Khung giờ": "19:00–20:00",
            "Nội dung": "Ôn tập Cấu trúc dữ liệu (CTDL)",
            "session_id": "s_2026-12-09_1140_1200_t1",
            "task_index": 1,
            "task_title": "Ôn tập Cấu trúc dữ liệu",
            "subject": "CTDL",
            "date_iso": "2026-12-09",
            "start_min": 1140,
            "end_min": 1200,
            "duration_min": 60,
            "locked": False,
            "completed": False,
        },
    ]

    prop = apply_schedule_tool_calls(
        [{"name": "resize_session", "args": {"session_id": sid, "duration_min": 90}}],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert not prop["conflicts"]
    assert prop["proposed_deadlines"][1][3] == "2.5"
    resized = next(r for r in prop["proposed_schedule"] if r.get("date_iso") == "2026-12-08")
    assert resized["duration_min"] == 90
    assert resized["Khung giờ"] == "19:00–20:30"
    assert resized["locked"] is True
    assert any(
        "Đổi thời lượng buổi Ôn tập Cấu trúc dữ liệu" in line
        and "19:00–20:00" in line
        and "19:00–20:30" in line
        for line in prop["human_changes"]
    )

    # Kéo dài đụng vào một buổi ghim ngay sau đó -> báo xung đột
    ctx_conflict = copy.deepcopy(ctx)
    ctx_conflict["locked_sessions"] = [
        {
            "session_id": "s_locked_next",
            "task_index": 0,
            "date_iso": "2026-12-08",
            "start_min": 1200,
            "end_min": 1260,
            "duration_min": 60,
            "locked": True,
        }
    ]
    bad = apply_schedule_tool_calls(
        [{"name": "resize_session", "args": {"session_id": sid, "duration_min": 90}}],
        ctx_conflict,
        now=now,
    )
    assert bad["can_apply"] is False
    assert any("trùng" in c.lower() for c in bad["conflicts"])


def test_split_session_into_two_parts_and_rejects_overlap():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    sid = "s_2026-12-08_1140_1230_t0"

    prop = apply_schedule_tool_calls(
        [
            {
                "name": "split_session",
                "args": {
                    "session_id": sid,
                    "parts": [
                        {"date_iso": "2026-12-08", "start_min": 18 * 60, "duration_min": 60},
                        {"date_iso": "2026-12-08", "start_min": 21 * 60, "duration_min": 30},
                    ],
                },
            }
        ],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert not prop["conflicts"]
    assert all(r["session_id"] != sid for r in prop["proposed_schedule"])
    assert len(prop["proposed_constraints"]["lockedSessions"]) == 2
    assert any(
        "Tách buổi Bài tập lớn Giải tích" in line
        and "18:00–19:00" in line
        and "21:00–21:30" in line
        for line in prop["human_changes"]
    )

    # Hai ca tách tự đè giờ nhau -> từ chối
    bad = apply_schedule_tool_calls(
        [
            {
                "name": "split_session",
                "args": {
                    "session_id": sid,
                    "parts": [
                        {"date_iso": "2026-12-08", "start_min": 18 * 60, "duration_min": 60},
                        {"date_iso": "2026-12-08", "start_min": 18 * 60 + 30, "duration_min": 30},
                    ],
                },
            }
        ],
        ctx,
        now=now,
    )
    assert bad["can_apply"] is False
    assert any("trùng" in c.lower() for c in bad["conflicts"])


def test_swap_sessions_handles_different_durations_and_spillover_conflict():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()
    sid_a = "s_2026-12-08_1140_1230_t0_L"  # T3 19:00–20:30 (90p)
    sid_b = "s_2026-12-09_1080_1140_t1_L"  # T4 18:00–19:00 (60p)
    ctx["current_schedule"] = [
        {
            "Ngày": "T3 08/12",
            "Khung giờ": "19:00–20:30",
            "Nội dung": "Bài tập lớn Giải tích (Giải tích 1)",
            "session_id": sid_a,
            "task_index": 0,
            "task_title": "Bài tập lớn Giải tích",
            "subject": "Giải tích 1",
            "date_iso": "2026-12-08",
            "start_min": 1140,
            "end_min": 1230,
            "duration_min": 90,
            "locked": True,
            "completed": False,
        },
        {
            "Ngày": "T4 09/12",
            "Khung giờ": "18:00–19:00",
            "Nội dung": "Ôn tập Cấu trúc dữ liệu (CTDL)",
            "session_id": sid_b,
            "task_index": 1,
            "task_title": "Ôn tập Cấu trúc dữ liệu",
            "subject": "CTDL",
            "date_iso": "2026-12-09",
            "start_min": 1080,
            "end_min": 1140,
            "duration_min": 60,
            "locked": True,
            "completed": False,
        },
    ]
    ctx["locked_sessions"] = copy.deepcopy(ctx["current_schedule"])

    prop = apply_schedule_tool_calls(
        [{"name": "swap_sessions", "args": {"session_id_a": sid_a, "session_id_b": sid_b}}],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert not prop["conflicts"]
    swapped_a = next(r for r in prop["proposed_schedule"] if r["task_index"] == 0)
    swapped_b = next(r for r in prop["proposed_schedule"] if r["task_index"] == 1)
    assert swapped_a["date_iso"] == "2026-12-09" and swapped_a["start_min"] == 1080 and swapped_a["end_min"] == 1170
    assert swapped_b["date_iso"] == "2026-12-08" and swapped_b["start_min"] == 1140 and swapped_b["end_min"] == 1200
    assert swapped_a["locked"] is True and swapped_b["locked"] is True
    assert any("Hoán đổi buổi Bài tập lớn Giải tích" in line and "Ôn tập Cấu trúc dữ liệu" in line for line in prop["human_changes"])

    # Khi buổi A (90p) hoán đổi sang vị trí buổi B (60p) ngay sát giờ học TKB 11:15 (buffer 15p -> cấm từ 11:00) -> chặn vì phần 30p dôi ra đụng TKB
    ctx_spill = copy.deepcopy(ctx)
    ctx_spill["timetable"] = [["Giải tích 1", "4", "11:15", "13:00", "A101"]]  # Thứ 4 (09/12)
    ctx_spill["current_schedule"][1].update({
        "Khung giờ": "10:00–11:00",
        "start_min": 600,
        "end_min": 660,
        "duration_min": 60,
    })
    ctx_spill["locked_sessions"] = copy.deepcopy(ctx_spill["current_schedule"])
    bad = apply_schedule_tool_calls(
        [{"name": "swap_sessions", "args": {"session_id_a": sid_a, "session_id_b": sid_b}}],
        ctx_spill,
        now=now,
    )
    assert bad["can_apply"] is False
    assert any("trường" in c.lower() or "trùng" in c.lower() for c in bad["conflicts"])


def test_new_schedule_intents_do_not_increment_academic_turns(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    for phrase in [
        "bỏ ghim buổi tối mai giúp mình",
        "thêm buổi ôn tiếng Anh tối T6 lúc 19h",
        "kéo dài buổi Giải tích tối nay thêm 30 phút",
        "tách buổi tối nay thành 2 ca ngắn hơn",
        "hoán đổi buổi tối T3 với tối T4",
    ]:
        assert backend._looks_like_schedule_request(phrase) is True

    ctx = _sample_schedule_ctx()
    sid = "s_2026-12-08_1140_1230_t0"
    start_state = {
        "hint_level": 1,
        "beg_streak": 0,
        "topic_key": "Giải tích 1",
        "academic_turns": 3,
        "quiz_suggested_at": 0,
    }
    req = ChatPayload(
        mode=MODES[0],
        level=LEVELS[1],
        context_text="",
        messages=[{"role": "user", "content": "Bỏ ghim buổi tối T3 giúp mình"}],
        tutor_state=dict(start_state),
        schedule_context=ctx,
    )

    class _FakeResp:
        status_code = 200
        def json(self):
            return {
                "candidates": [{
                    "content": {
                        "parts": [{"functionCall": {"name": "unpin_session", "args": {"session_id": sid}}}]
                    }
                }]
            }

    monkeypatch.setattr(
        backend,
        "_get_http_session",
        lambda: type("_S", (), {"post": lambda *a, **kw: _FakeResp()})(),
    )
    out = api_chat(req)
    assert out["tutor_state"]["academic_turns"] == 3
    assert out["suggest_quiz"] is None
    assert out["schedule_proposal"]["can_apply"] is True


def test_schedule_tool_prompt_includes_weekday_lookup_and_labels():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "preferred_slots": ["Tối"],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "14/12", "4"]],
        "blocked_slots": [
            {"date_iso": "2026-12-11", "start_min": 18 * 60, "end_min": 22 * 60 + 30, "reason": "Đi làm thêm"},
            {"weekday": 6, "start_min": 8 * 60, "end_min": 10 * 60},
        ],
        "current_schedule": [
            {
                "session_id": "s_t5",
                "task_index": 0,
                "date_iso": "2026-12-10",
                "Khung giờ": "19:00–20:00",
                "Nội dung": "Bài tập lớn Lập trình",
                "locked": False,
                "completed": False,
            },
            {
                "session_id": "s_cn",
                "task_index": 0,
                "date_iso": "2026-12-13",
                "Khung giờ": "18:30–19:30",
                "Nội dung": "Bài tập lớn Lập trình",
                "locked": True,
                "completed": False,
            },
        ],
    }
    prompt = backend._build_schedule_tool_prompt_block(ctx, now=now)
    assert "T5 10/12 = 2026-12-10 (weekday=3) (Hôm nay)" in prompt
    assert "T6 11/12 = 2026-12-11 (weekday=4) (Ngày mai)" in prompt
    assert "CN 13/12 = 2026-12-13 (weekday=6)" in prompt
    assert "T6 11/12 (2026-12-11): 18:00–22:30 (Đi làm thêm)" in prompt
    assert "Mỗi CN (weekday=6): 08:00–10:00" in prompt
    assert "CN 13/12 (2026-12-13) 18:30–19:30" in prompt


def test_add_blocked_slot_in_free_time_does_not_reshuffle_other_days():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "24/12", "6"]],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": [],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "12:00–13:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 12 * 60,
                "end_min": 13 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "19:00–20:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn1",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 19 * 60,
                "end_min": 20 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "20:45–21:45",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn2",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 20 * 60 + 45,
                "end_min": 21 * 60 + 45,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "T4 23/12",
                "Khung giờ": "18:00–18:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t4",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-23",
                "start_min": 18 * 60,
                "end_min": 18 * 60 + 30,
                "duration_min": 30,
                "locked": False,
                "completed": False,
            },
        ],
    }
    prop = apply_schedule_tool_calls(
        [{
            "name": "add_blocked_slot",
            "args": {"date_iso": "2026-12-13", "start_min": 18 * 60, "end_min": 19 * 60, "reason": "Bận tối CN"},
        }],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    assert len(prop["proposed_constraints"]["blockedSlots"]) == 1
    assert prop["proposed_constraints"]["blockedSlots"][0]["date_iso"] == "2026-12-13"
    assert prop["proposed_constraints"]["blockedSlots"][0]["start_min"] == 18 * 60
    assert prop["proposed_constraints"]["blockedSlots"][0]["end_min"] == 19 * 60
    assert [(r["date_iso"], r["Khung giờ"]) for r in prop["proposed_schedule"]] == [
        ("2026-12-11", "12:00–13:30"),
        ("2026-12-13", "19:00–20:30"),
        ("2026-12-13", "20:45–21:45"),
        ("2026-12-23", "18:00–18:30"),
    ]
    assert prop["human_changes"] == ["Nghỉ tối CN 13/12 (18:00–19:00)"]


def test_pin_session_shifts_local_overlap_without_reshuffling_other_days():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "24/12", "6"]],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": [],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "12:00–13:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 12 * 60,
                "end_min": 13 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "19:00–20:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn1",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 19 * 60,
                "end_min": 20 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "20:45–21:45",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn2",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 20 * 60 + 45,
                "end_min": 21 * 60 + 45,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "T4 23/12",
                "Khung giờ": "18:00–18:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t4",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-23",
                "start_min": 18 * 60,
                "end_min": 18 * 60 + 30,
                "duration_min": 30,
                "locked": False,
                "completed": False,
            },
        ],
    }
    prop = apply_schedule_tool_calls(
        [
            {
                "name": "add_blocked_slot",
                "args": {"date_iso": "2026-12-13", "start_min": 18 * 60, "end_min": 19 * 60},
            },
            {
                "name": "pin_session",
                "args": {
                    "task_index": 0,
                    "date_iso": "2026-12-13",
                    "start_min": 19 * 60 + 45,
                    "duration_min": 90,
                },
            },
        ],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    sched_slots = [(r["date_iso"], r["Khung giờ"], bool(r.get("locked"))) for r in prop["proposed_schedule"]]
    assert sched_slots == [
        ("2026-12-11", "12:00–13:30", False),
        ("2026-12-13", "19:45–21:15", True),
        ("2026-12-13", "21:30–22:30", False),
        ("2026-12-23", "18:00–18:30", False),
    ]
    assert "Nghỉ tối CN 13/12 (18:00–19:00)" in prop["human_changes"]
    assert any("19:00–20:30" in h and "19:45–21:15" in h for h in prop["human_changes"])
    assert any("20:45–21:45" in h and "21:30–22:30" in h for h in prop["human_changes"])
    assert not any("11/12" in h or "23/12" in h for h in prop["human_changes"])


def test_pin_session_recovers_from_mismatched_source_id_and_blocked_first_session():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "24/12", "6"]],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": [],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "12:00–13:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 12 * 60,
                "end_min": 13 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "18:00–19:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn1",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 18 * 60,
                "end_min": 19 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "19:45–20:45",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn2",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 19 * 60 + 45,
                "end_min": 20 * 60 + 45,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
        ],
    }
    prompt_txt = backend._build_schedule_tool_prompt_block(ctx, now=now)
    assert "bắt đầu học ca đầu từ X giờ" in prompt_txt

    prop = apply_schedule_tool_calls(
        [
            {
                "name": "add_blocked_slot",
                "args": {"date_iso": "2026-12-13", "start_min": 18 * 60, "end_min": 19 * 60},
            },
            {
                "name": "pin_session",
                "args": {
                    "task_index": 0,
                    "date_iso": "2026-12-13",
                    "start_min": 19 * 60 + 45,
                    "duration_min": 90,
                    "source_session_id": "s_cn2",
                },
            },
        ],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    sched_slots = [(r["date_iso"], r["Khung giờ"], bool(r.get("locked"))) for r in prop["proposed_schedule"]]
    assert sched_slots == [
        ("2026-12-11", "12:00–13:30", False),
        ("2026-12-13", "19:45–21:15", True),
        ("2026-12-13", "21:30–22:30", False),
    ]


def test_hhmm_start_end_time_multi_tool_blocked_and_two_sessions():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "24/12", "6"]],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": [],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "18:00–19:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn1",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 18 * 60,
                "end_min": 19 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "CN 13/12",
                "Khung giờ": "19:45–20:45",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_cn2",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-13",
                "start_min": 19 * 60 + 45,
                "end_min": 20 * 60 + 45,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
        ],
    }

    # Truyền start_time/end_time dạng HH:MM cho cả 3 lệnh cùng lượt (ưu tiên start_time nếu start_min bị AI tính nhầm)
    prop = apply_schedule_tool_calls(
        [
            {
                "name": "add_blocked_slot",
                "args": {"date_iso": "2026-12-13", "start_time": "20:00", "end_time": "21:00", "start_min": 1080, "end_min": 1140},
            },
            {
                "name": "pin_session",
                "args": {"task_index": 0, "date_iso": "2026-12-13", "start_time": "18:30", "duration_min": 60},
            },
            {
                "name": "pin_session",
                "args": {"task_index": 0, "date_iso": "2026-12-13", "start_time": "21:30", "duration_min": 120},
            },
        ],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    assert prop["proposed_constraints"]["blockedSlots"][0]["start_min"] == 20 * 60
    assert prop["proposed_constraints"]["blockedSlots"][0]["end_min"] == 21 * 60
    cn_slots = [
        (r["Khung giờ"], bool(r.get("locked")))
        for r in prop["proposed_schedule"]
        if r.get("date_iso") == "2026-12-13"
    ]
    assert ("18:30–19:30", True) in cn_slots
    assert ("21:30–23:30", True) in cn_slots

    # Hỗ trợ end_time="24:00" (1440) trong add_blocked_slot
    late_blk = apply_schedule_tool_calls(
        [{"name": "add_blocked_slot", "args": {"date_iso": "2026-12-14", "start_time": "17:00", "end_time": "24:00"}}],
        ctx,
        now=now,
    )
    assert late_blk["can_apply"] is True
    assert late_blk["proposed_constraints"]["blockedSlots"][0]["start_min"] == 17 * 60
    assert late_blk["proposed_constraints"]["blockedSlots"][0]["end_min"] == 1440


def test_add_study_session_auto_picks_highest_priority_task_when_unspecified():
    now = datetime(2026, 12, 10, 8, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [
            ["Bài tập lớn Giải tích", "Giải tích 1", "14/12", "4"],
            ["Ôn tập CTDL", "CTDL", "12/12", "3"],
        ],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": ["CTDL"],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "completed_tasks": {},
        "current_schedule": [],
    }

    # 1) Bỏ trống title -> tự chọn "Ôn tập CTDL" (task_index=1) và không tạo dòng bài tập mới
    prop1 = apply_schedule_tool_calls(
        [{
            "name": "add_study_session",
            "args": {"date_iso": "2026-12-10", "start_time": "19:00", "duration_min": 60},
        }],
        ctx,
        now=now,
    )
    assert prop1["can_apply"] is True
    assert prop1["conflicts"] == []
    assert len(prop1["proposed_deadlines"]) == 2
    assert prop1["proposed_schedule"][0]["task_index"] == 1
    assert prop1["proposed_schedule"][0]["task_title"] == "Ôn tập CTDL"

    # 2) AI truyền tên chung chung "Tự học" nhưng bài ưu tiên đã hoàn thành -> nhảy sang bài chưa xong (task_index=0)
    ctx_done = copy.deepcopy(ctx)
    ctx_done["completed_tasks"] = {
        "ôn tập ctdl||ctdl": {"completedAt": 1733760000000, "title": "Ôn tập CTDL", "subject": "CTDL"}
    }
    prop2 = apply_schedule_tool_calls(
        [{
            "name": "add_study_session",
            "args": {"title": "Tự học", "date_iso": "2026-12-10", "start_time": "19:00", "duration_min": 60},
        }],
        ctx_done,
        now=now,
    )
    assert prop2["can_apply"] is True
    assert len(prop2["proposed_deadlines"]) == 2
    assert prop2["proposed_schedule"][0]["task_index"] == 0
    assert prop2["proposed_schedule"][0]["task_title"] == "Bài tập lớn Giải tích"

    # 3) Danh sách bài tập trống mà không truyền title -> báo lỗi xung đột rõ ràng
    ctx_empty = copy.deepcopy(ctx)
    ctx_empty["deadlines"] = []
    prop3 = apply_schedule_tool_calls(
        [{
            "name": "add_study_session",
            "args": {"date_iso": "2026-12-10", "start_time": "19:00", "duration_min": 60},
        }],
        ctx_empty,
        now=now,
    )
    assert prop3["can_apply"] is False
    assert any("tên bài tập" in c.lower() for c in prop3["conflicts"])


def test_multi_pin_reschedule_discards_ghost_local_shifts_and_pairs_same_day_first():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "24/12", "3"]],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": [],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "18:00–19:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6_a",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 18 * 60,
                "end_min": 19 * 60 + 30,
                "duration_min": 90,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "19:45–20:45",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6_b",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 19 * 60 + 45,
                "end_min": 20 * 60 + 45,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "T4 23/12",
                "Khung giờ": "18:00–18:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t4",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-23",
                "start_min": 18 * 60,
                "end_min": 18 * 60 + 30,
                "duration_min": 30,
                "locked": False,
                "completed": False,
            },
        ],
    }

    prop = apply_schedule_tool_calls(
        [
            {
                "name": "add_blocked_slot",
                "args": {"date_iso": "2026-12-11", "start_time": "20:00", "end_time": "21:00"},
            },
            {
                "name": "pin_session",
                "args": {"task_index": 0, "date_iso": "2026-12-11", "start_time": "18:30", "duration_min": 60},
            },
            {
                "name": "pin_session",
                "args": {"task_index": 0, "date_iso": "2026-12-11", "start_time": "21:30", "duration_min": 120},
            },
        ],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    assert not any("21:00–22:30" in r.get("Khung giờ", "") for r in prop["proposed_schedule"])
    assert not any("21:00–22:30" in h for h in prop["human_changes"])
    assert "Nghỉ tối T6 11/12 (20:00–21:00)" in prop["human_changes"]
    assert any("19:45–20:45" in h and "18:30–19:30" in h for h in prop["human_changes"])
    assert any("18:00–19:30" in h and "21:30–23:30" in h for h in prop["human_changes"])
    assert "Bỏ Bài tập lớn Lập trình vào tối T4 23/12 (18:00–18:30)" in prop["human_changes"]
    assert not any("tối T4 23/12" in h and "sang tối T6 11/12" in h for h in prop["human_changes"])


def test_resize_session_shifts_local_overlap_respecting_break_without_reshuffling_other_days():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    ctx = {
        "timetable": [],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "24/12", "4"]],
        "hours_per_day": 4.0,
        "break_minutes": 15,
        "preferred_slots": ["Tối"],
        "subject_priority": [],
        "locked_sessions": [],
        "blocked_slots": [],
        "completed_sessions": [],
        "current_schedule": [
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "18:00–19:00",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6_1",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 18 * 60,
                "end_min": 19 * 60,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "T6 11/12",
                "Khung giờ": "19:15–20:15",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t6_2",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-11",
                "start_min": 19 * 60 + 15,
                "end_min": 20 * 60 + 15,
                "duration_min": 60,
                "locked": False,
                "completed": False,
            },
            {
                "Ngày": "T4 23/12",
                "Khung giờ": "18:00–18:30",
                "Nội dung": "Bài tập lớn Lập trình (Lập trình căn bản)",
                "session_id": "s_t4",
                "task_index": 0,
                "task_title": "Bài tập lớn Lập trình",
                "subject": "Lập trình căn bản",
                "date_iso": "2026-12-23",
                "start_min": 18 * 60,
                "end_min": 18 * 60 + 30,
                "duration_min": 30,
                "locked": False,
                "completed": False,
            },
        ],
    }

    # Trường hợp 1: Kéo dài 18:00–19:00 -> 90p (18:00–19:30) đụng vào 19:15–20:15 -> đẩy thành 19:45–20:45 (đủ 15p nghỉ), T4 giữ nguyên
    prop = apply_schedule_tool_calls(
        [{"name": "resize_session", "args": {"session_id": "s_t6_1", "duration_min": 90}}],
        ctx,
        now=now,
    )
    assert prop["can_apply"] is True
    assert prop["conflicts"] == []
    assert [(r["date_iso"], r["Khung giờ"], bool(r.get("locked"))) for r in prop["proposed_schedule"]] == [
        ("2026-12-11", "18:00–19:30", True),
        ("2026-12-11", "19:45–20:45", False),
        ("2026-12-23", "18:00–18:30", False),
    ]

    # Trường hợp 2: Chạm sát mép (0 phút nghỉ) giữa 18:00–19:30 và 19:30–20:30 -> đẩy thành 19:45–20:45
    ctx_touch = copy.deepcopy(ctx)
    ctx_touch["current_schedule"][1].update({
        "Khung giờ": "19:30–20:30",
        "start_min": 19 * 60 + 30,
        "end_min": 20 * 60 + 30,
    })
    prop_touch = apply_schedule_tool_calls(
        [{"name": "resize_session", "args": {"session_id": "s_t6_1", "duration_min": 90}}],
        ctx_touch,
        now=now,
    )
    assert prop_touch["can_apply"] is True
    assert [(r["date_iso"], r["Khung giờ"]) for r in prop_touch["proposed_schedule"]] == [
        ("2026-12-11", "18:00–19:30"),
        ("2026-12-11", "19:45–20:45"),
        ("2026-12-23", "18:00–18:30"),
    ]


def test_prompt_prioritizes_upcoming_sessions_over_past_completed_sessions():
    now = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    past_items = [
        {
            "session_id": f"s_past_{i}",
            "task_index": 0,
            "date_iso": f"2026-11-{i + 1:02d}",
            "Khung giờ": "19:00–20:00",
            "Nội dung": "Bài cũ",
            "locked": False,
            "completed": True,
        }
        for i in range(30)
    ]
    ctx = {
        "preferred_slots": ["Tối"],
        "deadlines": [["Bài tập lớn Lập trình", "Lập trình căn bản", "14/12", "4"]],
        "blocked_slots": [],
        "current_schedule": past_items + [
            {
                "session_id": "s_future_cn",
                "task_index": 0,
                "date_iso": "2026-12-13",
                "Khung giờ": "19:00–20:30",
                "Nội dung": "Bài tập lớn Lập trình",
                "locked": False,
                "completed": False,
            }
        ],
    }
    prompt = backend._build_schedule_tool_prompt_block(ctx, now=now)
    assert "s_future_cn" in prompt
    assert "s_past_0" not in prompt


def test_pin_session_allows_180_min_and_moves_locked_session_without_source_id():
    now = datetime(2026, 12, 7, 8, 0, tzinfo=TZ)
    ctx = _sample_schedule_ctx()

    # 1) Cho phép ghim 180 phút (3 tiếng)
    p180 = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-08", "start_time": "18:30", "duration_min": 180}}],
        ctx,
        now=now,
    )
    assert p180["can_apply"] is True
    assert p180["conflicts"] == []
    assert p180["proposed_constraints"]["lockedSessions"][0]["duration_min"] == 180

    # 2) Bài 2h đã ghim hết 120p ở T3; AI dời sang T4 mà không truyền source_session_id -> tự nhận diện & thay thế
    ctx_move = copy.deepcopy(ctx)
    ctx_move["deadlines"][0][3] = "2"
    old_lk = {
        "session_id": "s_locked_t3",
        "task_index": 0,
        "task_title": "Bài tập lớn Giải tích",
        "subject": "Giải tích 1",
        "date_iso": "2026-12-08",
        "start_min": 19 * 60,
        "end_min": 21 * 60,
        "duration_min": 120,
        "locked": True,
    }
    ctx_move["locked_sessions"] = [dict(old_lk)]
    ctx_move["current_schedule"] = [dict(old_lk, **{"Ngày": "T3 08/12", "Khung giờ": "19:00–21:00", "Nội dung": "Bài tập lớn Giải tích (Giải tích 1)", "completed": False})]

    moved = apply_schedule_tool_calls(
        [{"name": "pin_session", "args": {"task_index": 0, "date_iso": "2026-12-09", "start_time": "18:30", "duration_min": 120}}],
        ctx_move,
        now=now,
    )
    assert moved["can_apply"] is True
    assert moved["conflicts"] == []
    assert len(moved["proposed_constraints"]["lockedSessions"]) == 1
    assert moved["proposed_constraints"]["lockedSessions"][0]["date_iso"] == "2026-12-09"
    assert moved["proposed_schedule"][0]["date_iso"] == "2026-12-09"
    assert moved["proposed_schedule"][0]["Khung giờ"] == "18:30–20:30"


def test_api_table_extract_timetable_normalizes_days_and_times(monkeypatch):
    def fake_gemini(system_prompt, messages, **kwargs):
        assert kwargs.get("json_mode") is True
        assert kwargs.get("response_schema") == backend._TABLE_TIMETABLE_SCHEMA
        return json.dumps({
            "rows": [
                {"title": "Mạng máy tính", "day": "Thứ 2", "start": "7h30", "end": "9h45", "room": "C204"},
                {"title": "Họp CLB", "day": "Chủ nhật", "start": "19:00", "end": "21:00", "room": ""},
                {"title": "   ", "day": "3", "start": "08:00", "end": "09:00", "room": ""},
            ]
        })

    monkeypatch.setattr(backend, "call_gemini", fake_gemini)
    res = api_table_extract(TableExtractPayload(target="timetable", text="Sáng thứ 2 học Mạng máy tính 7h30-9h45 phòng C204"))
    assert res["ok"] is True
    assert res["rows"] == [
        ["Mạng máy tính", "2", "07:30", "09:45", "C204"],
        ["Họp CLB", "CN", "19:00", "21:00", ""],
    ]


def test_api_table_extract_deadlines_with_image_forwarding(monkeypatch):
    captured = {}

    def fake_gemini(system_prompt, messages, **kwargs):
        captured["image_parts"] = kwargs.get("image_parts")
        assert kwargs.get("response_schema") == backend._TABLE_DEADLINES_SCHEMA
        return json.dumps({
            "rows": [
                {"title": "Báo cáo tuần", "subject": "Công việc", "due": "2026-12-18", "hours": 3.7},
                {"title": "Ôn tập Chương 3", "subject": "", "due": "19/12", "hours": 2},
            ]
        })

    monkeypatch.setattr(backend, "call_gemini", fake_gemini)
    valid_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    res = api_table_extract(TableExtractPayload(
        target="deadlines",
        text="",
        image_base64=valid_b64,
        image_mime="image/png",
    ))
    assert res["ok"] is True
    assert captured["image_parts"] == [{"mimeType": "image/png", "data": valid_b64}]
    assert res["rows"] == [
        ["Báo cáo tuần", "Công việc", "18/12", "3.5"],
        ["Ôn tập Chương 3", "", "19/12", "2"],
    ]


def test_api_table_extract_rejects_empty_input():
    res = api_table_extract(TableExtractPayload(target="timetable", text="   "))
    assert res["ok"] is False
    assert "dán văn bản hoặc chọn ảnh" in res["error"].lower()


def test_parse_weekdays_range_list_and_strict_rejection():
    pw = backend.parse_weekdays
    assert pw("2-5") == [0, 1, 2, 3]
    assert pw("2, 4, 6") == [0, 2, 4]
    assert pw("2-5, CN") == [0, 1, 2, 3, 6]
    assert pw("6-CN") == [4, 5, 6]
    assert pw("T2 - Thứ 4") == [0, 1, 2]
    assert pw("Chủ nhật") == [6]

    # Chặn các thứ ngoài 2–7 / CN hoặc dải ngược
    for bad in ("", "1", "8", "5-2", "2-8", "2, 9", "abc", "2,"):
        assert pw(bad) == [], f"Should reject invalid weekday spec: {bad!r}"


def test_build_schedule_respects_multi_weekday_range_and_list():
    now = datetime(2026, 12, 7, 7, 0, tzinfo=TZ)  # Thứ 2 07/12/2026
    tt_df = backend.to_df(
        [
            ["Học sáng", "2-5", "08:00", "12:00", "A1"],
            ["Họp tối", "2, 5", "18:00", "22:30", "Online"],
        ],
        ["Môn học", "Thứ", "Bắt đầu", "Kết thúc", "Phòng"],
        50,
    )
    dl_df = backend.to_df(
        [["Ôn tập Mạng", "Mạng máy tính", "12/12", "6"]],
        ["Nội dung", "Môn học", "Hạn", "Giờ"],
        50,
    )
    sched, warnings = backend.build_schedule(
        tt_df,
        dl_df,
        hours_per_day=4.0,
        preferred="Sáng",
        preferred_slots=["Sáng", "Tối"],
        now=now,
    )
    assert warnings == []
    assert len(sched) > 0
    for _, s in sched.iterrows():
        d_wd = datetime.strptime(s["date_iso"], "%Y-%m-%d").weekday()
        s_min, e_min = s["start_min"], s["end_min"]
        if d_wd in (0, 1, 2, 3):  # T2–T5 bị chặn 08:00–12:00 (+15p đệm)
            assert not (s_min < 12 * 60 + 15 and 8 * 60 - 15 < e_min)
        if d_wd in (0, 3):  # T2 & T5 bị chặn 18:00–22:30 (+15p đệm)
            assert not (s_min < 22 * 60 + 45 and 18 * 60 - 15 < e_min)


def test_parse_tool_time_min_vietnamese_formats_e2():
    assert backend._parse_tool_time_min({"start_time": "7h30p"}) == 450
    assert backend._parse_tool_time_min({"start_time": "19 giờ 30"}) == 1170
    assert backend._parse_tool_time_min({"start_time": "20.30"}) == 1230
    assert backend._parse_tool_time_min({"start_time": "7r"}) == 450
    assert backend._parse_tool_time_min({"end_time": "24:00"}, time_key="end_time", allow_24=True) == 1440


def test_parse_tool_time_min_rejects_out_of_range_e2():
    for bad in ("25:99", "19 giờ 75", "7h90p", "24r", "24.30"):
        assert backend._parse_tool_time_min({"start_time": bad}) is None


def test_schedule_intent_avoids_cs_false_positives_e5():
    academic_queries = [
        "Giải thích thuật toán sắp xếp nhanh QuickSort giúp mình",
        "Phân biệt chia để trị và quy hoạch động như thế nào?",
        "Hàng đợi ưu tiên (Priority Queue) hoạt động thế nào?",
        "Cách hoán đổi 2 biến không dùng biến tạm trong C++ là sao?",
        "Thuật toán hoàn thành trong thời gian đa thức nghĩa là gì?",
    ]
    for q in academic_queries:
        assert backend._looks_like_schedule_request(q) is False, f"False positive schedule intent: {q}"


def test_schedule_intent_keeps_real_schedule_commands_e5():
    real_commands = [
        "Sắp xếp lại lịch học tuần này giúp mình",
        "Tách buổi tối nay thành 2 ca ngắn hơn",
        "Hoán đổi buổi T3 với buổi T4",
        "Ưu tiên buổi Sáng thay cho buổi Tối",
        "Đánh dấu hoàn thành buổi học tối nay",
    ]
    for cmd in real_commands:
        assert backend._looks_like_schedule_request(cmd) is True, f"Missed schedule intent: {cmd}"








