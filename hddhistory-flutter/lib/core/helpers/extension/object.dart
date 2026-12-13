part of '../helpers.dart';

extension DateTimeDataHelper on DateTime {
  /// Formats with the user's CURRENT in-app language (e.g. month/weekday
  /// tokens like `MMM`/`MMMM`/`EEEE` render in Vietnamese when the app is set
  /// to Vietnamese) instead of always falling back to English. Purely numeric
  /// formats (`dd/MM/yyyy`) are unaffected either way.
  String parseString(String format) {
    final localeCode = AppDI.injector.get<LocaleCubit>().state.languageCode;
    return DateFormat(format, localeCode).format(this);
  }

  String get localeDate {
    return DateFormat.yMMMMd().format(this);
  }
}

extension OpEx on Color {
  Color op(double opacity) => withValues(alpha: opacity);
}

extension DurationHelper on Duration {
  String get formatDuration {
    String twoDigits(int n) => n.toString().padLeft(2, '0');
    final minutes = twoDigits(inMinutes.remainder(60));
    final seconds = twoDigits(inSeconds.remainder(60));
    return '$minutes:$seconds';
  }
}
