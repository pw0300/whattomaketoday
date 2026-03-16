import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:http/http.dart' as http;

class LegalDocumentScreen extends StatefulWidget {
  final String title;
  final String documentUrl;
  final http.Client? httpClient;

  const LegalDocumentScreen({
    super.key,
    required this.title,
    required this.documentUrl,
    this.httpClient,
  });

  @override
  State<LegalDocumentScreen> createState() => _LegalDocumentScreenState();
}

class _LegalDocumentScreenState extends State<LegalDocumentScreen> {
  static const Duration _requestTimeout = Duration(seconds: 8);
  static const Duration _baseRetryDelay = Duration(milliseconds: 500);
  static const int _maxAttempts = 3;

  String? _content;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final client = widget.httpClient ?? http.Client();
      try {
        final content = await _fetchDocument(client);
        if (!mounted) return;
        setState(() {
          _content = content;
          _loading = false;
        });
      } finally {
        if (widget.httpClient == null) {
          client.close();
        }
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error =
            'Unable to load the document right now. Please check your internet and retry.';
        _loading = false;
      });
    }
  }

  Future<String> _fetchDocument(http.Client client) async {
    Object? lastError;
    for (var attempt = 0; attempt < _maxAttempts; attempt++) {
      try {
        final response = await client
            .get(Uri.parse(widget.documentUrl))
            .timeout(_requestTimeout);
        if (response.statusCode == 200) {
          return response.body;
        }
        if (_isRetryableStatus(response.statusCode) && attempt < _maxAttempts - 1) {
          await Future<void>.delayed(_retryDelay(attempt));
          continue;
        }
        throw Exception('Failed with status ${response.statusCode}');
      } on TimeoutException catch (error) {
        lastError = error;
      } on http.ClientException catch (error) {
        lastError = error;
      }

      if (attempt < _maxAttempts - 1) {
        await Future<void>.delayed(_retryDelay(attempt));
      }
    }
    if (lastError != null) {
      throw Exception(lastError.toString());
    }
    throw Exception('Unable to load legal document');
  }

  bool _isRetryableStatus(int statusCode) {
    return statusCode == 408 || statusCode == 429 || statusCode >= 500;
  }

  Duration _retryDelay(int attempt) {
    return Duration(
      milliseconds: _baseRetryDelay.inMilliseconds * (1 << attempt),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(_error!, textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    ElevatedButton(
                      onPressed: _load,
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            )
          : Markdown(
              data: _content ?? '',
              padding: const EdgeInsets.all(16),
            ),
    );
  }
}
