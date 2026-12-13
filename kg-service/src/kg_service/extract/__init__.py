"""Trích thực thể và quan hệ từ một đoạn văn bằng LLM, CHỈ ĐỀ XUẤT: không ghi đồ thị.

LLM trả bộ ba kèm câu trích nguyên văn; mã kiểm tra (không dùng LLM) loại những
gì không có trong đoạn văn, rồi đối chiếu với đồ thị để gắn nhãn trùng. Người
duyệt xong mới ghi bằng `GraphEditor`. Điểm vào: `kg_service.extract.api`.
"""
