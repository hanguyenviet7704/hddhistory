import Image from 'next/image';

import { getEras, type Era } from '@/lib/eras';

/**
 * Khung chung của các trang ngoài phiên đăng nhập (đăng nhập, đăng ký, quên mật
 * khẩu). Màn rộng: hai cột — form bên trái, ảnh các thời kỳ bên phải. Màn hẹp
 * chỉ còn form. Không lấy được thời kỳ (API cần phiên, hoặc đang hỏng) thì cột
 * ảnh lùi về một dải màu thương hiệu.
 */
export async function AuthShell({
  subtitle = 'Học lịch sử Việt Nam theo đồ thị tri thức',
  children,
}: {
  subtitle?: string;
  children: React.ReactNode;
}) {
  const eras = await getEras().catch(() => [] as Era[]);
  const pictured = eras.filter((era) => era.image).slice(0, 3);

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col justify-center px-5 py-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center text-center">
            <Image
              src="/logo-trong-dong.svg"
              alt=""
              width={88}
              height={88}
              priority
            />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-brand-900">
              HDD<span className="text-brand">history</span>
            </h1>
            <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>

      <aside
        aria-hidden
        className="relative hidden overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-900 lg:block"
      >
        {pictured.length ? (
          <div className="mx-auto flex h-full max-w-lg flex-col justify-center gap-3 p-10 pb-40">
            {pictured.map((era) => (
              // Ảnh bìa thời kỳ từ CDN của API — <img> thường.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={era.id}
                src={era.image ?? ''}
                alt=""
                className="aspect-[16/6] w-full rounded-xl object-cover shadow-lg"
              />
            ))}
          </div>
        ) : null}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-brand-900/90 to-transparent p-8 pt-24">
          <p className="text-xs font-semibold tracking-wide text-brand-200 uppercase">
            {eras.length ? `${eras.length} thời kỳ` : 'Lịch sử Việt Nam'}
          </p>
          <p className="mt-1 text-2xl font-bold text-white">
            Từ Hồng Bàng đến hôm nay, theo dòng thời gian
          </p>
        </div>
      </aside>
    </div>
  );
}
