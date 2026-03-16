import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/services.dart';
import '../theme/app_theme.dart';
import '../screens/cook_screen.dart';

class DishDetailModal extends StatefulWidget {
  final Dish dish;
  final ValueChanged<Dish>? onSave;

  const DishDetailModal({super.key, required this.dish, this.onSave});

  @override
  State<DishDetailModal> createState() => _DishDetailModalState();
}

class _DishDetailModalState extends State<DishDetailModal> {
  late Dish _dish;
  bool _isLoadingDetails = false;
  int _servings = 1;
  int _selectedTab = 0; // 0: Recipe, 1: Notes
  final TextEditingController _notesController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _dish = widget.dish;
    _servings = widget.dish.servings ?? 1;
    _notesController.text = widget.dish.userNotes ?? '';

    if (_dish.ingredients.isEmpty) {
      _loadDetails();
    }
  }

  Future<void> _loadDetails() async {
    setState(() => _isLoadingDetails = true);
    try {
      final gemini = context.read<GeminiService>();
      final enriched = await gemini.enrichDishDetails(_dish);
      if (mounted) {
        setState(() {
          _dish = enriched;
          _isLoadingDetails = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isLoadingDetails = false);
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Failed to load details: $e')));
      }
    }
  }

  @override
  void dispose() {
    _notesController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
      ),
      height: MediaQuery.of(context).size.height * 0.85,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // --- Drag Handle ---
          Center(
            child: Container(
              margin: const EdgeInsets.only(top: 12),
              width: 48,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.grey.shade300,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),

          // --- Header ---
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 0),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        color: TadkaColors.ink900,
                        child: const Text(
                          'RECIPE',
                          style: TextStyle(
                            fontFamily: 'RobotoMono', // Monospace hint
                            color: Colors.white,
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _dish.name.toUpperCase(),
                        style: Theme.of(context).textTheme.displaySmall
                            ?.copyWith(
                              fontWeight: FontWeight.w900,
                              color: TadkaColors.ink900,
                              height: 1.0,
                            ),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _dish.localName,
                        style: const TextStyle(
                          fontFamily: 'Serif',
                          fontStyle: FontStyle.italic,
                          fontSize: 16,
                          color: TadkaColors.ink500,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close),
                  style: IconButton.styleFrom(
                    backgroundColor: Colors.grey.shade100,
                    foregroundColor: TadkaColors.ink900,
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 24),

          // --- Tab Bar ---
          Container(
            decoration: const BoxDecoration(
              border: Border(
                bottom: BorderSide(color: TadkaColors.ink900, width: 2),
              ),
            ),
            child: Row(
              children: [
                _buildTab(0, Icons.restaurant_menu, 'INGREDIENTS'),
                _buildTab(1, Icons.edit_note, 'NOTES'),
              ],
            ),
          ),

          // --- Tab Content ---
          Expanded(
            child: _selectedTab == 0 ? _buildRecipeTab() : _buildNotesTab(),
          ),
        ],
      ),
    );
  }

  Widget _buildTab(int index, IconData icon, String label) {
    final isSelected = _selectedTab == index;
    return Expanded(
      child: InkWell(
        onTap: () => setState(() => _selectedTab = index),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 16),
          color: isSelected ? TadkaColors.ink900 : Colors.white,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 16,
                color: isSelected ? Colors.white : Colors.grey,
              ),
              const SizedBox(width: 8),
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.0,
                  color: isSelected ? Colors.white : Colors.grey,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildRecipeTab() {
    if (_isLoadingDetails) {
      return const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CircularProgressIndicator(color: TadkaColors.orange500),
            SizedBox(height: 16),
            Text("Fetching ingredients..."),
          ],
        ),
      );
    }
    return SingleChildScrollView(
      physics: const BouncingScrollPhysics(),
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // --- Servings Scaler ---
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.blue.shade50,
              border: Border.all(color: Colors.blue.shade200),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Icon(Icons.people, size: 16, color: Colors.blue.shade800),
                    const SizedBox(width: 8),
                    Text(
                      'SERVINGS',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        color: Colors.blue.shade800,
                        letterSpacing: 1.0,
                      ),
                    ),
                  ],
                ),
                Row(
                  children: [1, 2, 4, 6]
                      .map(
                        (val) => Padding(
                          padding: const EdgeInsets.only(left: 4),
                          child: _buildServingButton(val),
                        ),
                      )
                      .toList(),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          // --- Ingredients List ---
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            color: Colors.grey.shade100,
            child: const Text(
              'INGREDIENTS',
              style: TextStyle(
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.0,
              ),
            ),
          ),
          const SizedBox(height: 12),
          ..._dish.ingredients.map(
            (ing) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Text(
                      ing.name,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                        color: TadkaColors.ink900,
                      ),
                    ),
                  ),
                  const SizedBox(width: 16),
                  Text(
                    _getScaledQuantity(ing.quantity, _servings),
                    style: TextStyle(
                      fontFamily: 'RobotoMono',
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      color: _servings > 1 ? Colors.blue.shade700 : Colors.grey,
                    ),
                  ),
                ],
              ),
            ),
          ),

          const Divider(height: 32),

          // --- Start Cooking CTA ---
          ElevatedButton.icon(
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (context) => CookScreen(dish: _dish),
                ),
              );
            },
            icon: const Icon(Icons.play_arrow),
            label: const Text('START COOKING'),
            style: ElevatedButton.styleFrom(
              backgroundColor: TadkaColors.orange500, // Fixed alias usage
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 16),
              textStyle: const TextStyle(
                fontWeight: FontWeight.bold,
                letterSpacing: 1.2,
              ),
            ),
          ),

          const SizedBox(height: 24),

          // --- Instructions Preview ---
          Opacity(
            opacity: 0.6,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  color: Colors.grey.shade100,
                  child: const Text(
                    'INSTRUCTIONS',
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                      letterSpacing: 1.0,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                if (_dish.instructions.isNotEmpty)
                  ..._dish.instructions
                      .take(3)
                      .indexed
                      .map(
                        (e) => Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 24,
                                height: 24,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  border: Border.all(
                                    color: TadkaColors.ink900,
                                    width: 2,
                                  ),
                                ),
                                child: Text(
                                  '${e.$1 + 1}',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  e.$2,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    height: 1.4,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      )
                else
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24.0),
                      child: Text("Start cooking to generate instructions!"),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildNotesTab() {
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'MY NOTES',
            style: TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 12,
              letterSpacing: 1.0,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'These notes will be saved for next time.',
            style: TextStyle(color: Colors.grey, fontSize: 12),
          ),
          const SizedBox(height: 16),
          Expanded(
            child: Container(
              padding: const EdgeInsets.all(16),
              color: TadkaColors.yellow.withValues(alpha: 0.1),
              child: TextField(
                controller: _notesController,
                maxLines: null,
                expands: true,
                decoration: const InputDecoration(
                  border: InputBorder.none,
                  hintText: 'e.g. Omit cilantro. Low sodium...',
                ),
                style: const TextStyle(fontSize: 14, height: 1.5),
              ),
            ),
          ),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            onPressed: () {
              setState(() {
                _dish = _dish.copyWith(userNotes: _notesController.text);
              });
              widget.onSave?.call(_dish);
              Navigator.pop(context);
            },
            icon: const Icon(Icons.save),
            label: const Text('SAVE NOTES'),
            style: ElevatedButton.styleFrom(
              backgroundColor: TadkaColors.ink900,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 16),
              textStyle: const TextStyle(
                fontWeight: FontWeight.bold,
                letterSpacing: 1.2,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildServingButton(int val) {
    final isSelected = _servings == val;
    return GestureDetector(
      onTap: () => setState(() => _servings = val),
      child: Container(
        width: 32,
        height: 32,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: isSelected ? Colors.blue.shade600 : Colors.white,
          border: Border.all(
            color: isSelected ? Colors.blue.shade600 : Colors.blue.shade200,
          ),
        ),
        child: Text(
          'x$val',
          style: TextStyle(
            color: isSelected ? Colors.white : Colors.blue.shade600,
            fontWeight: FontWeight.bold,
            fontSize: 12,
          ),
        ),
      ),
    );
  }

  String _getScaledQuantity(String originalQty, int scale) {
    if (scale == 1) return originalQty;
    // Simple regex to find number at start
    final regex = RegExp(r'^(\d+(\.\d+)?)');
    final match = regex.firstMatch(originalQty);
    if (match != null) {
      final numVal = double.tryParse(match.group(1)!);
      if (numVal != null) {
        final scaled = numVal * scale;
        // Remove .0 if integer
        final scaledStr = scaled % 1 == 0
            ? scaled.toInt().toString()
            : scaled.toStringAsFixed(1);
        return originalQty.replaceFirst(match.group(1)!, scaledStr);
      }
    }
    return originalQty; // Fallback
  }
}
