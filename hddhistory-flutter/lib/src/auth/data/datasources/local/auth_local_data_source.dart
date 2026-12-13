part of '../../../auth.dart';

/// Local data source for Auth2
///
/// Handles caching of Auth data for offline support.
/// Note: For paginated APIs, only the items are cached, not pagination metadata.
/// Pagination info (currentPage, totalPages, etc.) should always come fresh from the API.
abstract class AuthLocalDataSource {
  /// Clear all cached data
  Future<void> clearCache();
}

@LazySingleton(as: AuthLocalDataSource)
class Auth2LocalDataSourceImpl implements AuthLocalDataSource {
  static const String _cacheListKey = 'auth2_list_cache';

  final ILocalStoreService _localStoreService;

  Auth2LocalDataSourceImpl(this._localStoreService);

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
}
