part of '../../home.dart';

@freezed
abstract class QuoteEntity with _$QuoteEntity {
  const factory QuoteEntity({
    @Default(BaseMultiLanguage()) BaseMultiLanguage content,
    @Default('') String backgroundColor,
    @Default('') String textColor,
  }) = _QuoteEntity;

  factory QuoteEntity.fromJson(Map<String, dynamic> json) => _$QuoteEntityFromJson(json);
}

