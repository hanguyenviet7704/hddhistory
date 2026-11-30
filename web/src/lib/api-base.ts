/**
 * Địa chỉ hddhistory-api, dùng chung cho `api.ts`, `google-auth-actions.ts`
 * và `proxy.ts`. Không nhập `server-only` để proxy dùng được.
 * Mặc định cổng 4000 — nơi API chạy ở máy cá nhân (`npm run start:dev`).
 */
export const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:4000';
