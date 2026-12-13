part of '../helpers.dart';

Color getBackgroundColor(ToastType? type) {
  Map<ToastType, Color> map = {
    ToastType.success: Colors.green,
    ToastType.danger: Colors.red,
    ToastType.warning: Colors.orange,
    ToastType.normal: Colors.grey,
  };

  return map[type] ?? Colors.grey;
}

enum ToastType { normal, success, danger, warning }

mixin DNavigator {
  static void back([Object? result]) {
    if (!AppConfig.instance.context!.canPop()) return;
    GoRouter.of(AppConfig.instance.context!).pop(result);
  }

  static Future<T?>? go<T>(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return GoRouter.of(AppConfig.instance.context!).push(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }

  static Future<T?>? goNamed<T>(
    String pageName, {
    Map<String, String> pathParameters = const <String, String>{},
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return GoRouter.of(AppConfig.instance.context!).pushNamed(pageName, pathParameters: pathParameters, queryParameters: queryParameters, extra: extra);
  }

  void to(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    GoRouter.of(AppConfig.instance.context!).go(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }

  static Future<T?>? pushReplacement<T>(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return GoRouter.of(AppConfig.instance.context!).pushReplacement(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }

  static Future<T?>? replace<T>(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return GoRouter.of(AppConfig.instance.context!).replace(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }
}

extension DNavigatorHelper on BuildContext {
  void back<T extends Object>([T? result]) {
    if (canPop()) pop(result);
  }

  Future<T?>? to<T>(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return push(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }

  void replace(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return pushReplacement(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }

  // New routes in this case mean route not in current stack of navigator
  // or 'page' is first page of current stack of navigator
  // This function will clear all current stack and push new route
  // Otherwise, use backUntil to back to previous route
  void newRoute(
    String page, {
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return go(Uri(path: page, queryParameters: queryParameters).toString(), extra: extra);
  }

  // New routes in this case mean route not in current stack of navigator
  // or 'pageName' is first page of current stack of navigator
  // This function will clear all current stack and push new route
  // Otherwise, use backUntil to back to previous route
  void newRouteName(
    String pageName, {
    Map<String, String> pathParameters = const <String, String>{},
    Map<String, dynamic> queryParameters = const <String, dynamic>{},
    Object? extra,
  }) async {
    return goNamed(pageName, pathParameters: pathParameters, queryParameters: queryParameters, extra: extra);
  }
}
