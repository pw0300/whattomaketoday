import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:tadkasync/screens/legal_document_screen.dart';

void main() {
  testWidgets('loads and renders legal markdown content', (
    WidgetTester tester,
  ) async {
    final client = MockClient((request) async {
      expect(request.url.toString(), 'https://example.com/privacy.md');
      return http.Response('# Privacy Policy\n\nBody text', 200);
    });

    await tester.pumpWidget(
      MaterialApp(
        home: LegalDocumentScreen(
          title: 'Privacy Policy',
          documentUrl: 'https://example.com/privacy.md',
          httpClient: client,
        ),
      ),
    );

    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    await tester.pumpAndSettle();

    expect(find.text('Privacy Policy'), findsWidgets);
    expect(find.text('Body text'), findsOneWidget);
  });

  testWidgets('shows retry UI when markdown fetch fails', (
    WidgetTester tester,
  ) async {
    final client = MockClient((_) async => http.Response('Server error', 500));

    await tester.pumpWidget(
      MaterialApp(
        home: LegalDocumentScreen(
          title: 'Terms of Use',
          documentUrl: 'https://example.com/terms.md',
          httpClient: client,
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(
      find.textContaining('Unable to load the document right now'),
      findsOneWidget,
    );
    expect(find.text('Retry'), findsOneWidget);
  });
}
