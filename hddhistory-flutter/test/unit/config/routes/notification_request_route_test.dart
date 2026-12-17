import 'package:flutter_test/flutter_test.dart';
import 'package:hddhistory/hddhistory.dart';

void main() {
  group('NotificationRequestRoute', () {
    test('Given default route, When location is built, Then it keeps the base notification gate path', () {
      const route = NotificationRequestRoute();

      expect(route.location, contains(RoutePath.notificationRequest));
      expect(route.location, isNot(contains('show-paywall-after-auth=')));
      expect(route.location, isNot(contains('course-entry-mode=')));
    });

    test('Given course-entry handoff, When location is built, Then it carries the course-entry query flag only', () {
      const route = NotificationRequestRoute(courseEntryMode: true);

      expect(route.location, contains(RoutePath.notificationRequest));
      expect(route.location, contains('course-entry-mode=true'));
    });
  });
}
