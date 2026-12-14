import { redirect } from 'next/navigation';

/** Tra cứu thực thể đã chuyển sang trang quản trị; link cũ về trang chủ. */
export default function LookupMovedPage() {
  redirect('/');
}
