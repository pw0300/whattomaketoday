import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import '../state/app_state.dart';
import '../services/services.dart';
import '../models/models.dart';

class ReceiptScreen extends StatefulWidget {
  const ReceiptScreen({super.key});

  @override
  State<ReceiptScreen> createState() => _ReceiptScreenState();
}

class _ReceiptScreenState extends State<ReceiptScreen> {
  String? _instructions;
  bool _isGenerating = false;

  Future<void> _generateInstructions() async {
    final appState = context.read<AppState>();
    final gemini = context.read<GeminiService>();
    final profile = appState.profile;

    if (profile == null) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please complete your profile first.')),
        );
      }
      return;
    }

    setState(() => _isGenerating = true);

    try {
      final msg = await gemini.generateCookInstructions(
        appState.mealPlan,
        profile,
      );
      if (mounted) {
        setState(() {
          _instructions = msg;
          _isGenerating = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isGenerating = false);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Failed to generate instructions.')),
        );
      }
    }
  }

  void _shareReceipt() {
    if (_instructions == null) return;
    SharePlus.instance.share(ShareParams(text: _instructions!));
  }

  @override
  Widget build(BuildContext context) {
    final appState = context.watch<AppState>();
    final plan = appState.mealPlan;
    final shoppingList = appState.shoppingList;

    return Scaffold(
      backgroundColor: const Color(0xFFF4F1EA), // Thermal paper beige
      appBar: AppBar(
        title: const Text(
          'Weekly Receipt',
          style: TextStyle(fontFamily: 'monospace'),
        ),
        backgroundColor: Colors.transparent,
        elevation: 0,
        foregroundColor: Colors.black87,
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: Container(
            constraints: const BoxConstraints(maxWidth: 500),
            decoration: BoxDecoration(
              color: Colors.white,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.05),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              children: [
                _buildHeader(),
                const _DashedDivider(),
                _buildSection('SERVICE ROTATION', _buildPlanSummary(plan)),
                const _DashedDivider(),
                _buildSection(
                  'PROCUREMENT LIST',
                  _buildShoppingSummary(shoppingList),
                ),
                const _DashedDivider(),
                _buildSection('MAID INSTRUCTIONS', _buildInstructionsSection()),
                _buildFooter(),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: _instructions != null
          ? SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: ElevatedButton.icon(
                  onPressed: _shareReceipt,
                  icon: const Icon(Icons.share),
                  label: const Text('SHARE WITH COOK'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.black87,
                    foregroundColor: Colors.white,
                    minimumSize: const Size(double.infinity, 54),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(0),
                    ),
                  ),
                ),
              ),
            )
          : null,
    );
  }

  Widget _buildHeader() {
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        children: [
          const Text(
            'TADKASYNC',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.bold,
              letterSpacing: 4,
              fontFamily: 'monospace',
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'GENERATED: ${DateTime.now().toString().split(' ')[0]}',
            style: const TextStyle(fontSize: 10, fontFamily: 'monospace'),
          ),
        ],
      ),
    );
  }

  Widget _buildSection(String title, Widget content) {
    return Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 12,
              letterSpacing: 1.5,
              fontFamily: 'monospace',
            ),
          ),
          const SizedBox(height: 12),
          content,
        ],
      ),
    );
  }

  Widget _buildPlanSummary(List<DayPlan> plan) {
    final activeDays = plan.where((d) => d.lunch != null || d.dinner != null);
    if (activeDays.isEmpty) {
      return const Text(
        'NO MEALS PLANNED',
        style: TextStyle(fontFamily: 'monospace', fontSize: 13),
      );
    }

    return Column(
      children: activeDays.map((day) {
        return Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 40,
                child: Text(
                  day.day.substring(0, 3).toUpperCase(),
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                    fontFamily: 'monospace',
                  ),
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (day.lunch != null)
                      Text(
                        'L: ${day.lunch!.localName}',
                        style: const TextStyle(
                          fontSize: 13,
                          fontFamily: 'monospace',
                        ),
                      ),
                    if (day.dinner != null)
                      Text(
                        'D: ${day.dinner!.localName}',
                        style: const TextStyle(
                          fontSize: 13,
                          fontFamily: 'monospace',
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _buildShoppingSummary(List<ShoppingItem> items) {
    if (items.isEmpty) {
      return const Text(
        'PANTRY FULL',
        style: TextStyle(fontFamily: 'monospace', fontSize: 13),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children:
          items.take(10).map((item) {
            return Text(
              '- ${item.name.toUpperCase()}',
              style: const TextStyle(fontSize: 13, fontFamily: 'monospace'),
            );
          }).toList() +
          (items.length > 10
              ? [const Text('...', style: TextStyle(fontFamily: 'monospace'))]
              : []),
    );
  }

  Widget _buildInstructionsSection() {
    if (_isGenerating) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: CircularProgressIndicator(
            strokeWidth: 2,
            color: Colors.black87,
          ),
        ),
      );
    }

    if (_instructions == null) {
      return Center(
        child: TextButton(
          onPressed: _generateInstructions,
          child: const Text(
            '[ GENERATE HINGLISH MESSAGE ]',
            style: TextStyle(
              color: Colors.black87,
              decoration: TextDecoration.underline,
              fontFamily: 'monospace',
            ),
          ),
        ),
      );
    }

    return Text(
      _instructions!,
      style: const TextStyle(
        fontSize: 13,
        fontFamily: 'monospace',
        height: 1.4,
      ),
    );
  }

  Widget _buildFooter() {
    return const Padding(
      padding: EdgeInsets.all(24),
      child: Column(
        children: [
          _DashedDivider(),
          SizedBox(height: 16),
          Text(
            'HAPPY COOKING',
            style: TextStyle(
              letterSpacing: 2,
              fontFamily: 'monospace',
              fontWeight: FontWeight.bold,
            ),
          ),
          SizedBox(height: 8),
          Text(
            '*** THANK YOU ***',
            style: TextStyle(fontSize: 10, fontFamily: 'monospace'),
          ),
          SizedBox(height: 24),
        ],
      ),
    );
  }
}

class _DashedDivider extends StatelessWidget {
  const _DashedDivider();

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final boxWidth = constraints.constrainWidth();
        const dashWidth = 5.0;
        final dashCount = (boxWidth / (2 * dashWidth)).floor();
        return Flex(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          direction: Axis.horizontal,
          children: List.generate(dashCount, (_) {
            return const SizedBox(
              width: dashWidth,
              height: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(color: Colors.black26),
              ),
            );
          }),
        );
      },
    );
  }
}
