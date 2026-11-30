part of '../../coach.dart';

/// Một mảnh của câu trả lời: hoặc chữ, hoặc một marker dẫn nguồn `[n]`.
@immutable
class CoachAnswerPart {
  const CoachAnswerPart.text(String this.text) : citation = null;

  const CoachAnswerPart.citation(int this.citation) : text = null;

  final String? text;
  final int? citation;

  bool get isCitation => citation != null;

  @override
  bool operator ==(Object other) => other is CoachAnswerPart && other.text == text && other.citation == citation;

  @override
  int get hashCode => Object.hash(text, citation);

  @override
  String toString() => isCitation ? '[$citation]' : 'text("$text")';
}

final RegExp _kCoachCitation = RegExp(r'\[(\d{1,3})\]');

/// Tách câu trả lời thành chữ và marker.
///
/// Chỉ số có trong [citable] mới thành marker; `[7]` khi chỉ có 3 dữ kiện là
/// chữ thường. Server đã đánh số lại và bỏ marker lạ, nhưng một con số không
/// trỏ tới dữ kiện nào mà vẽ thành nút bấm thì là một nút bấm không mở ra gì.
///
/// Khoảng trắng ngay TRƯỚC một marker bị bỏ, để "năm 938 [1]" hiện thành
/// "năm 938¹" chứ không phải một con số mồ côi cuối dòng khi dòng vừa gãy.
List<CoachAnswerPart> parseCoachAnswer(String answer, {required Set<int> citable}) {
  final parts = <CoachAnswerPart>[];
  var cursor = 0;

  void addText(String value) {
    if (value.isEmpty) return;
    if (parts.isNotEmpty && !parts.last.isCitation) {
      parts[parts.length - 1] = CoachAnswerPart.text(parts.last.text! + value);
    } else {
      parts.add(CoachAnswerPart.text(value));
    }
  }

  for (final match in _kCoachCitation.allMatches(answer)) {
    final number = int.parse(match.group(1)!);
    if (!citable.contains(number)) continue;

    addText(answer.substring(cursor, match.start).trimRight());
    parts.add(CoachAnswerPart.citation(number));
    cursor = match.end;
  }
  addText(answer.substring(cursor));

  return parts;
}

final RegExp _kCoachParenthetical = RegExp(r'\s*\([^)]*\)');

/// Tên bỏ phần trong ngoặc — "Trần Hưng Đạo (Trần Quốc Tuấn)" thành "Trần Hưng
/// Đạo". Gọn cho nhãn nút và câu "Kể cho mình về …", và vẫn là một dạng bề mặt
/// mà bộ nhận diện thực thể của server khớp được. Tên chỉ toàn ngoặc thì giữ
/// nguyên.
String coachShortName(String name) {
  final short = name.replaceAll(_kCoachParenthetical, '').trim();

  return short.isEmpty ? name.trim() : short;
}
