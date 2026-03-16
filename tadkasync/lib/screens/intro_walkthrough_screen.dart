import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../theme/app_theme.dart';

/// Intro walkthrough shown on first app launch.
/// Mirrors web's IntroWalkthrough.tsx with 3 slides.
class IntroWalkthroughScreen extends StatefulWidget {
  final VoidCallback onComplete;

  const IntroWalkthroughScreen({super.key, required this.onComplete});

  @override
  State<IntroWalkthroughScreen> createState() => _IntroWalkthroughScreenState();
}

class _IntroWalkthroughScreenState extends State<IntroWalkthroughScreen>
    with SingleTickerProviderStateMixin {
  int _currentStep = 0;
  late final PageController _pageController;
  late final AnimationController _iconAnimController;

  static const _slides = [
    _SlideData(
      icon: Icons.psychology,
      title: 'The Sous-Chef',
      desc:
          "I'm not just a recipe book. I understand your taste, your health, and your pantry.",
    ),
    _SlideData(
      icon: Icons.swipe,
      title: 'The Swipe',
      desc: "Swipe right on dishes you love. I'll remember every preference.",
    ),
    _SlideData(
      icon: Icons.calendar_today,
      title: 'The Plan',
      desc: "I'll curate your week and build your grocery list instantly.",
    ),
  ];

  @override
  void initState() {
    super.initState();
    _pageController = PageController();
    _iconAnimController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 600),
    )..forward();
  }

  @override
  void dispose() {
    _pageController.dispose();
    _iconAnimController.dispose();
    super.dispose();
  }

  void _goNext() {
    if (_currentStep < _slides.length - 1) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 400),
        curve: Curves.easeOutCubic,
      );
    } else {
      _markCompleteAndProceed();
    }
  }

  Future<void> _markCompleteAndProceed() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('intro_seen', true);
    widget.onComplete();
  }

  void _onPageChanged(int index) {
    setState(() => _currentStep = index);
    _iconAnimController.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: TadkaColors.green800,
      body: SafeArea(
        child: Stack(
          children: [


            // Main content
            Column(
              children: [
                const Spacer(flex: 2),
                // Animated Icon
                ScaleTransition(
                  scale: CurvedAnimation(
                    parent: _iconAnimController,
                    curve: Curves.easeOutBack,
                  ),
                  child: Container(
                    width: 96,
                    height: 96,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withValues(alpha: 0.1),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.2),
                      ),
                    ),
                    child: Icon(
                      _slides[_currentStep].icon,
                      size: 40,
                      color: TadkaColors.yellow400,
                    ),
                  ),
                ),
                const SizedBox(height: 48),
                // PageView for text
                SizedBox(
                  height: 160,
                  child: PageView.builder(
                    controller: _pageController,
                    onPageChanged: _onPageChanged,
                    itemCount: _slides.length,
                    itemBuilder: (context, index) {
                      final slide = _slides[index];
                      return Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 32),
                        child: Column(
                          children: [
                            Text(
                              slide.title,
                              style: const TextStyle(
                                fontFamily: 'Serif',
                                fontSize: 32,
                                fontWeight: FontWeight.bold,
                                color: TadkaColors.cream,
                              ),
                              textAlign: TextAlign.center,
                            ),
                            const SizedBox(height: 16),
                            Text(
                              slide.desc,
                              style: TextStyle(
                                fontSize: 16,
                                color: TadkaColors.cream.withValues(alpha: 0.7),
                                height: 1.5,
                              ),
                              textAlign: TextAlign.center,
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 24),
                // Progress dots
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(_slides.length, (i) {
                    final isActive = i == _currentStep;
                    return AnimatedContainer(
                      duration: const Duration(milliseconds: 300),
                      width: isActive ? 32 : 8,
                      height: 4,
                      margin: const EdgeInsets.symmetric(horizontal: 4),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(2),
                        color: isActive
                            ? TadkaColors.yellow400
                            : Colors.white.withValues(alpha: 0.2),
                      ),
                    );
                  }),
                ),
                const Spacer(flex: 3),
                // CTA Button
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 32),
                  child: SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _goNext,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: TadkaColors.cream,
                        foregroundColor: TadkaColors.green800,
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(999),
                        ),
                        elevation: 8,
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            _currentStep == _slides.length - 1
                                ? 'Enter Kitchen'
                                : 'Continue',
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.bold,
                              letterSpacing: 1.5,
                            ),
                          ),
                          const SizedBox(width: 8),
                          const Icon(Icons.arrow_forward, size: 16),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 48),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _SlideData {
  final IconData icon;
  final String title;
  final String desc;

  const _SlideData({
    required this.icon,
    required this.title,
    required this.desc,
  });
}

