"""Gọi Gemini bằng thư viện chuẩn (không thêm phụ thuộc). Khoá lấy từ GEMINI_API_KEY."""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from typing import Protocol

DEFAULT_MODEL = "gemini-flash-lite-latest"
RETRIES = 4
RETRY_STATUS = frozenset({429, 500, 502, 503, 504})


class LlmError(Exception):
    pass


class JsonLlm(Protocol):
    def generate_json(self, system: str, user: str) -> str: ...


class GeminiClient:
    def __init__(self, api_key: str | None = None, model: str | None = None, timeout: float = 60.0) -> None:
        self.api_key = api_key or os.environ.get("GEMINI_API_KEY", "")
        self.model = model or os.environ.get("GEMINI_MODEL") or DEFAULT_MODEL
        self.timeout = timeout
        if not self.api_key:
            raise LlmError("Chưa đặt GEMINI_API_KEY")

    def generate_json(self, system: str, user: str) -> str:
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {"temperature": 0, "responseMimeType": "application/json"},
        }
        request = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent",
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key},
        )
        last = "lỗi không rõ"
        for attempt in range(RETRIES):
            try:
                with urllib.request.urlopen(request, timeout=self.timeout) as res:  # noqa: S310 (URL cố định)
                    data = json.load(res)
                return data["candidates"][0]["content"]["parts"][0]["text"]
            except urllib.error.HTTPError as exc:
                last = f"HTTP {exc.code}"
                if exc.code not in RETRY_STATUS:
                    break
            except (urllib.error.URLError, TimeoutError) as exc:
                last = type(exc).__name__
            except (KeyError, IndexError, json.JSONDecodeError):
                last = "phản hồi không đọc được"
                break
            if attempt + 1 < RETRIES:
                time.sleep(2**attempt)
        raise LlmError(f"Gọi Gemini lỗi: {last}")


class LazyGemini:
    """Chỉ tạo `GeminiClient` (kiểm khoá) khi thật sự gọi, để đầu vào sai báo 400 trước."""

    def generate_json(self, system: str, user: str) -> str:
        return GeminiClient().generate_json(system, user)
