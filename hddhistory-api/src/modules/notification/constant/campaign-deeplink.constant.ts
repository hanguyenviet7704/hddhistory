import { NotificationDeeplink } from '../notification.enum';

/**
 * `noti_type` mà app gắn vào event `noti_tap` khi người dùng chạm một campaign
 * gửi thủ công.
 *
 * Campaign không thuộc `NotificationType` nào — nó không có lịch, không có điều
 * kiện — nên không hiện trên các card "Theo dõi gửi", vốn chỉ đọc các loại có
 * lịch. Vẫn phải có một giá trị: app CHỈ bắn `noti_tap` khi payload có `type`
 * (xem `_handleScheduledNotificationTap` bên hddhistory-flutter), nên thiếu nó là mất
 * trắng số click của mọi campaign.
 */
export const CAMPAIGN_NOTI_TYPE = 'campaign';

/** Đích mà một campaign gửi thủ công được phép trỏ tới. */
export const CAMPAIGN_DEEPLINK_KEYS: string[] = Object.values(
  NotificationDeeplink,
);
