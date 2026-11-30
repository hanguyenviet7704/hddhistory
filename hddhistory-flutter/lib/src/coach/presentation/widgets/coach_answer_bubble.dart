part of '../../coach.dart';

/// Kiểu hiển thị riêng của từng trạng thái — nhẹ nhàng: một dòng nhãn nhỏ và
/// nền khác đi chút ít, không phải một hộp cảnh báo.
class _CoachStatusLook {
  final Color background;
  final Color border;
  final IconData? icon;
  final String? label;

  const _CoachStatusLook({required this.background, required this.border, this.icon, this.label});

  static _CoachStatusLook of(BuildContext context, CoachTurnStatus status) {
    final l10n = context.l10n.coach;

    return switch (status) {
      CoachTurnStatus.answered => const _CoachStatusLook(background: AppCustomColor.backgroundWhite, border: AppCustomColor.borderDefault),
      CoachTurnStatus.noData => _CoachStatusLook(
        background: AppCustomColor.backgroundGray,
        border: AppCustomColor.borderSecondary,
        icon: Icons.menu_book_outlined,
        label: l10n.statusNoData,
      ),
      CoachTurnStatus.outOfScope => _CoachStatusLook(
        background: AppCustomColor.backgroundGray,
        border: AppCustomColor.borderSecondary,
        icon: Icons.explore_outlined,
        label: l10n.statusOutOfScope,
      ),
      CoachTurnStatus.fallback => _CoachStatusLook(
        background: AppCustomColor.brandPrimary50,
        border: AppCustomColor.borderBrand,
        icon: Icons.format_quote_rounded,
        label: l10n.statusFallback,
      ),
    };
  }
}

/// Câu trả lời của coach: chữ có marker dẫn nguồn `[n]` vẽ thành số nhỏ, và
/// mục "Nguồn" gập/mở liệt kê đúng những dữ kiện được dẫn.
///
/// Bấm vào một marker là mở mục "Nguồn" — người đọc thấy số thì muốn biết nó
/// trỏ tới đâu, không phải đi tìm cái chevron.
class CoachAnswerBubble extends StatefulWidget {
  final CoachTurn turn;

  const CoachAnswerBubble({super.key, required this.turn});

  @override
  State<CoachAnswerBubble> createState() => _CoachAnswerBubbleState();
}

class _CoachAnswerBubbleState extends State<CoachAnswerBubble> {
  bool _sourcesOpen = false;

  void _toggleSources({bool? open}) {
    AppHaptic.select();
    setState(() => _sourcesOpen = open ?? !_sourcesOpen);
  }

  @override
  Widget build(BuildContext context) {
    final turn = widget.turn;
    final look = _CoachStatusLook.of(context, turn.status);
    final citable = {for (final fact in turn.facts) fact.n};
    final parts = parseCoachAnswer(turn.answer, citable: citable);

    return CoachCoachBubble(
      background: look.background,
      border: look.border,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          if (look.label != null) ...[
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(look.icon, size: 14.w, color: AppCustomColor.textTertiary),
                SizedBox(width: 5.w),
                AppText(look.label!, maxLines: 1, style: AppStyle.textBold12.copyWith(color: AppCustomColor.textTertiary)),
              ],
            ),
            SizedBox(height: 6.h),
          ],
          // Text.rich chứ không AppText: marker là WidgetSpan. Không đặt
          // maxLines — câu trả lời là nội dung chính, không được cắt.
          Text.rich(
            TextSpan(
              style: coachBodyStyle,
              children: [
                for (final part in parts)
                  if (part.isCitation)
                    WidgetSpan(
                      alignment: PlaceholderAlignment.middle,
                      child: _CoachCitationMark(number: part.citation!, onTap: () => _toggleSources(open: true)),
                    )
                  else
                    TextSpan(text: part.text),
              ],
            ),
          ),
          if (turn.facts.isNotEmpty) ...[
            SizedBox(height: 8.h),
            _CoachSourcesToggle(count: turn.facts.length, open: _sourcesOpen, onTap: _toggleSources),
            AnimatedSize(
              duration: const Duration(milliseconds: 180),
              curve: Curves.easeOut,
              alignment: Alignment.topCenter,
              child: _sourcesOpen ? _CoachSourcesList(facts: turn.facts) : const SizedBox.shrink(),
            ),
          ],
        ],
      ),
    );
  }
}

/// Số nhỏ đứng sau một câu khẳng định.
class _CoachCitationMark extends StatelessWidget {
  final int number;
  final VoidCallback onTap;

  const _CoachCitationMark({required this.number, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: context.l10n.coach.citationSemantics(n: number),
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: Container(
          margin: EdgeInsets.only(left: 3.w, right: 1.w),
          padding: EdgeInsets.symmetric(horizontal: 4.w, vertical: 1.h),
          decoration: BoxDecoration(color: AppCustomColor.brandPrimary100, borderRadius: BorderRadius.circular(4.r)),
          child: ExcludeSemantics(
            child: Text('$number', style: AppStyle.textBold10.copyWith(color: AppCustomColor.brandPrimary900, height: 1.2)),
          ),
        ),
      ),
    );
  }
}

class _CoachSourcesToggle extends StatelessWidget {
  final int count;
  final bool open;
  final VoidCallback onTap;

  const _CoachSourcesToggle({required this.count, required this.open, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      expanded: open,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8.r),
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 4.h),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.menu_book_rounded, size: 14.w, color: AppCustomColor.brandPrimary700),
              SizedBox(width: 6.w),
              AppText(
                context.l10n.coach.sourcesToggle(count: count),
                maxLines: 1,
                style: AppStyle.textBold12.copyWith(color: AppCustomColor.brandPrimary700),
              ),
              SizedBox(width: 2.w),
              AnimatedRotation(
                turns: open ? 0.5 : 0,
                duration: const Duration(milliseconds: 180),
                child: Icon(Icons.expand_more_rounded, size: 18.w, color: AppCustomColor.brandPrimary700),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Từng dữ kiện được dẫn: số, nội dung, và nguồn ghi nó.
class _CoachSourcesList extends StatelessWidget {
  final List<CoachFact> facts;

  const _CoachSourcesList({required this.facts});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.coach;

    return Container(
      width: double.infinity,
      margin: EdgeInsets.only(top: 6.h),
      padding: EdgeInsets.fromLTRB(10.w, 10.h, 10.w, 2.h),
      decoration: BoxDecoration(color: AppCustomColor.backgroundBrandSoft, borderRadius: BorderRadius.circular(10.r)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final fact in facts)
            Padding(
              padding: EdgeInsets.only(bottom: 8.h),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    margin: EdgeInsets.only(top: 1.h),
                    padding: EdgeInsets.symmetric(horizontal: 5.w, vertical: 1.h),
                    decoration: BoxDecoration(color: AppCustomColor.brandPrimary100, borderRadius: BorderRadius.circular(4.r)),
                    child: Text('${fact.n}', style: AppStyle.textBold10.copyWith(color: AppCustomColor.brandPrimary900)),
                  ),
                  SizedBox(width: 8.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AppText(fact.text, maxLines: 100, style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary, height: 1.45)),
                        if (fact.sources.isNotEmpty) ...[
                          SizedBox(height: 2.h),
                          AppText(
                            l10n.sourcesAccording(sources: fact.sources.join('; ')),
                            maxLines: 100,
                            style: AppStyle.text12.copyWith(color: AppCustomColor.textTertiary, fontStyle: FontStyle.italic),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
