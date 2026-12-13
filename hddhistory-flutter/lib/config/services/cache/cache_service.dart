part of '../services.dart';

/// Cache service that provides comprehensive caching capabilities
/// for images, videos, files and other content using flutter_cache_manager

abstract interface class ICacheService {
  Future<void> initialize();
  Future<void> preloadEssentialAssets();
  Future<void> preloadImages(List<String> imageUrls);
  Future<File?> getCachedImageIfAvailable(String imageUrl);
}

@Named(DIKey.cacheService)
@LazySingleton(as: ICacheService)
class CacheService implements ICacheService {
  final CacheManager defaultCacheManager;
  final CacheManager imageCacheManager;
  final CacheManager videoCacheManager;
  final CacheManager fileCacheManager;

  CacheService({
    @Named(DIKey.defaultCacheManager) required this.defaultCacheManager,
    @Named(DIKey.imageCacheManager) required this.imageCacheManager,
    @Named(DIKey.videoCacheManager) required this.videoCacheManager,
    @Named(DIKey.fileCacheManager) required this.fileCacheManager,
  });

  /// Initialize cache service and preload essential assets
  Future<void> initialize() async {
    LogDev.info('CacheService: Initializing cache service...');

    try {
      // Preload essential images here
      await preloadEssentialAssets();
      LogDev.info('CacheService: Successfully initialized and preloaded essential assets');
    } catch (e, stackTrace) {
      LogDev.error('CacheService: Error during initialization: $e\r\n$stackTrace');
    }
  }

  /// Preload essential assets that should be available immediately
  Future<void> preloadEssentialAssets() async {
    // Define your essential image URLs here
    final essentialImageUrls = <String>[
      // Add your essential image URLs here
      // 'https://example.com/logo.png',
      // 'https://example.com/splash-background.jpg',
      // 'https://example.com/default-avatar.png',
    ];

    // Define your essential file URLs here
    final essentialFileUrls = <String>[
      // Add your essential file URLs here
      // 'https://example.com/config.json',
      // 'https://example.com/terms.pdf',
    ];

    if (essentialImageUrls.isNotEmpty) {
      LogDev.info('CacheService: Preloading ${essentialImageUrls.length} essential images...');
      await _preloadImages(essentialImageUrls);
    }

    if (essentialFileUrls.isNotEmpty) {
      LogDev.info('CacheService: Preloading ${essentialFileUrls.length} essential files...');
      await _preloadFiles(essentialFileUrls);
    }
  }

  /// Preload a list of image URLs
  Future<void> _preloadImages(List<String> imageUrls) async {
    await Future.wait(
      imageUrls.map((url) => _safePreloadImage(url)),
      eagerError: false,
    );
  }

  /// Preload a list of file URLs
  Future<void> _preloadFiles(List<String> fileUrls) async {
    await Future.wait(
      fileUrls.map((url) => _safePreloadFile(url)),
      eagerError: false,
    );
  }

  /// Safely preload a single image with error handling
  Future<void> _safePreloadImage(String imageUrl) async {
    try {
      LogDev.info('CacheService: Preloading image: $imageUrl');
      await imageCacheManager.downloadFile(imageUrl);
      LogDev.info('CacheService: Successfully preloaded image: $imageUrl');
    } catch (e) {
      LogDev.error('CacheService: Failed to preload image $imageUrl: $e');
    }
  }

  /// Safely preload a single file with error handling
  Future<void> _safePreloadFile(String fileUrl) async {
    try {
      LogDev.info('CacheService: Preloading file: $fileUrl');
      await fileCacheManager.downloadFile(fileUrl);
      LogDev.info('CacheService: Successfully preloaded file: $fileUrl');
    } catch (e) {
      LogDev.error('CacheService: Failed to preload file $fileUrl: $e');
    }
  }

  /// Get cached image file - returns immediately if cached
  Future<File?> getCachedImageIfAvailable(String imageUrl) async {
    final fileInfo = await imageCacheManager.getFileFromCache(imageUrl);
    return fileInfo?.file;
  }

  /// Preload specific images (can be called anytime during app usage)
  Future<void> preloadImages(List<String> imageUrls) async {
    LogDev.info('CacheService: Preloading ${imageUrls.length} images...');
    await _preloadImages(imageUrls);
  }
}
