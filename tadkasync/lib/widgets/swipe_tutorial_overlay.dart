import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Tutorial overlay shown on first swipe screen load.
/// Demonstrates swipe gestures: Right=Like, Left=Pass, Up=Staple.
class SwipeTutorialOverlay extends StatefulWidget {
  final VoidCallback onDismiss;

  const SwipeTutorialOverlay({super.key, required this.onDismiss});

  @override
  State<SwipeTutorialOverlay> createState() => _SwipeTutorialOverlayState();
}

class _SwipeTutorialOverlayState extends State<SwipeTutorialOverlay>
    with TickerProviderStateMixin {
  late final AnimationController _handController;
  late final AnimationController _fadeController;
  int _handCycles = 0;

  @override
  void initState() {
    super.initState();
    _handController =
        AnimationController(
          vsync: this,
          duration: const Duration(milliseconds: 2200),
        )..addStatusListener((status) {
          if (status != AnimationStatus.completed || !mounted) {
            return;
          }
          _handCycles += 1;
          if (_handCycles >= 2) {
            return;
          }
          _handController.forward(from: 0);
        });
    _handController.forward();
    _fadeController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 300),
    )..forward();
  }

  @override
  void dispose() {
    _handController.dispose();
    _fadeController.dispose();
    super.dispose();
  }

  void _handleDismiss() {
    if (_fadeController.status == AnimationStatus.reverse ||
        _fadeController.status == AnimationStatus.dismissed) {
      return;
    }
    _fadeController.reverse().then((_) {
      if (mounted) {
        widget.onDismiss();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final screenSize = MediaQuery.sizeOf(context);
    final compactLayout = screenSize.height < 700 || screenSize.width < 360;

    return FadeTransition(
      opacity: _fadeController,
      child: GestureDetector(
        onTap: _handleDismiss,
        behavior: HitTestBehavior.opaque,
        child: ColoredBox(
          color: Colors.black.withValues(alpha: 0.65),
          child: SafeArea(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                // Animated Hand with Gesture Hints
                RepaintBoundary(
                  child: SizedBox(
                    height: compactLayout ? 172 : 200,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        // Hand icon that sways
                        AnimatedBuilder(
                          animation: _handController,
                          builder: (context, child) {
                            final progress = _handController.value;
                            double dx = 0;
                            if (progress < 0.25) {
                              dx = progress * 4 * 34;
                            } else if (progress < 0.5) {
                              dx = (0.5 - progress) * 4 * 34;
                            } else if (progress < 0.75) {
                              dx = -(progress - 0.5) * 4 * 34;
                            } else {
                              dx = -(1 - progress) * 4 * 34;
                            }
                            return Transform.translate(
                              offset: Offset(dx, 0),
                              child: Icon(
                                Icons.pan_tool,
                                size: compactLayout ? 56 : 64,
                                color: Colors.white,
                              ),
                            );
                          },
                        ),
                        // Like hint (right)
                        Positioned(
                          right: compactLayout ? 24 : 32,
                          child: _GestureHint(
                            animation: _handController,
                            delayFraction: 0.0,
                            icon: Icons.favorite,
                            label: 'LIKE',
                            color: Colors.green,
                            compactLayout: compactLayout,
                          ),
                        ),
                        // Pass hint (left)
                        Positioned(
                          left: compactLayout ? 24 : 32,
                          child: _GestureHint(
                            animation: _handController,
                            delayFraction: 0.5,
                            icon: Icons.close,
                            label: 'PASS',
                            color: Colors.red,
                            compactLayout: compactLayout,
                          ),
                        ),
                        // Staple hint (up)
                        Positioned(
                          top: 0,
                          child: _GestureHint(
                            animation: _handController,
                            delayFraction: 0.25,
                            icon: Icons.star,
                            label: 'STAPLE',
                            color: TadkaColors.yellow,
                            compactLayout: compactLayout,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                SizedBox(height: compactLayout ? 20 : 32),
                // Title
                Text(
                  'HOW IT WORKS',
                  style: TextStyle(
                    fontSize: compactLayout ? 24 : 28,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                    letterSpacing: -0.5,
                  ),
                ),
                const SizedBox(height: 16),
                // Instructions
                RichText(
                  textAlign: TextAlign.center,
                  text: TextSpan(
                    style: TextStyle(
                      fontSize: 14,
                      height: 1.8,
                      color: Colors.white.withValues(alpha: 0.6),
                    ),
                    children: const [
                      TextSpan(text: 'Swipe '),
                      TextSpan(
                        text: 'Right',
                        style: TextStyle(
                          color: Colors.green,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      TextSpan(text: ' to add.\n'),
                      TextSpan(text: 'Swipe '),
                      TextSpan(
                        text: 'Left',
                        style: TextStyle(
                          color: Colors.red,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      TextSpan(text: ' to pass.\n'),
                      TextSpan(text: 'Swipe '),
                      TextSpan(
                        text: 'Up',
                        style: TextStyle(
                          color: Color(0xFFFBBF24), // amber
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      TextSpan(text: ' to staple.'),
                    ],
                  ),
                ),
                SizedBox(height: compactLayout ? 28 : 48),
                // Dismiss button
                OutlinedButton(
                  onPressed: _handleDismiss,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: BorderSide(
                      color: Colors.white.withValues(alpha: 0.2),
                    ),
                    backgroundColor: Colors.white.withValues(alpha: 0.1),
                    padding: EdgeInsets.symmetric(
                      horizontal: compactLayout ? 30 : 40,
                      vertical: compactLayout ? 14 : 16,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  child: const Text(
                    'GOT IT',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      letterSpacing: 2,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _GestureHint extends StatelessWidget {
  final Animation<double> animation;
  final double delayFraction;
  final IconData icon;
  final String label;
  final Color color;
  final bool compactLayout;

  const _GestureHint({
    required this.animation,
    required this.delayFraction,
    required this.icon,
    required this.label,
    required this.color,
    required this.compactLayout,
  });

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: animation,
      builder: (context, child) {
        // Pulse opacity based on animation phase
        final phase = (animation.value + (1 - delayFraction)) % 1.0;
        final opacity = phase < 0.4
            ? (0.3 + 0.7 * (phase / 0.4))
            : (1.0 - 0.7 * ((phase - 0.4) / 0.6));
        return Opacity(
          opacity: opacity.clamp(0.3, 1.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: compactLayout ? 42 : 48,
                height: compactLayout ? 42 : 48,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: color.withValues(alpha: 0.2),
                  border: Border.all(color: color.withValues(alpha: 0.5)),
                ),
                child: Icon(icon, size: compactLayout ? 20 : 24, color: color),
              ),
              const SizedBox(height: 4),
              Text(
                label,
                style: TextStyle(
                  fontSize: compactLayout ? 9 : 10,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.5,
                  color: color,
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
