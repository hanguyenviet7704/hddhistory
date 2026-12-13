part of '../../../profile.dart';

/// Local data source for Profile
///
/// Handles caching of User data for offline support.
/// Note: For paginated APIs, only the items are cached, not pagination metadata.
/// Pagination info (currentPage, totalPages, etc.) should always come fresh from the API.
abstract class ProfileLocalDataSource {
  /// Get cached user by id
  Future<UserModel?> getCachedUser(String id);

  /// Cache single user
  ///
  /// Used for caching individual items from GET, POST, PUT responses.
  Future<void> cacheUser(UserModel model);

  /// Clear all cached data
  Future<void> clearCache();
}

@LazySingleton(as: ProfileLocalDataSource)
class ProfileLocalDataSourceImpl implements ProfileLocalDataSource {
  static const String _cacheKey = 'profile_cache';
  static const String _cacheListKey = 'profile_list_cache';

  final ILocalStoreService _localStoreService;

  ProfileLocalDataSourceImpl(this._localStoreService);

  @override
  Future<UserModel?> getCachedUser(String id) async {
    try {
      final cacheKey = '${_cacheKey}_$id';
      final data = await _localStoreService.getMap(key: cacheKey);
      if (data.isEmpty) return null;

      return UserModel.fromJson(data);
    } catch (e) {
      return null;
    }
  }

  @override
  Future<void> cacheUser(UserModel model) async {
    try {
      final cacheKey = '${_cacheKey}_${model.id}';
      await _localStoreService.setMap(
        key: cacheKey,
        value: model.toJson(),
      );
    } catch (e) {
      // Handle error silently or log
    }
  }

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
