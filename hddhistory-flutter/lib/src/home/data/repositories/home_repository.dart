part of '../../home.dart';

@LazySingleton(as: IHomeRepository)
class HomeRepository with RestfulRequestHandlerMixin implements IHomeRepository {
  final CategoryApi _categoryApi;
  final HomeLocalDataSource _localDataSource;
  final HomeApi _homeApi;

  HomeRepository(this._categoryApi, this._localDataSource, this._homeApi);

  @override
  TaskEither<AppException, CategoryEntity> getCategory(String id) {
    return callApiWithTransform<CategoryModel, CategoryEntity>(
      apiCall: () => _categoryApi.getCategory(id),
      transform: (model) => model.toEntity(),
      onSuccess: (data) async => await _localDataSource.cacheCategory(data ?? CategoryModel()),
      onError: () async {
        final cachedModel = await _localDataSource.getCachedCategory(id);
        return cachedModel?.toEntity();
      },
      defaultValue: CategoryEntity(),
    );
  }

  @override
  TaskEither<AppException, QuoteEntity> getRandomQuote() {
    return callApiWithTransform<QuoteModel, QuoteEntity>(
      apiCall: () => _homeApi.getRandomQuote(),
      transform: (model) => model.toEntity(),
      defaultValue: const QuoteEntity(),
    );
  }

  @override
  TaskEither<AppException, List<SuggestedCourseEntity>> getSuggestCourses(int limit) {
    return callApiWithTransform<List<SuggestedCourseModel>, List<SuggestedCourseEntity>>(
      apiCall: () => _homeApi.getSuggestCourses(limit),
      transform: (models) => models.map((m) => m.toEntity()).toList(),
      defaultValue: const [],
    );
  }

  @override
  TaskEither<AppException, BasePageBreak<CategoryEntity>> getAllCategories(
    PageBreakRequest<CategoryFilterRequest> request,
  ) {
    return callApiPageBreak<CategoryModel, CategoryEntity>(
      apiCall: () => _categoryApi.getAllCategories(request),
      transform: (model) => model.toEntity(),
      onSuccess: (pageData) async {
        await _localDataSource.cacheCategories(pageData.items);
      },
      onError: () async {
        if (request.filter?.hasFilters ?? false) return null;
        final cachedModels = await _localDataSource.getCachedCategories();
        if (cachedModels.isNotEmpty) {
          return BasePageBreak<CategoryEntity>(
            currentPage: 1,
            totalPages: 1,
            itemsPerPage: cachedModels.length,
            items: cachedModels.map((model) => model.toEntity()).toList(),
          );
        }
        return null;
      },
    );
  }
}
