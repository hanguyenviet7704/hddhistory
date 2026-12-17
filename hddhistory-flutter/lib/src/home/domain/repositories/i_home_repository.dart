part of '../../home.dart';

abstract class IHomeRepository {
  TaskEither<AppException, BasePageBreak<CategoryEntity>> getAllCategories(
    PageBreakRequest<CategoryFilterRequest> request,
  );
  TaskEither<AppException, CategoryEntity> getCategory(String id);
  TaskEither<AppException, QuoteEntity> getRandomQuote();
  TaskEither<AppException, List<SuggestedCourseEntity>> getSuggestCourses(int limit);
}
