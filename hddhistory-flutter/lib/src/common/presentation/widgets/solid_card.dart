part of '../../common.dart';

/// Plain white rounded card (padding, radius, optional shadow).
class SolidCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final double radius;
  final List<BoxShadow>? shadow;

  const SolidCard({super.key, required this.child, this.padding, this.radius = 20, this.shadow});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: AppCustomColor.backgroundWhite,
        borderRadius: BorderRadius.circular(radius.r),
        boxShadow: shadow,
      ),
      child: child,
    );
  }
}
