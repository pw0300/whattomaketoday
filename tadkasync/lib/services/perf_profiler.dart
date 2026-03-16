import 'dart:convert';
import 'dart:developer' as developer;
import 'dart:ui' show FrameTiming;

import 'package:flutter/widgets.dart';

class PerfProfiler {
  PerfProfiler._();

  static final PerfProfiler instance = PerfProfiler._();

  static const bool _enabled = bool.fromEnvironment(
    'PERF_PROFILING',
    defaultValue: false,
  );

  bool get enabled => _enabled;

  final Stopwatch _sinceMain = Stopwatch()..start();
  bool _frameCallbackAttached = false;
  bool _firstFrameSeen = false;
  int _frameCount = 0;
  int _jankFrameCount = 0;
  double _worstFrameMs = 0;
  double _totalBuildMs = 0;
  double _totalRasterMs = 0;
  int _networkSequence = 0;
  final List<_NetworkSample> _networkSamples = <_NetworkSample>[];
  final Map<String, _NetworkStart> _inFlightRequests =
      <String, _NetworkStart>{};

  void markPhase(String phase, {Map<String, Object?> extras = const {}}) {
    if (!enabled) return;
    _log('phase', <String, Object?>{
      'phase': phase,
      'elapsed_ms': _sinceMain.elapsedMilliseconds,
      ...extras,
    });
  }

  void attachFrameMetrics() {
    if (!enabled || _frameCallbackAttached) return;
    _frameCallbackAttached = true;
    WidgetsBinding.instance.addTimingsCallback(_onFrameTimings);
  }

  void resetRuntimeStats({bool clearNetwork = true}) {
    if (!enabled) return;
    _firstFrameSeen = false;
    _frameCount = 0;
    _jankFrameCount = 0;
    _worstFrameMs = 0;
    _totalBuildMs = 0;
    _totalRasterMs = 0;
    if (clearNetwork) {
      _networkSequence = 0;
      _networkSamples.clear();
      _inFlightRequests.clear();
    }
    _log('session_reset', <String, Object?>{
      'elapsed_since_main_ms': _sinceMain.elapsedMilliseconds,
      'clear_network': clearNetwork,
    });
  }

  String beginNetworkRequest({
    required String method,
    required Uri uri,
    int? requestBytes,
  }) {
    final requestId = 'req_${++_networkSequence}';
    if (!enabled) return requestId;
    _inFlightRequests[requestId] = _NetworkStart(
      method: method,
      uri: uri.toString(),
      startedAt: Stopwatch()..start(),
      requestBytes: requestBytes,
    );
    _log('network_start', <String, Object?>{
      'request_id': requestId,
      'method': method,
      'uri': uri.toString(),
      'request_bytes': requestBytes,
    });
    return requestId;
  }

  void endNetworkRequest({
    required String requestId,
    required int? statusCode,
    required int? responseBytes,
    String? error,
  }) {
    if (!enabled) return;
    final started = _inFlightRequests.remove(requestId);
    if (started == null) return;
    final elapsedMs = started.startedAt.elapsedMicroseconds / 1000.0;
    final sample = _NetworkSample(
      method: started.method,
      uri: started.uri,
      elapsedMs: elapsedMs,
      statusCode: statusCode,
      responseBytes: responseBytes,
      requestBytes: started.requestBytes,
      error: error,
    );
    _networkSamples.add(sample);

    _log('network_end', <String, Object?>{
      'request_id': requestId,
      'method': sample.method,
      'uri': sample.uri,
      'elapsed_ms': sample.elapsedMs.toStringAsFixed(1),
      'status_code': sample.statusCode,
      'request_bytes': sample.requestBytes,
      'response_bytes': sample.responseBytes,
      'error': sample.error,
    });
  }

  Map<String, Object?> snapshotSummary({required String reason}) {
    final frameCount = _frameCount;
    final jankCount = _jankFrameCount;
    final jankRatio = frameCount == 0 ? 0 : jankCount / frameCount;
    final averageBuildMs = frameCount == 0 ? 0 : _totalBuildMs / frameCount;
    final averageRasterMs = frameCount == 0 ? 0 : _totalRasterMs / frameCount;

    final elapsed = _networkSamples.map((e) => e.elapsedMs).toList()..sort();
    final errorCount = _networkSamples.where((e) => e.error != null).length;
    final p50 = _percentile(elapsed, 0.50);
    final p95 = _percentile(elapsed, 0.95);

    final slowest = _networkSamples.toList()
      ..sort((a, b) => b.elapsedMs.compareTo(a.elapsedMs));

    return <String, Object?>{
      'reason': reason,
      'elapsed_since_main_ms': _sinceMain.elapsedMilliseconds,
      'frames': <String, Object?>{
        'frame_count': frameCount,
        'jank_count_16ms': jankCount,
        'jank_ratio_16ms': double.parse(jankRatio.toStringAsFixed(4)),
        'worst_frame_ms': double.parse(_worstFrameMs.toStringAsFixed(2)),
        'avg_build_ms': double.parse(averageBuildMs.toStringAsFixed(2)),
        'avg_raster_ms': double.parse(averageRasterMs.toStringAsFixed(2)),
      },
      'network': <String, Object?>{
        'request_count': _networkSamples.length,
        'error_count': errorCount,
        'p50_ms': double.parse(p50.toStringAsFixed(2)),
        'p95_ms': double.parse(p95.toStringAsFixed(2)),
        'slowest': slowest
            .take(5)
            .map(
              (sample) => <String, Object?>{
                'method': sample.method,
                'uri': sample.uri,
                'elapsed_ms': double.parse(sample.elapsedMs.toStringAsFixed(2)),
                'status_code': sample.statusCode,
                'error': sample.error,
              },
            )
            .toList(),
      },
    };
  }

  void dumpSummary({required String reason}) {
    if (!enabled) return;
    _log('summary', snapshotSummary(reason: reason));
  }

  void _onFrameTimings(List<FrameTiming> timings) {
    if (!enabled) return;
    for (final timing in timings) {
      _frameCount += 1;

      final totalMs = timing.totalSpan.inMicroseconds / 1000.0;
      final buildMs = timing.buildDuration.inMicroseconds / 1000.0;
      final rasterMs = timing.rasterDuration.inMicroseconds / 1000.0;

      _totalBuildMs += buildMs;
      _totalRasterMs += rasterMs;
      if (totalMs > _worstFrameMs) {
        _worstFrameMs = totalMs;
      }
      if (totalMs > 16.67) {
        _jankFrameCount += 1;
      }

      if (!_firstFrameSeen) {
        _firstFrameSeen = true;
        _log('first_frame', <String, Object?>{
          'elapsed_since_main_ms': _sinceMain.elapsedMilliseconds,
          'build_ms': double.parse(buildMs.toStringAsFixed(2)),
          'raster_ms': double.parse(rasterMs.toStringAsFixed(2)),
          'total_ms': double.parse(totalMs.toStringAsFixed(2)),
        });
      }
    }
  }

  void _log(String event, Map<String, Object?> payload) {
    final line = jsonEncode(<String, Object?>{
      'event': event,
      'timestamp_ms': DateTime.now().millisecondsSinceEpoch,
      ...payload,
    });
    debugPrint('[PERF] $line');
    developer.log(line, name: 'PerfProfiler');
  }

  double _percentile(List<double> values, double percentile) {
    if (values.isEmpty) return 0;
    final index = ((values.length - 1) * percentile).round();
    return values[index];
  }
}

class _NetworkStart {
  _NetworkStart({
    required this.method,
    required this.uri,
    required this.startedAt,
    this.requestBytes,
  });

  final String method;
  final String uri;
  final Stopwatch startedAt;
  final int? requestBytes;
}

class _NetworkSample {
  _NetworkSample({
    required this.method,
    required this.uri,
    required this.elapsedMs,
    required this.statusCode,
    required this.responseBytes,
    required this.requestBytes,
    required this.error,
  });

  final String method;
  final String uri;
  final double elapsedMs;
  final int? statusCode;
  final int? responseBytes;
  final int? requestBytes;
  final String? error;
}
