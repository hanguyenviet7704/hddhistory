part of '../helpers.dart';

mixin DOverlay {
  static OverlayEntry? _entry;
  // static Timer? _timer;

  static void insertOverlay(BuildContext context) {
    final overlay = Overlay.of(context);
    overlay.insert(_entry!);
  }

  static void removeOverlay() {
    _entry?.remove();
    _entry = null;
    // _timer?.cancel();
  }

  static void showOverlay({required BuildContext context, required Widget child}) {
    _entry = OverlayEntry(builder: (overlayContext) => child);
    insertOverlay(context);
    // _timer = Timer(const Duration(seconds: 5), () {
    //   removeOverlay();
    // });
  }
}

mixin OverlayStateMixin<T extends StatefulWidget> on State<T> {
  OverlayEntry? _overlayEntry;

  @override
  void dispose() {
    removeOverlay();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    removeOverlay();
    super.didChangeDependencies();
  }

  void removeOverlay() {
    _overlayEntry?.remove();
    _overlayEntry = null;
  }
}
