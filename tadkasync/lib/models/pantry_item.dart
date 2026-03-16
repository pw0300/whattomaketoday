class PantryItem {
  final String id;
  final String name;
  final String category;
  final String? quantity;
  final DateTime? expiryDate;

  PantryItem({
    required this.id,
    required this.name,
    required this.category,
    this.quantity,
    this.expiryDate,
  });

  PantryItem copyWith({
    String? name,
    String? category,
    String? quantity,
    DateTime? expiryDate,
  }) {
    return PantryItem(
      id: id,
      name: name ?? this.name,
      category: category ?? this.category,
      quantity: quantity ?? this.quantity,
      expiryDate: expiryDate ?? this.expiryDate,
    );
  }

  factory PantryItem.fromJson(Map<String, dynamic> json) {
    final expiry = json['expiryDate'] as int?;
    return PantryItem(
      id: json['id'] as String,
      name: json['name'] as String,
      category: (json['category'] as String?) ?? 'Other',
      quantity: json['quantity'] as String?,
      expiryDate: expiry == null ? null : DateTime.fromMillisecondsSinceEpoch(expiry),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'category': category,
        'quantity': quantity,
        'expiryDate': expiryDate?.millisecondsSinceEpoch,
      };
}
