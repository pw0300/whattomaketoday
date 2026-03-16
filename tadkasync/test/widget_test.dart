import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tadkasync/theme/app_theme.dart';

void main() {
  testWidgets('app theme renders a basic screen', (WidgetTester tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: TadkaTheme.lightTheme,
        home: const Scaffold(body: Center(child: Text('TadkaSync ready'))),
      ),
    );

    expect(find.text('TadkaSync ready'), findsOneWidget);
  });
}
