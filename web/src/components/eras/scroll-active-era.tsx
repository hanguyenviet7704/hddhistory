"use client";

import { useEffect, useRef } from "react";

/**
 * Màn hẹp: dải thời kỳ cuộn ngang, mốc đang xem có thể nằm ngoài khung.
 * Cuộn riêng dải (không đụng cuộn dọc của trang) để mốc đó nằm giữa.
 */
export function ScrollActiveEra() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const list = ref.current?.parentElement?.querySelector("ol");
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active) return;
    if (list.scrollWidth <= list.clientWidth) return;
    const item = active.closest("li") ?? active;
    const left =
      item.offsetLeft -
      list.offsetLeft -
      (list.clientWidth - item.clientWidth) / 2;
    list.scrollTo({ left: Math.max(0, left) });
  }, []);

  return <span ref={ref} hidden />;
}
