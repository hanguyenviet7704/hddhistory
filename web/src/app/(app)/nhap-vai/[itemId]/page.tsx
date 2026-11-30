import Link from 'next/link';

import { PageHeader } from '@/components/page-header';
import { RoleplayView } from '@/components/practice/roleplay-view';
import { Notice } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { text } from '@/lib/content';
import { getRoleplay } from '@/lib/roleplay';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export default async function RoleplayPage({
  params,
  searchParams,
}: {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<{ bai?: string }>;
}) {
  const { itemId } = await params;
  const { bai } = await searchParams;
  // getRoleplay trả null khi không có (404) và ném khi API hỏng: lỗi đó
  // hiện thành lời nhắn ngay tại trang, không làm sập thành trang 500.
  let failed = false;
  const roleplay = ID.test(itemId)
    ? await getRoleplay(itemId, bai && ID.test(bai) ? bai : undefined).catch(() => {
        failed = true;
        return null;
      })
    : null;

  const back = roleplay?.courseId ? (
    <Link href={`/khoa-hoc/${encodeURIComponent(roleplay.courseId)}`} className="hover:underline">
      ← Lộ trình khoá học
    </Link>
  ) : (
    'Nhập vai'
  );

  return (
    <article className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={back}
        title={roleplay ? text(roleplay.title) || 'Tình huống' : 'Nhập vai'}
        description={roleplay ? text(roleplay.description) || undefined : undefined}
      />
      {roleplay ? (
        <RoleplayView roleplay={roleplay} />
      ) : failed ? (
        <Notice>Không tải được tình huống lúc này. Bạn thử tải lại trang sau ít phút.</Notice>
      ) : (
        <Notice>Hiện chưa thể mở tình huống nhập vai này.</Notice>
      )}
    </article>
  );
}
