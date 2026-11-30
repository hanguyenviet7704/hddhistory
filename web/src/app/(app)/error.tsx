'use client';

import { PageHeader } from '@/components/page-header';
import { Notice } from '@/components/section';
import { PAGE, buttonClass } from '@/components/ui-classes';

/**
 * Lưới an toàn cho mọi trang trong khung ứng dụng: API hay dịch vụ ngoài hỏng
 * thì hiện lời nhắn tiếng Việt và nút thử lại, thay vì trang 500 trắng.
 * `retry()` tải lại dữ liệu từ máy chủ rồi dựng lại phần trang lỗi.
 */
export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader title="Chưa tải được trang này" />
      <Notice>
        Máy chủ đang gặp sự cố hoặc kết nối bị gián đoạn. Bạn thử lại sau ít
        phút nhé.
      </Notice>
      <button type="button" onClick={() => retry()} className={`${buttonClass.primary} mt-4`}>
        Thử lại
      </button>
    </div>
  );
}
