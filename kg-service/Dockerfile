FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /usr/local/bin/uv

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1

COPY pyproject.toml uv.lock README.md ./
RUN uv sync --frozen --no-dev --no-install-project

COPY src ./src
COPY data ./data
RUN uv sync --frozen --no-dev

EXPOSE 8200
# Một worker: bản chụp đồ thị giữ trong RAM của tiến trình.
# Nạp dữ liệu: docker exec <container> uv run --no-sync kg-seed
CMD ["uv", "run", "--no-sync", "uvicorn", "kg_service.app:app", "--host", "0.0.0.0", "--port", "8200", "--workers", "1"]
