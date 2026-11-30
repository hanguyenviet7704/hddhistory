part of '../constants.dart';

/// Build-time feature toggles — one const per surface we can switch off
/// without ripping its code out.
///
/// Achievements (badges): hidden app-wide per product call (2026-08-07). This
/// single const gates every visible achievements surface:
/// - the Profile "Thành tích" section (header + badge summary card) — the sole
///   entry into [AchievementsFullPage], so the full list, detail sheet, and
///   the roadmap's "back to achievements" return path all become unreachable
///   with it;
/// - the course-badge celebration ([BadgeProgressRoute]) at the moment a
///   course's badge completes — with badges hidden, celebrating one would show
///   a thing the app pretends not to have. Completion routes to the roadmap
///   like every other keypoint.
///
/// The Learning Progress section, streak stats and minutes on Profile are NOT
/// achievements and stay.
const bool kAchievementsEnabled = false;

/// Payments / paywall: the app no longer sells anything (2026-11-29). With
/// this false every user is treated as premium (`UserEntity.isPremium`), so
/// every premium gate opens and every "upgrade" surface hides itself; the
/// paywall and manage-subscription routes become no-ops / redirect home, and
/// the restore-purchase row in Settings is hidden. The IAP package stays.
/// Server-side quotas are opened by the API's `PAYMENTS_DISABLED` flag.
const bool kPaymentsEnabled = false;
