import datetime
import importlib.util
import json
import logging
import sys
import types


def _ensure_stub_deps():
    """Nạp stub nhẹ khi môi trường cục bộ chưa cài đủ thư viện trong requirements.txt."""
    if importlib.util.find_spec("requests") is None:
        req_mod = types.ModuleType("requests")

        class _RequestException(Exception):
            pass

        class _Session:
            def post(self, *a, **kw):
                raise NotImplementedError

        req_mod.RequestException = _RequestException
        req_mod.Session = _Session
        sys.modules["requests"] = req_mod

    if importlib.util.find_spec("pandas") is None:
        sys.modules["pandas"] = types.ModuleType("pandas")

    try:
        import zoneinfo as _zi
        _zi.ZoneInfo("Asia/Ho_Chi_Minh")
    except Exception:
        zi = types.ModuleType("zoneinfo")
        zi.ZoneInfo = lambda key: datetime.timezone(datetime.timedelta(hours=7))
        sys.modules["zoneinfo"] = zi

    if importlib.util.find_spec("fastapi") is None:
        fa = types.ModuleType("fastapi")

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

        fa_conc = types.ModuleType("fastapi.concurrency")
        fa_conc.run_in_threadpool = lambda f, *a, **kw: f(*a, **kw)
        sys.modules["fastapi.concurrency"] = fa_conc

        fa_resp = types.ModuleType("fastapi.responses")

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

    if importlib.util.find_spec("pydantic") is None:
        pyd = types.ModuleType("pydantic")

        class _BaseModel:
            def __init__(self, **kw):
                for k, v in self.__class__.__dict__.items():
                    if not k.startswith("_") and not callable(v):
                        setattr(self, k, v)
                for k, v in kw.items():
                    setattr(self, k, v)

        pyd.BaseModel = _BaseModel
        sys.modules["pydantic"] = pyd


_ensure_stub_deps()

import app as backend
from app import (
    DEFAULT_GEMINI_MODEL,
    MODES,
    LEVELS,
    ChatPayload,
    QuizPayload,
    _RateLimiter,
    _build_gemini_body,
    _client_key,
    _resolve_gemini_model,
    api_chat,
    api_chat_stream,
    api_quiz_generate,
    call_gemini,
    stream_gemini,
)


class _FakeResp:
    def __init__(self, status_code=200, json_data=None, headers=None, lines=None, text=""):
        self.status_code = status_code
        self._json = json_data or {}
        self.headers = headers or {}
        self._lines = list(lines or [])
        self.text = text
        self.encoding = None
        self.closed = False

    def json(self):
        return self._json

    def iter_lines(self, decode_unicode=True):
        for line in self._lines:
            yield line

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.closed = True
        return False


def test_call_gemini_retries_transient_errors_and_logs_usage(monkeypatch, caplog):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    sleeps = []
    monkeypatch.setattr(backend.time, "sleep", lambda s: sleeps.append(s))

    attempts = []

    class _FakeSession:
        def post(self, url, headers=None, json=None, timeout=None):
            attempts.append(timeout)
            if len(attempts) == 1:
                return _FakeResp(status_code=429, headers={"Retry-After": "1"})
            if len(attempts) == 2:
                raise backend.requests.RequestException("temporary timeout")
            return _FakeResp(
                status_code=200,
                json_data={
                    "candidates": [{"content": {"parts": [{"text": "Xin chào!"}]}}],
                    "usageMetadata": {
                        "promptTokenCount": 120,
                        "candidatesTokenCount": 35,
                        "totalTokenCount": 155,
                        "cachedContentTokenCount": 80,
                    },
                },
            )

    monkeypatch.setattr(backend, "_get_http_session", lambda: _FakeSession())
    with caplog.at_level(logging.INFO, logger="socratic_ai"):
        reply = call_gemini("sys", [{"role": "user", "content": "hi"}], kind="chat")

    assert reply == "Xin chào!"
    assert len(attempts) == 3
    assert attempts[0] == (10, 120)
    assert len(sleeps) == 2
    assert sleeps[0] == 1.0
    assert any("prompt_tokens=120" in rec.message and "cached_tokens=80" in rec.message for rec in caplog.records)


def test_call_gemini_does_not_retry_client_4xx(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "bad-key")
    sleeps = []
    monkeypatch.setattr(backend.time, "sleep", lambda s: sleeps.append(s))

    for code in (400, 401):
        calls = []

        class _Session4xx:
            def post(self, *a, **kw):
                calls.append(1)
                return _FakeResp(status_code=code, json_data={"error": {"message": "bad request"}})

        monkeypatch.setattr(backend, "_get_http_session", lambda s=_Session4xx(): s)
        reply = call_gemini("sys", [{"role": "user", "content": "hi"}])
        assert reply.startswith("⚠️")
        assert len(calls) == 1
        assert sleeps == []


def test_stream_gemini_parses_sse_skips_thought_and_closes_socket(monkeypatch, caplog):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    lines = [
        'data: {"candidates": [{"content": {"parts": [{"text": "suy nghĩ nội bộ", "thought": true}, {"text": "Chào "}]}}]}',
        "",
        'data: {"candidates": [{"content": {"parts": [{"text": "bạn sinh viên!"}]}}], "usageMetadata": {"promptTokenCount": 50, "candidatesTokenCount": 12, "totalTokenCount": 62}}',
        "data: [DONE]",
    ]
    created_resps = []

    class _StreamSession:
        def post(self, url, headers=None, json=None, timeout=None, stream=False):
            assert stream is True
            r = _FakeResp(status_code=200, lines=lines)
            created_resps.append(r)
            return r

    monkeypatch.setattr(backend, "_get_http_session", lambda: _StreamSession())
    with caplog.at_level(logging.INFO, logger="socratic_ai"):
        events = list(stream_gemini("sys", [{"role": "user", "content": "hi"}]))

    assert created_resps[0].closed is True
    assert created_resps[0].encoding == "utf-8"
    parsed = [json.loads(e.removeprefix("data:").strip()) for e in events]
    assert parsed == [{"delta": "Chào "}, {"delta": "bạn sinh viên!"}, {"done": True}]
    assert any("kind=chat_stream" in rec.message and "total_tokens=62" in rec.message for rec in caplog.records)

    # Nếu client ngắt kết nối sớm giữa chừng, context manager vẫn phải đóng socket sạch sẽ
    created_resps.clear()
    gen = stream_gemini("sys", [{"role": "user", "content": "hi"}])
    first = next(gen)
    assert "Chào " in first
    gen.close()
    assert created_resps[0].closed is True


def test_stream_gemini_retries_before_first_chunk_only(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(backend.time, "sleep", lambda s: None)

    # 1) Lỗi 503 trước khi có chunk -> retry và thành công ở lần 2
    calls_1 = []

    class _RetryStreamSession:
        def post(self, *a, **kw):
            calls_1.append(1)
            if len(calls_1) == 1:
                return _FakeResp(status_code=503, json_data={"error": {"message": "busy"}})
            return _FakeResp(
                status_code=200,
                lines=['data: {"candidates": [{"content": {"parts": [{"text": "OK"}]}}]}'],
            )

    monkeypatch.setattr(backend, "_get_http_session", lambda: _RetryStreamSession())
    events = [json.loads(e.removeprefix("data:").strip()) for e in stream_gemini("sys", [{"role": "user", "content": "hi"}])]
    assert len(calls_1) == 2
    assert events == [{"delta": "OK"}, {"done": True}]

    # 2) Lỗi mạng xảy ra SAU khi đã phát chunk đầu -> KHÔNG retry
    calls_2 = []

    class _MidFailResp(_FakeResp):
        def iter_lines(self, decode_unicode=True):
            yield 'data: {"candidates": [{"content": {"parts": [{"text": "Phần 1"}]}}]}'
            raise backend.requests.RequestException("broken pipe")

    class _NoRetryAfterEmitSession:
        def post(self, *a, **kw):
            calls_2.append(1)
            return _MidFailResp(status_code=200)

    monkeypatch.setattr(backend, "_get_http_session", lambda: _NoRetryAfterEmitSession())
    events_2 = [json.loads(e.removeprefix("data:").strip()) for e in stream_gemini("sys", [{"role": "user", "content": "hi"}])]
    assert len(calls_2) == 1
    assert events_2[0] == {"delta": "Phần 1"}
    assert "error" in events_2[1]


def test_rate_limiter_sliding_window_and_memory_cap():
    now = [100.0]
    limiter = _RateLimiter(limit=2, window_sec=60, max_keys=3, clock=lambda: now[0])

    assert limiter.allow("1.1.1.1") == (True, 0)
    now[0] += 10
    assert limiter.allow("1.1.1.1") == (True, 0)
    allowed, wait = limiter.allow("1.1.1.1")
    assert allowed is False
    assert wait == 50

    # Hết cửa sổ 60s tính từ hit đầu tiên (t=100) -> mở lại ở t=160.1
    now[0] = 160.1
    assert limiter.allow("1.1.1.1") == (True, 0)

    # Vượt max_keys=3 vẫn giới hạn số key trong RAM
    for ip in ("2.2.2.2", "3.3.3.3", "4.4.4.4", "5.5.5.5"):
        limiter.allow(ip)
    assert len(limiter._hits) <= 3


def test_client_key_and_endpoints_return_429_when_rate_limited(monkeypatch):
    req_xff = types.SimpleNamespace(
        headers={"x-forwarded-for": "203.0.113.9, 10.0.0.1"},
        client=types.SimpleNamespace(host="127.0.0.1"),
    )
    assert _client_key(req_xff) == "203.0.113.9"

    monkeypatch.setattr(backend, "_CHAT_LIMITER", _RateLimiter(limit=1, window_sec=60))
    monkeypatch.setattr(backend, "_QUIZ_LIMITER", _RateLimiter(limit=1, window_sec=60))
    monkeypatch.setattr(backend, "call_gemini", lambda *a, **kw: "Trả lời mẫu")
    monkeypatch.setattr(backend, "stream_gemini", lambda *a, **kw: iter(['data: {"delta": "Hi"}\n\n', 'data: {"done": true}\n\n']))
    monkeypatch.setattr(
        backend,
        "generate_quiz",
        lambda *a, **kw: ([{"question": "Q", "options": ["1", "2", "3", "4"], "answer_index": 0}], ""),
    )

    chat_req = ChatPayload(
        mode=MODES[0],
        level=LEVELS[1],
        context_text="",
        messages=[{"role": "user", "content": "Hỏi"}],
    )
    # Lần 1 pass, lần 2 từ cùng IP bị 429 cho cả /api/chat và /api/chat/stream
    ok_chat = api_chat(chat_req, request=req_xff)
    assert ok_chat == {"reply": "Trả lời mẫu"}

    limited_chat = api_chat(chat_req, request=req_xff)
    assert limited_chat.status_code == 429
    assert "giây" in limited_chat.content["reply"]
    assert "Retry-After" in limited_chat.headers

    limited_stream = api_chat_stream(chat_req, request=req_xff)
    assert limited_stream.status_code == 429
    assert "giây" in limited_stream.content["detail"]

    # Gọi trực tiếp không truyền request (request=None) vẫn tương thích ngược
    assert api_chat(chat_req) == {"reply": "Trả lời mẫu"}

    quiz_req = QuizPayload(context_text="[Trang 1]\nTài liệu học tập.", topic="", level=2, n=5)
    ok_quiz = api_quiz_generate(quiz_req, request=req_xff)
    assert ok_quiz["ok"] is True

    limited_quiz = api_quiz_generate(quiz_req, request=req_xff)
    assert limited_quiz.status_code == 429
    assert limited_quiz.content["ok"] is False
    assert "giây" in limited_quiz.content["error"]


def test_resolve_gemini_model_default_and_safety_fallback(monkeypatch):
    assert DEFAULT_GEMINI_MODEL == "gemini-3.5-flash-lite"

    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    assert _resolve_gemini_model() == "gemini-3.5-flash-lite"

    monkeypatch.setenv("GEMINI_MODEL", "   ")
    assert _resolve_gemini_model() == "gemini-3.5-flash-lite"

    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")
    assert _resolve_gemini_model() == "gemini-2.5-flash"

    for bad in ("AQ.Abc123Token", "AIzaSyDummyKeyValue", "gemini 3.5", "models/foo?bar"):
        monkeypatch.setenv("GEMINI_MODEL", bad)
        assert _resolve_gemini_model() == "gemini-3.5-flash-lite"

    # Kiểm tra temperature được gửi với gemini-3.5-flash-lite và bỏ qua với gemini-4-*
    monkeypatch.setattr(backend, "GEMINI_MODEL", "gemini-3.5-flash-lite")
    body_35 = _build_gemini_body("sys", [{"role": "user", "content": "hi"}], temperature=0.5)
    assert body_35["generationConfig"]["temperature"] == 0.5

    monkeypatch.setattr(backend, "GEMINI_MODEL", "gemini-4-hydrogen")
    body_4 = _build_gemini_body("sys", [{"role": "user", "content": "hi"}], temperature=0.5)
    assert "generationConfig" not in body_4
