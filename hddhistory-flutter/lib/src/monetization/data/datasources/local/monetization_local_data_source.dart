part of '../../../monetization.dart';

/// Local data source for Monetization
///
/// Handles caching of Iap Product data for offline support.
/// Note: For paginated APIs, only the items are cached, not pagination metadata.
/// Pagination info (currentPage, totalPages, etc.) should always come fresh from the API.
abstract class MonetizationLocalDataSource {
  /// Clear all cached data
  Future<void> clearCache();

  /// Epoch ms of the gift schedule's day zero (the first habit adoption).
  /// Null until that event happens — see the spec sheet's gift-popup rules.
  Future<int?> getGiftDayZeroEpochMs();

  Future<void> setGiftDayZeroEpochMs(int epochMs);

  /// Local calendar day (`y-m-d`) the gift popup last showed — the once-per-day
  /// cap for the Days 1–7 window.
  Future<String> getGiftLastShownDay();

  Future<void> setGiftLastShownDay(String day);

  /// Epoch ms the gift popup last showed, at minute resolution — the gap the
  /// `everyOpen` mode enforces between two showings.
  ///
  /// Separate from [getGiftLastShownDay] rather than replacing it: a day key
  /// cannot answer "how long ago", and an epoch alone cannot answer "was that
  /// today" across a device clock change. Both are stamped whenever the popup
  /// goes up, so switching the config's mode either way finds a mark it can
  /// read.
  Future<int?> getGiftLastShownEpochMs();

  Future<void> setGiftLastShownEpochMs(int epochMs);

  /// Epoch ms this reader first saw the compact paywall in the CURRENT
  /// countdown cycle. The sheet's clock runs `countdownHours` from here, so
  /// everyone gets the full offer window from the moment it was shown to them
  /// rather than racing one deadline shared by the whole user base.
  Future<int?> getCompactCountdownAnchorEpochMs();

  Future<void> setCompactCountdownAnchorEpochMs(int epochMs);
}

@LazySingleton(as: MonetizationLocalDataSource)
class MonetizationLocalDataSourceImpl implements MonetizationLocalDataSource {
  static const String _cacheListKey = 'monetization_list_cache';

  final ILocalStoreService _localStoreService;

  MonetizationLocalDataSourceImpl(this._localStoreService);

  @override
  Future<void> clearCache() async {
    try {
      await _localStoreService.remove(key: _cacheListKey);
      // Note: Individual item caches (_cacheKey_id) are kept for specific item lookups
      // To clear everything, you could track all keys or implement prefix-based deletion
    } catch (e) {
      // Handle error silently or log
    }
  }

  static const String _giftDayZeroKey = 'monetization_gift_day_zero_ms';
  static const String _giftLastShownKey = 'monetization_gift_last_shown_day';
  static const String _giftLastShownMsKey = 'monetization_gift_last_shown_ms';
  static const String _compactCountdownAnchorKey = 'monetization_compact_countdown_anchor_ms';

  @override
  Future<int?> getGiftDayZeroEpochMs() async {
    try {
      final value = await _localStoreService.getString(key: _giftDayZeroKey);
      return int.tryParse(value);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> setGiftDayZeroEpochMs(int epochMs) async {
    try {
      await _localStoreService.setString(key: _giftDayZeroKey, value: epochMs.toString());
    } catch (_) {
      // Same contract as the impression counter: a storage failure must never
      // break the flow it gates — worst case the popup shows again.
    }
  }

  @override
  Future<String> getGiftLastShownDay() async {
    try {
      return await _localStoreService.getString(key: _giftLastShownKey);
    } catch (_) {
      return '';
    }
  }

  @override
  Future<void> setGiftLastShownDay(String day) async {
    try {
      await _localStoreService.setString(key: _giftLastShownKey, value: day);
    } catch (_) {
      // See setGiftDayZeroEpochMs.
    }
  }

  @override
  Future<int?> getGiftLastShownEpochMs() async {
    try {
      return int.tryParse(await _localStoreService.getString(key: _giftLastShownMsKey));
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> setGiftLastShownEpochMs(int epochMs) async {
    try {
      await _localStoreService.setString(key: _giftLastShownMsKey, value: epochMs.toString());
    } catch (_) {
      // See setGiftDayZeroEpochMs.
    }
  }

  @override
  Future<int?> getCompactCountdownAnchorEpochMs() async {
    try {
      return int.tryParse(await _localStoreService.getString(key: _compactCountdownAnchorKey));
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> setCompactCountdownAnchorEpochMs(int epochMs) async {
    try {
      await _localStoreService.setString(key: _compactCountdownAnchorKey, value: epochMs.toString());
    } catch (_) {
      // See setGiftDayZeroEpochMs: a storage failure must not break the sheet.
      // Worst case the clock restarts, which is the same thing it does at the
      // end of a cycle anyway.
    }
  }
}
