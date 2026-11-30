part of '../routes.dart';

//* General Route
@TypedGoRoute<NoInternetConnectionRoute>(path: RoutePath.noInternetConnection, name: RouteNamed.noInternetConnection)
class NoInternetConnectionRoute extends BaseTransitionRouteData with $NoInternetConnectionRoute {
  const NoInternetConnectionRoute();

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.slideFromBottom;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => const NoInternetConnectionPage();
}

@TypedGoRoute<CommingSoonRoute>(path: RoutePath.commingSoon, name: RouteNamed.commingSoon)
class CommingSoonRoute extends GoRouteData with $CommingSoonRoute {
  const CommingSoonRoute();

  @override
  Widget build(BuildContext context, GoRouterState state) => const CommingSoonPage();
}

//* Splash Page
@TypedGoRoute<SplashRoute>(path: RoutePath.splash, name: RouteNamed.splash)
class SplashRoute extends GoRouteData with $SplashRoute {
  const SplashRoute();

  @override
  Widget build(BuildContext context, GoRouterState state) => BlocProvider.value(
    value: AppDI.injector.get<IapCubit>(),
    child: const SplashPage(),
  );
}

//* Paywall Page
@TypedGoRoute<PaywallRoute>(path: RoutePath.paywall, name: RouteNamed.paywall)
class PaywallRoute extends BaseTransitionRouteData with $PaywallRoute {
  const PaywallRoute();

  // Payments are off: every way into this screen is a no-op (see kPaymentsEnabled).
  @override
  String? redirect(BuildContext context, GoRouterState state) => kPaymentsEnabled ? null : RoutePath.home;

  @override
  void go(BuildContext context) => kPaymentsEnabled ? super.go(context) : null;

  @override
  Future<T?> push<T>(BuildContext context) async => kPaymentsEnabled ? super.push<T>(context) : null;

  @override
  void pushReplacement(BuildContext context) => kPaymentsEnabled ? super.pushReplacement(context) : null;

  @override
  void replace(BuildContext context) => kPaymentsEnabled ? super.replace(context) : null;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<IapCubit>()),
    ],
    child: const PaywallPage(),
  );
}
