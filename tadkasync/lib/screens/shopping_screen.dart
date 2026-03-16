import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import '../state/app_state.dart';
import '../services/services.dart';
import '../models/models.dart';
import '../theme/app_theme.dart';

class ShoppingScreen extends StatefulWidget {
  const ShoppingScreen({super.key});

  @override
  State<ShoppingScreen> createState() => _ShoppingScreenState();
}

class _ShoppingScreenState extends State<ShoppingScreen> {
  IngredientCategory _selectedCategory = IngredientCategory.pantry;

  void _addItem() {
    String newItem = '';
    final analytics = context.read<AnalyticsService>();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => StatefulBuilder(
        builder: (context, setModalState) => Container(
          decoration: const BoxDecoration(
            color: TadkaColors.surfaceLight,
            borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
          ),
          padding: EdgeInsets.only(
            bottom: MediaQuery.of(context).viewInsets.bottom + 24,
            left: 24,
            right: 24,
            top: 24,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                "Add Grocery Item",
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 16),
              TextField(
                autofocus: true,
                style: const TextStyle(fontSize: 18),
                decoration: InputDecoration(
                  hintText: 'e.g., Basmati Rice',
                  filled: true,
                  fillColor: Colors.grey.shade50,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                    borderSide: BorderSide.none,
                  ),
                ),
                onChanged: (v) => newItem = v,
                onSubmitted: (_) {
                  final value = newItem.trim();
                  if (value.isNotEmpty) {
                    context.read<AppState>().addShoppingItem(
                      value,
                      _selectedCategory,
                    );
                    analytics.logEvent('shopping_item_add');
                    HapticFeedback.lightImpact();
                    Navigator.pop(context);
                  }
                },
              ),
              const SizedBox(height: 20),
              const Text(
                'CATEGORY',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.2,
                  color: Colors.grey,
                ),
              ),
              const SizedBox(height: 8),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: IngredientCategory.values.map((cat) {
                    final isSelected = _selectedCategory == cat;
                    return Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(
                          cat.name[0].toUpperCase() + cat.name.substring(1),
                        ),
                        selected: isSelected,
                        onSelected: (selected) {
                          if (selected) {
                            setModalState(() => _selectedCategory = cat);
                            setState(() => _selectedCategory = cat);
                          }
                        },
                      ),
                    );
                  }).toList(),
                ),
              ),
              const SizedBox(height: 24),
              ElevatedButton(
                onPressed: () {
                  final value = newItem.trim();
                  if (value.isNotEmpty) {
                    context.read<AppState>().addShoppingItem(
                      value,
                      _selectedCategory,
                    );
                    analytics.logEvent('shopping_item_add');
                    HapticFeedback.lightImpact();
                    Navigator.pop(context);
                  }
                },
                child: const Text("Add to List"),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = context.watch<AppState>();
    final manualItems = appState.shoppingList;
    final derivedItems = _derivedItemsFor(appState);
    final shareableItems = <ShoppingItem>[...manualItems, ...derivedItems];
    final rows = <_ShoppingListRow>[
      ..._buildRowsForItems(manualItems),
      if (derivedItems.isNotEmpty && manualItems.isNotEmpty)
        const _ShoppingListRow.section('From your meal plan'),
      ..._buildRowsForItems(derivedItems, isDerived: true),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Shopping List'),
        actions: [
          IconButton(
            icon: const Icon(Icons.share_outlined),
            onPressed: () {
              if (shareableItems.isEmpty) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Your list is empty')),
                );
                return;
              }
              context.read<AnalyticsService>().logEvent('shopping_share');

              final groupedItems = <IngredientCategory, List<ShoppingItem>>{};
              for (final item in shareableItems) {
                groupedItems.putIfAbsent(item.category, () => []).add(item);
              }
              final categories = groupedItems.keys.toList()
                ..sort((a, b) => a.index.compareTo(b.index));
              final buffer = StringBuffer('TadkaSync Grocery List:\n\n');
              for (final cat in categories) {
                buffer.writeln('--- ${cat.name.toUpperCase()} ---');
                for (final item in groupedItems[cat]!) {
                  buffer.writeln(
                    '${item.isChecked ? '[x]' : '[ ]'} ${item.name}',
                  );
                }
                buffer.writeln();
              }
              SharePlus.instance.share(ShareParams(text: buffer.toString()));
            },
          ),
        ],
      ),
      body: shareableItems.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.shopping_bag_outlined,
                    size: 80,
                    color: Theme.of(context).disabledColor,
                  ),
                  const SizedBox(height: 16),
                  Text(
                    "Your list is empty",
                    style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                      color: Theme.of(context).disabledColor,
                    ),
                  ),
                ],
              ),
            )
          : ListView.builder(
              padding: const EdgeInsets.only(bottom: 100),
              itemCount: rows.length,
              itemBuilder: (context, index) {
                final row = rows[index];
                if (row.sectionTitle != null) {
                  return _buildGeneratedSectionHeader(row.sectionTitle!);
                }
                if (row.category != null) {
                  return _buildCategoryHeader(row.category!);
                }
                if (row.item == null) return const SizedBox.shrink();
                if (row.isDerived) {
                  return _buildDerivedShoppingItem(context, row.item!);
                }
                return _buildShoppingItem(context, row.item!);
              },
            ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _addItem,
        icon: const Icon(Icons.add),
        label: const Text("Add Item"),
        backgroundColor: TadkaColors.orange500,
        foregroundColor: Colors.white,
      ),
    );
  }

  Widget _buildCategoryHeader(IngredientCategory cat) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
      child: Text(
        cat.name.toUpperCase(),
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.bold,
          color: TadkaColors.orange600,
          letterSpacing: 1.2,
        ),
      ),
    );
  }

  Widget _buildGeneratedSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 8),
      child: Container(
        decoration: BoxDecoration(
          color: TadkaColors.orange500.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(16),
        ),
        padding: const EdgeInsets.all(14),
        child: Text(
          title,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: TadkaColors.orange600,
          ),
        ),
      ),
    );
  }

  Widget _buildShoppingItem(BuildContext context, ShoppingItem item) {
    return Dismissible(
      key: Key(item.id),
      direction: DismissDirection.endToStart,
      background: Container(
        color: TadkaColors.red.withValues(alpha: 0.1),
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: 20),
        child: const Icon(Icons.delete_outline, color: TadkaColors.red),
      ),
      onDismissed: (_) {
        final appState = context.read<AppState>();
        final analytics = context.read<AnalyticsService>();
        final messenger = ScaffoldMessenger.of(context);
        final originalIndex = appState.shoppingList.indexWhere(
          (current) => current.id == item.id,
        );

        appState.removeShoppingItem(item.id);
        analytics.logEvent('shopping_item_remove');
        HapticFeedback.selectionClick();
        messenger.hideCurrentSnackBar();
        messenger.showSnackBar(
          SnackBar(
            content: Text('${item.name} removed'),
            duration: const Duration(seconds: 4),
            action: SnackBarAction(
              label: 'UNDO',
              onPressed: () {
                appState.restoreShoppingItem(
                  item,
                  index: originalIndex >= 0 ? originalIndex : null,
                );
                analytics.logEvent('shopping_item_remove_undo');
              },
            ),
          ),
        );
      },
      child: CheckboxListTile(
        controlAffinity: ListTileControlAffinity.leading,
        value: item.isChecked,
        onChanged: (val) {
          context.read<AppState>().toggleShoppingItem(item.id);
          context.read<AnalyticsService>().logEvent('shopping_item_toggle');
          HapticFeedback.lightImpact();
        },
        title: Text(
          item.name,
          style: TextStyle(
            decoration: item.isChecked ? TextDecoration.lineThrough : null,
            color: item.isChecked ? Colors.grey : null,
            fontSize: 16,
          ),
        ),
      ),
    );
  }

  Widget _buildDerivedShoppingItem(BuildContext context, ShoppingItem item) {
    return ListTile(
      leading: const Icon(Icons.auto_awesome_outlined),
      title: Text(item.name),
      subtitle: const Text('Generated from your planned meals'),
    );
  }

  List<ShoppingItem> _derivedItemsFor(AppState appState) {
    final manualKeys = appState.shoppingList
        .map((item) => _shoppingKey(item))
        .toSet();
    return appState.derivedShoppingList
        .where((item) => !manualKeys.contains(_shoppingKey(item)))
        .toList(growable: false);
  }

  List<_ShoppingListRow> _buildRowsForItems(
    List<ShoppingItem> items, {
    bool isDerived = false,
  }) {
    final groupedItems = <IngredientCategory, List<ShoppingItem>>{};
    for (final item in items) {
      groupedItems.putIfAbsent(item.category, () => []).add(item);
    }
    final categories = groupedItems.keys.toList()
      ..sort((a, b) => a.index.compareTo(b.index));

    final rows = <_ShoppingListRow>[];
    for (final category in categories) {
      rows.add(_ShoppingListRow.header(category));
      final categoryItems = groupedItems[category]!
        ..sort((left, right) => left.name.compareTo(right.name));
      for (final item in categoryItems) {
        rows.add(_ShoppingListRow.item(item, isDerived: isDerived));
      }
    }
    return rows;
  }

  String _shoppingKey(ShoppingItem item) {
    return '${item.category.name}:${item.name.trim().toLowerCase()}';
  }
}

class _ShoppingListRow {
  final String? sectionTitle;
  final IngredientCategory? category;
  final ShoppingItem? item;
  final bool isDerived;

  const _ShoppingListRow.section(this.sectionTitle)
    : category = null,
      item = null,
      isDerived = false;

  const _ShoppingListRow.header(this.category)
    : sectionTitle = null,
      item = null,
      isDerived = false;

  const _ShoppingListRow.item(this.item, {this.isDerived = false})
    : sectionTitle = null,
      category = null;
}
