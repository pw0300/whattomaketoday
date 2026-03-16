import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:provider/provider.dart';
import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:firebase_core/firebase_core.dart';
import 'config/env.dart';
import 'services/services.dart';
import 'models/models.dart';
import 'screens/intro_walkthrough_screen.dart';
import 'state/app_state.dart';
import 'screens/onboarding_screen.dart';
import 'screens/main_screen.dart';
import 'screens/session_lock_screen.dart';
import 'theme/app_theme.dart';
import 'firebase_options.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  PerfProfiler.instance.attachFrameMetrics();
  PerfProfiler.instance.markPhase('startup_begin');
  PerfProfiler.instance.markPhase('main_entered');
  runApp(const InitializationApp());
}

class InitializationApp extends StatefulWidget {
  const InitializationApp({super.key});

  @override
  State<InitializationApp> createState() => _InitializationAppState();
}

class _InitializationAppState extends State<InitializationApp> {
  static const Duration _initTimeout = Duration(seconds: 8);
  static const Duration _appCheckTimeout = Duration(seconds: 6);
  bool _isInitialized = false;
  bool _introSeen = false;
  String? _initError;
  LocalStore? _localStore;
  NotificationService? _notificationService;
  late Completer<void> _firebaseInitCompleter;
  bool _firebaseInitStarted = false;
  bool _initializing = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_initializeApp());
    });
  }

  Future<void> _initializeApp() async {
    if (_initializing) return;
    _initializing = true;
    if (_initError != null || _isInitialized) {
      setState(() {
        _initError = null;
        _isInitialized = false;
      });
    }
    _firebaseInitCompleter = Completer<void>();
    _firebaseInitStarted = false;
    PerfProfiler.instance.markPhase('bootstrap_init_start');
    final localStoreFuture = LocalStore.create();
    unawaited(
      RecommendationConfigService.instance
          .ensureLoaded()
          .then((_) {
            PerfProfiler.instance.markPhase('recommendation_config_ready');
          })
          .catchError((Object error) {
            PerfProfiler.instance.markPhase(
              'recommendation_config_failed',
              extras: {'error': error.toString()},
            );
          }),
    );
    _scheduleFirebaseInit();

    try {
      final localStore = await localStoreFuture.timeout(_initTimeout);
      final introSeen = localStore.loadIntroSeenFlag();

      // Firebase now initializes entirely in the background so interactive splash is immediate.
      // App components are built to handle missing Firebase instances gracefully until ready.

      PerfProfiler.instance.markPhase('local_store_ready');
      PerfProfiler.instance.markPhase(
        'intro_seen_prefetched',
        extras: {'intro_seen': introSeen},
      );
      if (!mounted) return;
      setState(() {
        _localStore = localStore;
        _notificationService = NotificationService();
        _introSeen = introSeen;
        _isInitialized = true;
      });
      PerfProfiler.instance.markPhase('bootstrap_init_complete');
    } catch (e) {
      debugPrint('Initialization failed: $e');
      PerfProfiler.instance.markPhase(
        'bootstrap_init_failed',
        extras: {'error': e.toString()},
      );
      if (!mounted) return;
      setState(() {
        _initError = 'Initialization failed. Please try again.';
      });
    } finally {
      _initializing = false;
    }
  }

  void _scheduleFirebaseInit() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _startFirebaseInit();
    });
    PerfProfiler.instance.markPhase('firebase_init_scheduled');
  }

  Future<void> _startFirebaseInit() async {
    if (_firebaseInitStarted || _firebaseInitCompleter.isCompleted) return;
    _firebaseInitStarted = true;
    PerfProfiler.instance.markPhase('firebase_init_start');
    try {
      await Firebase.initializeApp(
        options: DefaultFirebaseOptions.currentPlatform,
      ).timeout(_initTimeout);
      PerfProfiler.instance.markPhase('firebase_initialized');
      if (AppEnv.enableAppCheck) {
        unawaited(_activateAppCheck());
        PerfProfiler.instance.markPhase('app_check_activation_started');
      } else {
        PerfProfiler.instance.markPhase('app_check_skipped');
      }
      _firebaseInitCompleter.complete();
    } catch (e) {
      if (!_firebaseInitCompleter.isCompleted) {
        _firebaseInitCompleter.completeError(e);
      }
      debugPrint('Firebase initialization failed: $e');
    }
  }

  Future<void> _activateAppCheck() async {
    const perfProfiling = bool.fromEnvironment(
      'PERF_PROFILING',
      defaultValue: false,
    );
    const useDebugProvider = kDebugMode || perfProfiling;
    try {
      await FirebaseAppCheck.instance
          .activate(
            providerAndroid: useDebugProvider
                ? const AndroidDebugProvider()
                : const AndroidPlayIntegrityProvider(),
            providerApple: useDebugProvider
                ? const AppleDebugProvider()
                : const AppleAppAttestWithDeviceCheckFallbackProvider(),
          )
          .timeout(_appCheckTimeout);
      PerfProfiler.instance.markPhase('app_check_activated');
    } on TimeoutException catch (_) {
      PerfProfiler.instance.markPhase('app_check_activation_timeout');
    } catch (e) {
      debugPrint('App Check activation failed: $e');
      PerfProfiler.instance.markPhase(
        'app_check_activation_failed',
        extras: {'error': e.toString()},
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_isInitialized) {
      return MaterialApp(
        title: 'TadkaSync',
        debugShowCheckedModeBanner: false,
        theme: ThemeData.light(),
        home: _BootstrapSplash(error: _initError, onRetry: _initializeApp),
      );
    }

    return MyApp(
      localStore: _localStore!,
      notificationService: _notificationService!,
      introSeen: _introSeen,
    );
  }
}

class _BootstrapSplash extends StatelessWidget {
  final String? error;
  final VoidCallback onRetry;

  const _BootstrapSplash({required this.error, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    const bgColor = Color(0xFFF8F5F2);
    return Scaffold(
      backgroundColor: bgColor,
      body: SafeArea(
        child: Center(
          child: _BootstrapContent(error: error, onRetry: onRetry),
        ),
      ),
    );
  }
}

class _BootstrapContent extends StatelessWidget {
  final String? error;
  final VoidCallback onRetry;

  const _BootstrapContent({required this.error, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    const primaryColor = Color(0xFF1A4D2E);
    const mutedColor = Color(0xFF6C6C6C);
    final errorMessage = error;

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.soup_kitchen, size: 80, color: primaryColor),
          const SizedBox(height: 24),
          const Text(
            'TadkaSync',
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w800, // Thicker font
              color: primaryColor,
              letterSpacing: -0.5,
            ),
          ),
          const SizedBox(height: 8),
          const Text(
            'Preparing your kitchen...',
            style: TextStyle(fontSize: 14, color: mutedColor),
          ),
          if (errorMessage != null) ...[
            const SizedBox(height: 24),
            Text(
              errorMessage,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.redAccent),
            ),
            const SizedBox(height: 16),
            GestureDetector(
              onTap: onRetry,
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: primaryColor,
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: [
                    BoxShadow(
                      color: primaryColor.withValues(alpha: 0.3),
                      blurRadius: 8,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: const Text(
                  'Retry',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class MyApp extends StatelessWidget {
  final LocalStore localStore;
  final NotificationService notificationService;
  final bool introSeen;
  const MyApp({
    super.key,
    required this.localStore,
    required this.notificationService,
    required this.introSeen,
  });

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<LocalStore>.value(value: localStore),
        Provider<NotificationService>.value(value: notificationService),
        Provider<HealthService>(create: (_) => HealthService()),
        ChangeNotifierProvider<AppState>(
          create: (_) => AppState(localStore)..load(),
        ),
        Provider<FirebaseService>(create: (_) => FirebaseService()),
        ProxyProvider2<LocalStore, FirebaseService, SyncOutboxService>(
          update: (_, store, firebase, previous) =>
              previous ?? SyncOutboxService(store, firebase),
        ),
        ProxyProvider<FirebaseService, ConsentService>(
          update: (_, firebase, _) => ConsentService(firebase),
        ),
        Provider<AnalyticsService>(create: (_) => AnalyticsService()),
        ProxyProvider2<FirebaseService, ConsentService, GeminiService>(
          update: (_, firebase, consent, _) =>
              GeminiService(firebase, consentService: consent),
        ),
      ],
      child: Consumer<AnalyticsService>(
        builder: (context, analytics, _) {
          return MaterialApp(
            title: 'TadkaSync',
            debugShowCheckedModeBanner: false,
            theme: TadkaTheme.lightTheme,
            darkTheme: TadkaTheme.darkTheme,
            themeMode:
                ThemeMode.light, // Force light for now as per user request
            navigatorObservers: [analytics.getObserver()],
            home: AppBootstrap(initialIntroSeen: introSeen),
          );
        },
      ),
    );
  }
}

class AppBootstrap extends StatefulWidget {
  final bool initialIntroSeen;

  const AppBootstrap({super.key, required this.initialIntroSeen});

  @override
  State<AppBootstrap> createState() => _AppBootstrapState();
}

class _AppBootstrapState extends State<AppBootstrap>
    with WidgetsBindingObserver {
  static const Duration _sessionLockTimeout = Duration(minutes: 5);
  bool _scheduled = false;
  bool _loggedLoaded = false;
  bool _setAnalyticsProps = false;
  bool _syncLoopStarted = false;
  late bool _introSeen;
  bool _sessionLocked = false;
  bool _cloudStatusActive = false;
  bool _cloudReady = true;
  int _pendingSyncTasks = 0;
  DateTime? _backgroundedAt;
  Timer? _syncTimer;
  Timer? _startupPerfDumpTimer;
  bool _startupPerfDumpScheduled = false;
  String? _lastSurfacePhase;
  String? _lastQueuedProfileSignature;

  @override
  void initState() {
    super.initState();
    _introSeen = widget.initialIntroSeen;
    WidgetsBinding.instance.addObserver(this);
    PerfProfiler.instance.markPhase('app_bootstrap_created');
    PerfProfiler.instance.markPhase(
      'intro_seen_loaded',
      extras: {'intro_seen': _introSeen},
    );
  }

  @override
  void dispose() {
    PerfProfiler.instance.dumpSummary(reason: 'app_bootstrap_dispose');
    _syncTimer?.cancel();
    _startupPerfDumpTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      if (_backgroundedAt != null &&
          DateTime.now().difference(_backgroundedAt!) >= _sessionLockTimeout) {
        setState(() {
          _sessionLocked = true;
        });
      }
      _backgroundedAt = null;
      unawaited(_processOutboxAndRefreshStatus());
    }
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached ||
        state == AppLifecycleState.inactive) {
      _backgroundedAt = DateTime.now();
      PerfProfiler.instance.dumpSummary(reason: 'lifecycle_${state.name}');
    }
  }

  Future<void> _scheduleNotifications(AppState state) async {
    final notifier = context.read<NotificationService>();
    try {
      await notifier.scheduleMealReminders(state.reminderSettings);
    } catch (e) {
      debugPrint('Meal reminder scheduling failed: $e');
    }

    if (!state.reminderSettings.pantryExpiryEnabled) return;

    try {
      await notifier.schedulePantryExpiry(state.pantry);
    } catch (e) {
      debugPrint('Pantry reminder scheduling failed: $e');
    }
  }

  bool _hasEnabledReminders(AppState state) {
    final settings = state.reminderSettings;
    return settings.mealRemindersEnabled || settings.pantryExpiryEnabled;
  }

  Future<bool> _shouldMaintainCloudSync() async {
    final consentService = context.read<ConsentService>();
    final outbox = context.read<SyncOutboxService>();
    final consent = await consentService.loadConsent();
    if (consentService.canCloudSync(consent)) {
      return true;
    }
    return outbox.hasPendingTasks();
  }

  Future<void> _queueProfileSyncIfNeeded(UserProfile profile) async {
    final signature = jsonEncode(profile.toJson());
    if (_lastQueuedProfileSignature == signature) {
      return;
    }

    final consentService = context.read<ConsentService>();
    final outbox = context.read<SyncOutboxService>();
    final consent = await consentService.loadConsent();
    if (!consentService.canCloudSync(consent)) {
      _lastQueuedProfileSignature = signature;
      return;
    }

    _lastQueuedProfileSignature = signature;
    await outbox.enqueueProfileSync(profile.toJson());
    if (_cloudReady) {
      unawaited(outbox.processPending(maxTasks: 1));
    }
    await outbox.refreshPendingCount();
  }

  Future<void> _processOutboxAndRefreshStatus() async {
    final outbox = context.read<SyncOutboxService>();
    final firebase = context.read<FirebaseService>();
    if (!await _shouldMaintainCloudSync()) {
      final pending = await outbox.refreshPendingCount();
      if (!mounted) return;
      if (!_cloudStatusActive && pending == _pendingSyncTasks) {
        return;
      }
      setState(() {
        _cloudStatusActive = false;
        _pendingSyncTasks = pending;
        _cloudReady = false;
      });
      return;
    }

    await outbox.processPending(maxTasks: 10);
    final pending = await outbox.refreshPendingCount();
    final cloudReady = await firebase.ensureReady();
    if (!mounted) return;
    if (
      _cloudStatusActive &&
      pending == _pendingSyncTasks &&
      cloudReady == _cloudReady
    ) {
      return;
    }
    setState(() {
      _cloudStatusActive = true;
      _pendingSyncTasks = pending;
      _cloudReady = cloudReady;
    });
  }

  void _startSyncLoop() {
    if (_syncLoopStarted) return;
    _syncLoopStarted = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_processOutboxAndRefreshStatus());
    });
    _syncTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (!mounted) return;
      unawaited(_processOutboxAndRefreshStatus());
    });
  }

  void _scheduleStartupPerfDump() {
    if (_startupPerfDumpScheduled || !PerfProfiler.instance.enabled) return;
    _startupPerfDumpScheduled = true;
    _startupPerfDumpTimer?.cancel();
    _startupPerfDumpTimer = Timer(const Duration(seconds: 20), () {
      PerfProfiler.instance.dumpSummary(reason: 'startup_window_20s');
    });
  }

  void _markSurfacePhase(String surface) {
    if (_lastSurfacePhase == surface) return;
    _lastSurfacePhase = surface;
    PerfProfiler.instance.markPhase('surface_$surface');
  }

  Widget _withCloudStatusBanner(Widget child) {
    final showBanner = _cloudStatusActive && (!_cloudReady || _pendingSyncTasks > 0);
    if (!showBanner) return child;
    final text = _pendingSyncTasks > 0
        ? 'Offline/local mode: $_pendingSyncTasks sync pending. Will retry automatically.'
        : 'Offline/local mode: Cloud services unavailable. Retrying in background.';
    return Stack(
      children: [
        child,
        IgnorePointer(
          child: SafeArea(
            child: Align(
              alignment: Alignment.topCenter,
              child: Container(
                margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xFF8C2D19),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  text,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Selector<
      AppState,
      ({bool isLoaded, UserProfile? profile, bool hasReminders})
    >(
      selector: (context, state) => (
        isLoaded: state.isLoaded,
        profile: state.profile,
        hasReminders: state.isLoaded && _hasEnabledReminders(state),
      ),
      builder: (_, data, _) {
        if (!data.isLoaded) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }

        if (!_loggedLoaded) {
          _loggedLoaded = true;
          PerfProfiler.instance.markPhase('app_state_loaded');
          PerfProfiler.instance.markPhase('startup_interactive');
          context.read<AnalyticsService>().logEvent('app_loaded');
          context.read<AnalyticsService>().logEvent('startup_interactive');
          _scheduleStartupPerfDump();
        }

        if (!_setAnalyticsProps) {
          _setAnalyticsProps = true;
          final platform = kIsWeb
              ? 'web'
              : switch (defaultTargetPlatform) {
                  TargetPlatform.android => 'android',
                  TargetPlatform.iOS => 'ios',
                  TargetPlatform.macOS => 'macos',
                  TargetPlatform.windows => 'windows',
                  TargetPlatform.linux => 'linux',
                  _ => 'unknown',
                };
          context.read<AnalyticsService>().setUserProperties({
            'client_platform': platform,
            'client_app': 'tadkasync_mobile',
          });
        }

        _startSyncLoop();

        final profileForSync = data.profile;
        if (profileForSync != null) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted) return;
            unawaited(_queueProfileSyncIfNeeded(profileForSync));
          });
        }

        if (!_scheduled && data.profile != null && data.hasReminders) {
          _scheduled = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted) return;
            unawaited(_scheduleNotifications(context.read<AppState>()));
          });
        }

        // Show intro walkthrough on first launch.
        if (!_introSeen) {
          _markSurfacePhase('intro_walkthrough');
          return _withCloudStatusBanner(
            IntroWalkthroughScreen(
              onComplete: () {
                setState(() {
                  _introSeen = true;
                });
              },
            ),
          );
        }

        final profile = data.profile;
        Widget screen;
        if (_sessionLocked && profile != null && profile.isOnboarded) {
          _markSurfacePhase('session_lock');
          screen = SessionLockScreen(
            onUnlock: () {
              setState(() {
                _sessionLocked = false;
              });
            },
          );
        } else if (profile == null || !profile.isOnboarded) {
          _markSurfacePhase('onboarding');
          screen = const OnboardingScreen();
        } else {
          _markSurfacePhase('main');
          screen = MainScreen(userProfile: profile);
        }
        return _withCloudStatusBanner(screen);
      },
    );
  }
}








