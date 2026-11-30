import { redirect } from 'next/navigation';

/** Coach nay là nút nổi trên mọi trang; địa chỉ cũ mở thẳng khung trò chuyện. */
export default function CoachPage() {
  redirect('/?coach=1');
}
