import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/recommendation_trace_service.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';

class CookScreen extends StatefulWidget {
  final Dish dish;

  const CookScreen({super.key, required this.dish});

  @override
  State<CookScreen> createState() => _CookScreenState();
}

class _CookScreenState extends State<CookScreen> {
  int _currentStep = 0;
  Timer? _stepTimer;
  int _secondsRemaining = 0;
  bool _isTimerRunning = false;

  @override
  void initState() {
    super.initState();
    _checkStepForTimer();
  }

  @override
  void dispose() {
    _stepTimer?.cancel();
    super.dispose();
  }

  void _checkStepForTimer() {
    _stepTimer?.cancel();
    setState(() {
      _isTimerRunning = false;
      _secondsRemaining = 0;
    });

    if (widget.dish.instructions.isEmpty ||
        _currentStep >= widget.dish.instructions.length) {
      return;
    }

    final instruction = widget.dish.instructions[_currentStep];
    final minutesMatch = RegExp(
      r'(\d+)\s*(minutes|mins)',
    ).firstMatch(instruction.toLowerCase());

    if (minutesMatch != null) {
      final mins = int.tryParse(minutesMatch.group(1)!) ?? 0;
      if (mins > 0) {
        setState(() {
          _secondsRemaining = mins * 60;
        });
      }
    }
  }

  void _toggleTimer() {
    if (_isTimerRunning) {
      _stepTimer?.cancel();
      setState(() => _isTimerRunning = false);
    } else {
      setState(() => _isTimerRunning = true);
      _stepTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (_secondsRemaining > 0) {
          setState(() => _secondsRemaining--);
        } else {
          timer.cancel();
          setState(() => _isTimerRunning = false);
          _showTimerCompletion();
        }
      });
    }
  }

  void _showTimerCompletion() {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Step timer completed!'),
        backgroundColor: TadkaColors.green,
      ),
    );
  }

  String _formatTime(int seconds) {
    final mins = seconds ~/ 60;
    final secs = seconds % 60;
    return '${mins.toString().padLeft(2, '0')}:${secs.toString().padLeft(2, '0')}';
  }

  void _nextStep() {
    if (widget.dish.instructions.isEmpty) {
      _finishCooking();
      return;
    }
    if (_currentStep < widget.dish.instructions.length - 1) {
      setState(() {
        _currentStep++;
        _checkStepForTimer();
      });
    } else {
      _finishCooking();
    }
  }

  void _prevStep() {
    if (_currentStep > 0) {
      setState(() {
        _currentStep--;
        _checkStepForTimer();
      });
    }
  }

  void _finishCooking() {
    unawaited(context.read<AppState>().applyRecommendationOutcome(widget.dish, 'cooked'));
    unawaited(
      RecommendationTraceService.instance.recordOutcomeForDish(
        widget.dish,
        'cooked',
        extras: <String, Object?>{
          'instructionCount': widget.dish.instructions.length,
          'servings': widget.dish.servings,
        },
      ),
    );
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Great Job!'),
        content: const Text('You\'ve completed the recipe. Enjoy your meal!'),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.pop(context); // Close dialog
              Navigator.pop(context); // Exit CookScreen
            },
            child: const Text('DONE'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final totalSteps = widget.dish.instructions.length;
    final progress = (totalSteps > 0) ? (_currentStep + 1) / totalSteps : 0.0;
    final instruction = widget.dish.instructions.isNotEmpty
        ? widget.dish.instructions[_currentStep]
        : "No instructions available.";

    return Scaffold(
      backgroundColor: TadkaColors.backgroundLight,
      appBar: AppBar(
        title: Text(widget.dish.name.toUpperCase()),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.close),
          onPressed: () => Navigator.pop(context),
        ),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(4),
          child: LinearProgressIndicator(
            value: progress,
            backgroundColor: TadkaColors.ink200,
            valueColor: const AlwaysStoppedAnimation<Color>(
              TadkaColors.orange500,
            ),
          ),
        ),
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // --- Step Counter ---
              Text(
                'STEP ${_currentStep + 1} OF $totalSteps',
                style: const TextStyle(
                  fontFamily: 'RobotoMono',
                  fontWeight: FontWeight.bold,
                  fontSize: 14,
                  color: TadkaColors.orange500,
                  letterSpacing: 2.0,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 32),

              // --- Instruction Card ---
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(32),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(32),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.05),
                        blurRadius: 20,
                        offset: const Offset(0, 10),
                      ),
                    ],
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(
                        Icons.restaurant,
                        size: 48,
                        color: TadkaColors.ink200,
                      ),
                      const SizedBox(height: 32),
                      Text(
                        instruction,
                        style: const TextStyle(
                          fontSize: 22,
                          height: 1.5,
                          fontWeight: FontWeight.w500,
                          color: TadkaColors.ink900,
                        ),
                        textAlign: TextAlign.center,
                      ),

                      // --- Dynamic Timer ---
                      if (_secondsRemaining > 0) ...[
                        const SizedBox(height: 48),
                        GestureDetector(
                          onTap: _toggleTimer,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 24,
                              vertical: 12,
                            ),
                            decoration: BoxDecoration(
                              color: _isTimerRunning
                                  ? TadkaColors.green.withValues(alpha: 0.1)
                                  : Colors.grey.shade100,
                              borderRadius: BorderRadius.circular(100),
                              border: Border.all(
                                color: _isTimerRunning
                                    ? TadkaColors.green
                                    : Colors.grey.shade300,
                                width: 2,
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  _isTimerRunning
                                      ? Icons.pause
                                      : Icons.play_arrow,
                                  color: _isTimerRunning
                                      ? TadkaColors.green
                                      : TadkaColors.ink500,
                                ),
                                const SizedBox(width: 12),
                                Text(
                                  _formatTime(_secondsRemaining),
                                  style: TextStyle(
                                    fontFamily: 'RobotoMono',
                                    fontSize: 24,
                                    fontWeight: FontWeight.bold,
                                    color: _isTimerRunning
                                        ? TadkaColors.green
                                        : TadkaColors.ink900,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 32),

              // --- Controls ---
              Row(
                children: [
                  if (_currentStep > 0)
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _prevStep,
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 20),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                          ),
                          side: const BorderSide(color: TadkaColors.ink200),
                        ),
                        child: const Text(
                          'BACK',
                          style: TextStyle(
                            color: TadkaColors.ink500,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ),
                  if (_currentStep > 0) const SizedBox(width: 16),
                  Expanded(
                    flex: 2,
                    child: ElevatedButton(
                      onPressed: _nextStep,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: TadkaColors.ink900,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 20),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: Text(
                        _currentStep == totalSteps - 1 ? 'FINISH' : 'NEXT STEP',
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          letterSpacing: 1.2,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
