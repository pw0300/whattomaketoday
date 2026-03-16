import 'package:flutter/material.dart';
import 'package:tadkasync/theme/app_theme.dart';

class DishGenerationLoader extends StatefulWidget {
  final VoidCallback? onComplete;

  const DishGenerationLoader({super.key, this.onComplete});

  @override
  State<DishGenerationLoader> createState() => _DishGenerationLoaderState();
}

class _DishGenerationLoaderState extends State<DishGenerationLoader>
    with SingleTickerProviderStateMixin {
  int _currentStep = 0;

  // Steps matching SwipeDeck.tsx
  final List<Map<String, dynamic>> _steps = [
    {'label': "Looking for recipes", 'icon': Icons.language}, // Globe
    {
      'label': "Checking your diet",
      'icon': Icons.check_circle_outline,
    }, // PackageCheck
    {'label': "Finding good matches", 'icon': Icons.psychology}, // BrainCircuit
    {
      'label': "Checking pantry",
      'icon': Icons.shopping_basket,
    }, // ShoppingBasket
    {'label': "Preparing cards", 'icon': Icons.terminal}, // Terminal
  ];

  @override
  void initState() {
    super.initState();
    _startAnimation();
  }

  void _startAnimation() async {
    for (int i = 0; i < _steps.length; i++) {
      if (!mounted) return;
      setState(() => _currentStep = i);
      // Faster iteration for mobile responsiveness
      await Future.delayed(const Duration(milliseconds: 1500));
    }
    widget.onComplete?.call();
  }

  @override
  Widget build(BuildContext context) {
    final step = _steps[_currentStep];

    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          // Icon Container
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(50),
              border: Border.all(color: Colors.white.withValues(alpha: 0.2)),
            ),
            child: Icon(
              step['icon'] as IconData,
              size: 48,
              color: TadkaTheme.brandColor,
            ),
          ),
          const SizedBox(height: 24),

          // Label with Split Styles
          RichText(
            textAlign: TextAlign.center,
            text: TextSpan(
              style: const TextStyle(
                fontSize: 24,
                fontFamily: 'Plus Jakarta Sans', // Using app font
                color: Colors.black87,
                height: 1.2,
              ),
              children: [
                TextSpan(
                  text: '${(step['label'] as String).split(' ').first} ',
                  style: const TextStyle(fontWeight: FontWeight.w500),
                ),
                TextSpan(
                  text:
                      '${(step['label'] as String).split(' ').skip(1).join(' ')}...',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    color: TadkaTheme.brandColor, // Gradient effect simulation
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 20),

          // Progress Bar
          SizedBox(
            width: 200,
            child: LinearProgressIndicator(
              value: (_currentStep + 1) / _steps.length,
              backgroundColor: Colors.grey[200],
              valueColor: const AlwaysStoppedAnimation<Color>(
                TadkaTheme.brandColor,
              ),
              borderRadius: BorderRadius.circular(4),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            "AI Agent Working  ${(((_currentStep + 1) / _steps.length) * 100).toInt()}%",
            style: TextStyle(
              fontSize: 12,
              color: Colors.grey[600],
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}
