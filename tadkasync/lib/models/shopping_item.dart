import 'enums.dart';

class ShoppingItem {
  final String id;
  final String name;
  final bool isChecked;
  final IngredientCategory category;

  ShoppingItem({
    required this.id,
    required this.name,
    this.isChecked = false,
    this.category = IngredientCategory.pantry,
  });

  ShoppingItem copyWith({
    String? name,
    bool? isChecked,
    IngredientCategory? category,
  }) {
    return ShoppingItem(
      id: id,
      name: name ?? this.name,
      isChecked: isChecked ?? this.isChecked,
      category: category ?? this.category,
    );
  }

  factory ShoppingItem.fromJson(Map<String, dynamic> json) {
    return ShoppingItem(
      id: json['id'] as String,
      name: json['name'] as String,
      isChecked: (json['isChecked'] as bool?) ?? false,
      category: json['category'] != null
          ? IngredientCategory.values.firstWhere(
              (e) => e.name == json['category'],
              orElse: () => IngredientCategory.pantry,
            )
          : IngredientCategory.pantry,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'isChecked': isChecked,
    'category': category.name,
  };
}
