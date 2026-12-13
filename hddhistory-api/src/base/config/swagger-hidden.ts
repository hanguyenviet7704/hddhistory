import { OpenAPIObject } from '@nestjs/swagger';

/**
 * Nhóm API ẩn khỏi trang /swagger (và file spec / Postman sinh từ document).
 * Chỉ ẩn tài liệu: route vẫn chạy nguyên để các bản app cũ không bị hỏng.
 * Muốn hiện lại một nhóm, xoá tên nhóm khỏi danh sách.
 */
const HIDDEN_TAGS = new Set([
  // Thanh toán / paywall / phân phối
  'PAYMENT-PURCHASES',
  'PAYMENT-SUBSCRIPTIONS',
  'PAYMENT-VOUCHERS',
  'PAYMENT-PRODUCT-PRICES',
  'PAYMENT-PRODUCTS',
  'PAYMENT-WEBHOOKS',
  'PURCHASE-AFFILIATE',
  'PAYWALL-CONFIG',
  'DOWNLOAD-LINKS',
  // Phiên bản, A/B, bộ sưu tập, roleplay, output, phân khúc, onboarding
  'COURSE-VERSIONS',
  'COURSE-VERSION-ANALYTICS',
  'COURSE-CONTENT-EXPERIMENTS',
  'COURSE-COLLECTIONS',
  'COURSES-ROLEPLAY-COLORS',
  'COURSES-OUTPUT-PRACTICE-CONVERSATIONS',
  'COURSES-OUTPUT-PRACTICE-MESSAGES',
  'SEGMENT',
  'ONBOARDING-TAXONOMY',
  'ONBOARDING-ANSWERS',
  // Cộng đồng, thông báo, giọng đọc, coach, phân tích, tài nguyên phụ
  'COMMUNITY-CHAT',
  'COMMUNITY-COMMENTS',
  'COMMUNITY-TOPICS',
  'NOTIFICATIONS',
  'VOICEOVER',
  'COACH',
  'COACH-ADMIN',
  'ANALYTICS',
  'ANALYTICS DASHBOARD',
  'COURSES-AVATARS',
  'COURSES-ICONS',
  'COURSES-GENERATED-QUESTIONS',
  'REANCHOR-REASONS',
  'COURSE-CONTENT-TRANSFERS',
  // Tính năng đã bỏ ở admin/app (đợt 2)
  'HOME-BANNER',
  'HOME-POPUP',
  'ONBOARDINGS',
  'ONBOARDING-CONFIG',
  'COURSES-FEEDBACK',
  'COURSES-IN-APP-SURVEY',
  'COURSES-REPORTS',
  'COURSES-USER-VIDEO-LESSON-ACTIVITY',
  'DEEPLINK',
  'KEYPOINT-ACCESS',
]);

const isHidden = (tag: string) => HIDDEN_TAGS.has(tag) || tag.includes('HABIT');

/** Bỏ các thao tác thuộc nhóm ẩn khỏi document, trả về số thao tác đã ẩn. */
export function hideUnusedTags(document: OpenAPIObject): number {
  let hidden = 0;
  for (const [path, methods] of Object.entries(document.paths)) {
    for (const [method, op] of Object.entries(methods as Record<string, any>)) {
      const tag = op?.tags?.[0];
      if (tag && isHidden(tag)) {
        delete (methods as Record<string, any>)[method];
        hidden++;
      }
    }
    if (Object.keys(methods as object).length === 0) delete document.paths[path];
  }
  if (document.tags) document.tags = document.tags.filter(t => !isHidden(t.name));
  return hidden;
}
