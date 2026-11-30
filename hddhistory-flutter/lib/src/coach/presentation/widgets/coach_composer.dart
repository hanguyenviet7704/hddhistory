part of '../../coach.dart';

/// Từ bao nhiêu ký tự thì hiện bộ đếm — dưới mức này nó chỉ là tiếng ồn.
const int _kCoachCounterFrom = 400;

/// Ô hỏi: tối đa [kCoachQuestionMaxLength] ký tự, nút gửi, khoá khi đang gửi.
///
/// Khi coach tạm nghỉ hay đã hết lượt hôm nay, ô vẫn ở đó nhưng tắt, và gợi ý
/// trong ô nói vì sao — một composer biến mất trông như app hỏng.
class CoachComposer extends StatefulWidget {
  final bool enabled;
  final bool sending;
  final String? blockedHint;
  final ValueChanged<String> onSend;

  const CoachComposer({super.key, required this.enabled, required this.sending, required this.blockedHint, required this.onSend});

  @override
  State<CoachComposer> createState() => _CoachComposerState();
}

class _CoachComposerState extends State<CoachComposer> {
  final _controller = TextEditingController();

  @override
  void initState() {
    super.initState();
    // Chỉ dựng lại khi ô chuyển giữa rỗng / có chữ, hoặc khi bộ đếm cần đổi —
    // không phải mỗi phím gõ.
    _controller.addListener(_onTextChanged);
  }

  bool _hasText = false;
  int _length = 0;

  void _onTextChanged() {
    final hasText = _controller.text.trim().isNotEmpty;
    final length = _controller.text.characters.length;
    final counterChanged = length >= _kCoachCounterFrom || _length >= _kCoachCounterFrom;
    if (hasText == _hasText && !counterChanged) return;
    setState(() {
      _hasText = hasText;
      _length = length;
    });
  }

  @override
  void dispose() {
    _controller
      ..removeListener(_onTextChanged)
      ..dispose();
    super.dispose();
  }

  bool get _canSend => widget.enabled && _hasText;

  void _send() {
    if (!_canSend) return;
    AppHaptic.select();
    widget.onSend(_controller.text);
    _controller.clear();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.coach;
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    final bottom = keyboardOpen ? 10.h : 10.h + MediaQuery.viewPaddingOf(context).bottom;

    return Container(
      decoration: const BoxDecoration(
        color: AppCustomColor.backgroundWhite,
        border: Border(top: BorderSide(color: AppCustomColor.borderDefault)),
      ),
      padding: EdgeInsets.fromLTRB(14.w, 10.h, 14.w, bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Container(
                  constraints: BoxConstraints(minHeight: 44.h),
                  padding: EdgeInsets.symmetric(horizontal: 16.w),
                  alignment: Alignment.centerLeft,
                  decoration: BoxDecoration(color: AppCustomColor.inputFill, borderRadius: BorderRadius.circular(22.r)),
                  child: TextField(
                    controller: _controller,
                    // Vẫn gõ được lúc đang chờ trả lời — soạn sẵn câu sau —
                    // chỉ nút gửi là khoá. Tắt hẳn khi coach đã khoá.
                    enabled: widget.blockedHint == null,
                    minLines: 1,
                    maxLines: 4,
                    textInputAction: TextInputAction.send,
                    textCapitalization: TextCapitalization.sentences,
                    inputFormatters: [
                      LengthLimitingTextInputFormatter(kCoachQuestionMaxLength, maxLengthEnforcement: MaxLengthEnforcement.enforced),
                    ],
                    onSubmitted: (_) => _send(),
                    style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary),
                    cursorColor: AppCustomColor.brandPrimary700,
                    decoration: InputDecoration(
                      isDense: true,
                      border: InputBorder.none,
                      contentPadding: EdgeInsets.symmetric(vertical: 12.h),
                      hintText: widget.blockedHint ?? l10n.inputHint,
                      hintStyle: AppStyle.text14.copyWith(color: AppCustomColor.textMuted),
                    ),
                  ),
                ),
              ),
              SizedBox(width: 8.w),
              _CoachSendButton(enabled: _canSend, busy: widget.sending, onTap: _send),
            ],
          ),
          if (_length >= _kCoachCounterFrom)
            Padding(
              padding: EdgeInsets.only(top: 4.h, right: 56.w),
              child: AppText(
                l10n.charCount(count: _length, max: kCoachQuestionMaxLength),
                maxLines: 1,
                style: AppStyle.text12.copyWith(color: _length >= kCoachQuestionMaxLength ? AppCustomColor.errorRed : AppCustomColor.textTertiary),
              ),
            ),
        ],
      ),
    );
  }
}

class _CoachSendButton extends StatelessWidget {
  final bool enabled;
  final bool busy;
  final VoidCallback onTap;

  const _CoachSendButton({required this.enabled, required this.busy, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final active = enabled && !busy;

    return Semantics(
      button: true,
      enabled: active,
      label: context.l10n.coach.send,
      child: GestureDetector(
        onTap: active ? onTap : null,
        behavior: HitTestBehavior.opaque,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          width: 44.w,
          height: 44.w,
          decoration: BoxDecoration(
            color: busy
                ? AppCustomColor.brandPrimary300
                : active
                ? AppCustomColor.brandPrimary700
                : AppCustomColor.ctaDisabledBackground,
            shape: BoxShape.circle,
          ),
          child: busy
              ? Padding(
                  padding: EdgeInsets.all(12.w),
                  child: const CircularProgressIndicator(strokeWidth: 2, color: AppCustomColor.textWhite),
                )
              : Icon(Icons.arrow_upward_rounded, size: 22.w, color: active ? AppCustomColor.textWhite : AppCustomColor.ctaDisabledText),
        ),
      ),
    );
  }
}
