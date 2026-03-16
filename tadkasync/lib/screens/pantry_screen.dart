import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/services.dart';
import '../state/app_state.dart';

class PantryScreen extends StatefulWidget {
  const PantryScreen({super.key});

  @override
  State<PantryScreen> createState() => _PantryScreenState();
}

class _PantryScreenState extends State<PantryScreen> {
  String _selectedCategory = 'All';

  Future<void> _addItem() async {
    String name = '';
    String category = 'Produce';
    String quantity = '';
    DateTime? expiryDate;
    final analytics = context.read<AnalyticsService>();

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom,
          left: 20,
          right: 20,
          top: 20,
        ),
        child: StatefulBuilder(
          builder: (context, setSheetState) => Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                "Add Pantry Item",
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 12),
              TextField(
                autofocus: true,
                decoration: const InputDecoration(
                  hintText: 'e.g., Basmati Rice',
                  border: OutlineInputBorder(),
                ),
                onChanged: (v) => name = v,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: category,
                items:
                    const [
                          'Produce',
                          'Spices',
                          'Dairy',
                          'Grains',
                          'Protein',
                          'Pantry',
                        ]
                        .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                        .toList(),
                onChanged: (v) {
                  if (v == null) return;
                  setSheetState(() => category = v);
                },
                decoration: const InputDecoration(border: OutlineInputBorder()),
              ),
              const SizedBox(height: 12),
              TextField(
                decoration: const InputDecoration(
                  hintText: 'Quantity (optional)',
                  border: OutlineInputBorder(),
                ),
                onChanged: (v) => quantity = v,
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: context,
                    initialDate: DateTime.now().add(const Duration(days: 3)),
                    firstDate: DateTime.now(),
                    lastDate: DateTime.now().add(const Duration(days: 365)),
                  );
                  if (picked != null) {
                    setSheetState(() => expiryDate = picked);
                  }
                },
                icon: const Icon(Icons.event),
                label: Text(
                  expiryDate == null
                      ? 'Set expiry date'
                      : 'Expiry: ${expiryDate!.month}/${expiryDate!.day}/${expiryDate!.year}',
                ),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () async {
                  if (name.trim().isEmpty) return;
                  final item = PantryItem(
                    id: DateTime.now().millisecondsSinceEpoch.toString(),
                    name: name.trim(),
                    category: category,
                    quantity: quantity.trim().isEmpty ? null : quantity.trim(),
                    expiryDate: expiryDate,
                  );
                  await context.read<AppState>().addPantryItem(item);
                  analytics.logEvent(
                    'pantry_item_add',
                    parameters: {'category': category},
                  );
                  HapticFeedback.lightImpact();
                  await _scheduleExpiryIfNeeded();
                  if (!mounted) return;
                  Navigator.of(this.context).pop();
                },
                child: const Text('Add to Pantry'),
              ),
              const SizedBox(height: 20),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _scheduleExpiryIfNeeded() async {
    final appState = context.read<AppState>();
    if (!appState.reminderSettings.pantryExpiryEnabled) return;
    await context.read<NotificationService>().schedulePantryExpiry(
      appState.pantry,
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = context.watch<AppState>().pantry;
    final categories = <String>{
      'All',
      ...items.map((e) => e.category),
      'Produce',
      'Spices',
      'Dairy',
      'Grains',
      'Protein',
      'Pantry',
    }.toList();
    final filtered = _selectedCategory == 'All'
        ? items
        : items.where((item) => item.category == _selectedCategory).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('My Pantry')),
      body: Column(
        children: [
          // Filter Chips (Material Design Pattern)
          SizedBox(
            height: 60,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              scrollDirection: Axis.horizontal,
              itemCount: categories.length,
              separatorBuilder: (context, index) => const SizedBox(width: 8),
              itemBuilder: (context, index) {
                final cat = categories[index];
                final isSelected = _selectedCategory == cat;
                return ChoiceChip(
                  label: Text(cat),
                  selected: isSelected,
                  onSelected: (selected) {
                    setState(() => _selectedCategory = cat);
                    context.read<AnalyticsService>().logEvent(
                      'pantry_filter',
                      parameters: {'category': cat},
                    );
                  },
                  selectedColor: Theme.of(
                    context,
                  ).primaryColor.withValues(alpha: 0.2),
                  labelStyle: TextStyle(
                    color: isSelected
                        ? Theme.of(context).primaryColor
                        : Theme.of(context).textTheme.bodyMedium?.color,
                    fontWeight: isSelected
                        ? FontWeight.bold
                        : FontWeight.normal,
                  ),
                );
              },
            ),
          ),

          // Pantry Grid
          Expanded(
            child: LayoutBuilder(
              builder: (context, constraints) {
                final estimated = (constraints.maxWidth / 160).floor();
                final crossAxisCount = estimated < 2
                    ? 2
                    : (estimated > 5 ? 5 : estimated);

                return GridView.builder(
                  padding: const EdgeInsets.all(16),
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: crossAxisCount,
                    childAspectRatio: 0.8,
                    mainAxisSpacing: 16,
                    crossAxisSpacing: 16,
                  ),
                  itemCount: filtered.length + 1,
                  itemBuilder: (context, index) {
                    if (index == filtered.length) {
                      return _buildAddItemCard(context);
                    }
                    return _buildPantryItem(filtered[index]);
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPantryItem(PantryItem item) {
    final icon = _iconForCategory(item.category);
    final expiry = item.expiryDate;
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 5,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 32, color: Theme.of(context).primaryColor),
          const SizedBox(height: 8),
          Text(item.name, style: Theme.of(context).textTheme.bodyMedium),
          if (expiry != null)
            Text(
              '${expiry.month}/${expiry.day}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
        ],
      ),
    );
  }

  Widget _buildAddItemCard(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: Colors.grey.withValues(alpha: 0.3),
          style: BorderStyle.solid,
        ),
      ),
      child: InkWell(
        onTap: () {
          context.read<AnalyticsService>().logEvent('pantry_add_open');
          _addItem();
        },
        borderRadius: BorderRadius.circular(16),
        child: const Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.add, size: 32, color: Colors.grey),
            SizedBox(height: 8),
            Text('Add', style: TextStyle(color: Colors.grey)),
          ],
        ),
      ),
    );
  }

  IconData _iconForCategory(String category) {
    switch (category.toLowerCase()) {
      case 'spices':
        return Icons.spa;
      case 'dairy':
        return Icons.water_drop;
      case 'grains':
        return Icons.grain;
      case 'protein':
        return Icons.set_meal;
      case 'produce':
        return Icons.circle;
      default:
        return Icons.kitchen;
    }
  }
}
