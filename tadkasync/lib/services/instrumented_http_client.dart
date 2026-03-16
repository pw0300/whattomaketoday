import 'package:http/http.dart' as http;

import 'perf_profiler.dart';

class InstrumentedHttpClient extends http.BaseClient {
  InstrumentedHttpClient({required http.Client inner, PerfProfiler? profiler})
    : _inner = inner,
      _profiler = profiler ?? PerfProfiler.instance;

  final http.Client _inner;
  final PerfProfiler _profiler;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final requestLength = request.contentLength;
    final requestId = _profiler.beginNetworkRequest(
      method: request.method,
      uri: request.url,
      requestBytes: requestLength == null || requestLength < 0
          ? null
          : requestLength,
    );
    try {
      final response = await _inner.send(request);
      final responseLength = response.contentLength;
      _profiler.endNetworkRequest(
        requestId: requestId,
        statusCode: response.statusCode,
        responseBytes: responseLength == null || responseLength < 0
            ? null
            : responseLength,
      );
      return response;
    } catch (e) {
      _profiler.endNetworkRequest(
        requestId: requestId,
        statusCode: null,
        responseBytes: null,
        error: e.toString(),
      );
      rethrow;
    }
  }

  @override
  void close() {
    _inner.close();
  }
}
