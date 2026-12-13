part of '../helpers.dart';

extension StringDataHelper on String {
  bool get containsHtmlTag {
    return RegExp(r'<[^>]*>').hasMatch(this);
  }

  String get stripHtmlTags {
    RegExp exp = RegExp(r"<[^>]*>", multiLine: true, caseSensitive: true);
    return replaceAll(exp, '');
  }

  Color get toHexColor {
    if (isEmpty) {
      return Colors.transparent;
    }

    String cleanHex = replaceFirst('#', '').toUpperCase();

    if (cleanHex.length == 3) {
      cleanHex = cleanHex.split('').map((char) => char + char).join();
    }

    if (cleanHex.length == 6) {
      cleanHex = 'FF$cleanHex';
    }

    if (cleanHex.length != 8) {
      return Colors.transparent;
    }

    try {
      return Color(int.parse(cleanHex, radix: 16));
    } catch (e) {
      return Colors.transparent;
    }
  }

  Future<void> launchURL() async {
    final uri = Uri.parse(this);
    if (!await canLaunchUrl(uri)) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  String get fileNameFromPath => split('/').last;
}

extension StringDataParser on String {
  int get toInt {
    return int.tryParse(this) ?? 0;
  }

  double get toDouble {
    return double.tryParse(this) ?? 0;
  }
}

extension DoubleDataHelper on double {
  String get currency {
    return NumberFormat().format(this);
  }

  String get formattedDecimal {
    String res = toStringAsFixed(1);
    return res.endsWith('.0') ? res.replaceAll('.0', '') : res;
  }

  String get rating => formattedDecimal;
}

extension IntDataHelper on int {
  String get currency {
    return NumberFormat().format(this);
  }

  /// Compact reader-count for course cards: 6300 → "6.3k", 1200000 → "1.2M".
  /// Lowercase "k" per the design (vs [shortCurrency]'s uppercase money "K");
  /// 999_999 would round to "1000k", so it promotes to "1M".
  String get compactViews {
    if (this >= 1000000) {
      final m = this / 1000000;
      return '${m.toStringAsFixed(m >= 10 ? 0 : 1).replaceFirst(RegExp(r'\.0$'), '')}M';
    }
    if (this >= 1000) {
      final k = this / 1000;
      final rounded = k.toStringAsFixed(k >= 10 ? 0 : 1).replaceFirst(RegExp(r'\.0$'), '');
      return rounded == '1000' ? '1M' : '${rounded}k';
    }
    return '$this';
  }
}

extension NumberDataHelper on num {
  String get currency {
    return NumberFormat().format(this);
  }

  String get formattedDecimal {
    String res = toStringAsFixed(1);
    return res.endsWith('.0') ? res.replaceAll('.0', '') : res;
  }

  String get formatDuration {
    if (this < 0) return '00:00:00';

    final hours = (this ~/ 3600).toString().padLeft(2, '0');
    final minutes = ((this % 3600) ~/ 60).toString().padLeft(2, '0');
    final seconds = (this % 60).toString().padLeft(2, '0');

    return '$hours:$minutes:$seconds';
  }

  String get rating {
    String res = toStringAsFixed(1);
    return res.endsWith('.0') ? res.replaceAll('.0', '') : res;
  }
}
