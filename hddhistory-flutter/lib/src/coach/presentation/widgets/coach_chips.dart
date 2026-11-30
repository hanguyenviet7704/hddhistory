part of '../../coach.dart';

/// Cuối cuộc trò chuyện: thực thể đáng hỏi tiếp và câu hỏi gợi ý.
///
/// Chỉ của lượt CUỐI (hoặc gợi ý mở đầu khi chưa hỏi gì): chip của các lượt
/// cũ là lời mời đã qua, bấm vào giữa lịch sử sẽ nhảy cuộc trò chuyện về một
/// ngã rẽ người đọc đã bỏ qua.
class CoachNextQuestions extends StatelessWidget {
  final List<CoachEntityRef> followUps;
  final List<String> suggestions;
  final ValueChanged<CoachEntityRef> onFollowUp;
  final ValueChanged<String> onSuggestion;

  const CoachNextQuestions({
    super.key,
    required this.followUps,
    required this.suggestions,
    required this.onFollowUp,
    required this.onSuggestion,
  });

  @override
  Widget build(BuildContext context) {
    if (followUps.isEmpty && suggestions.isEmpty) return const SizedBox.shrink();
    final l10n = context.l10n.coach;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (followUps.isNotEmpty) ...[
          _CoachChipsLead(l10n.followUpsLead),
          Wrap(
            spacing: 8.w,
            runSpacing: 8.h,
            children: [for (final entity in followUps) _CoachEntityChip(entity: entity, onTap: () => onFollowUp(entity))],
          ),
        ],
        if (followUps.isNotEmpty && suggestions.isNotEmpty) SizedBox(height: 12.h),
        if (suggestions.isNotEmpty) ...[
          _CoachChipsLead(l10n.suggestionsLead),
          for (final question in suggestions)
            Padding(
              padding: EdgeInsets.only(bottom: 8.h),
              child: _CoachSuggestionChip(text: question, onTap: () => onSuggestion(question)),
            ),
        ],
      ],
    );
  }
}

class _CoachChipsLead extends StatelessWidget {
  final String text;

  const _CoachChipsLead(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(left: 2.w, bottom: 6.h),
      child: AppText(text, maxLines: 1, style: AppStyle.textBold12.copyWith(color: AppCustomColor.textTertiary)),
    );
  }
}

/// Một thực thể để hỏi tiếp — icon và màu theo loại, như trên hồ sơ đồ thị.
class _CoachEntityChip extends StatelessWidget {
  final CoachEntityRef entity;
  final VoidCallback onTap;

  const _CoachEntityChip({required this.entity, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final color = kgEntityTypeColor(entity.type);

    return Semantics(
      button: true,
      label: context.l10n.coach.followUpQuestion(name: coachShortName(entity.name)),
      child: Material(
        color: AppCustomColor.backgroundWhite,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999.r), side: const BorderSide(color: AppCustomColor.borderBrand)),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: () {
            AppHaptic.select();
            onTap();
          },
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
            child: ExcludeSemantics(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(kgEntityTypeIcon(entity.type), size: 15.w, color: color),
                  SizedBox(width: 6.w),
                  Flexible(
                    child: AppText(coachShortName(entity.name), maxLines: 1, style: AppStyle.textBold12.copyWith(color: AppCustomColor.textPrimary)),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Một câu hỏi gợi ý — bấm là hỏi nguyên câu đó.
class _CoachSuggestionChip extends StatelessWidget {
  final String text;
  final VoidCallback onTap;

  const _CoachSuggestionChip({required this.text, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      child: Material(
        color: AppCustomColor.brandPrimary50,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14.r)),
        child: InkWell(
          borderRadius: BorderRadius.circular(14.r),
          onTap: () {
            AppHaptic.select();
            onTap();
          },
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 9.h),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: EdgeInsets.only(top: 1.h),
                  child: Icon(Icons.chat_bubble_outline_rounded, size: 15.w, color: AppCustomColor.brandPrimary700),
                ),
                SizedBox(width: 8.w),
                Flexible(
                  child: Text(text, style: AppStyle.text13.copyWith(color: AppCustomColor.textBrand, height: 1.4)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
