import 'package:flutter/material.dart';

import '../models/models.dart';

class DishCard extends StatelessWidget {
  final Dish dish;
  final VoidCallback? onInfoPressed;
  final List<String> reasonTags;

  const DishCard({
    super.key,
    required this.dish,
    this.onInfoPressed,
    this.reasonTags = const <String>[],
  });

  @override
  Widget build(BuildContext context) {
    final colorSeed = dish.name.hashCode;
    final color1 = HSLColor.fromAHSL(
      1.0,
      (colorSeed % 360).toDouble(),
      0.7,
      0.45,
    ).toColor();
    final color2 = HSLColor.fromAHSL(
      1.0,
      ((colorSeed + 40) % 360).toDouble(),
      0.6,
      0.35,
    ).toColor();

    final screenSize = MediaQuery.sizeOf(context);
    final compactLayout = screenSize.height < 720 || screenSize.width < 360;
    final visibleReasons = reasonTags
        .map((tag) => tag.trim())
        .where((tag) => tag.isNotEmpty)
        .take(compactLayout ? 1 : 2)
        .toList(growable: false);

    final double cardPadding = compactLayout ? 20.0 : 28.0;
    const double borderRadius = 28.0;
    final healthScore = _calculateHealthScore(dish);

    return RepaintBoundary(
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [color1, color2],
          ),
          borderRadius: BorderRadius.circular(borderRadius),
          border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
        ),
          child: Padding(
            padding: EdgeInsets.all(cardPadding),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _buildMetaChip(
                    text: dish.type.toString().split('.').last.toUpperCase(),
                    icon: Icons.restaurant,
                  ),
                  if (healthScore > 0)
                    _buildMetaChip(
                      text: 'HEALTH $healthScore',
                      icon: Icons.health_and_safety,
                      colorOverride: Colors.greenAccent,
                    ),
                ],
              ),
              const Spacer(),
              Expanded(
                child: SingleChildScrollView(
                  physics: const NeverScrollableScrollPhysics(),
                  clipBehavior: Clip.hardEdge,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        dish.name,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: compactLayout ? 30 : 36,
                          fontWeight: FontWeight.w900,
                          height: 1.08,
                          color: Colors.white,
                          letterSpacing: -1.0,
                        ),
                        maxLines: compactLayout ? 2 : 3,
                        overflow: TextOverflow.ellipsis,
                      ),
                      SizedBox(height: compactLayout ? 10 : 16),
                      Text(
                        dish.description,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: compactLayout ? 14 : 15,
                          height: 1.4,
                          color: Colors.white.withValues(alpha: 0.9),
                          fontWeight: FontWeight.w500,
                        ),
                        maxLines: compactLayout ? 2 : 3,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (visibleReasons.isNotEmpty) ...[
                        SizedBox(height: compactLayout ? 8 : 12),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: visibleReasons
                              .map(
                                (reason) => _buildMetaChip(
                                  text: reason,
                                  icon: Icons.auto_awesome,
                                  colorOverride: Colors.amberAccent,
                                ),
                              )
                              .toList(growable: false),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              SizedBox(height: compactLayout ? 16 : 24),
              Row(
                children: [
                  _buildStat(
                    Icons.local_fire_department_rounded,
                    '${dish.macros.calories.toInt()} cal',
                  ),
                  const SizedBox(width: 16),
                  if (dish.prepTime != null)
                    _buildStat(
                      Icons.timer_outlined,
                      '${dish.prepTime} min',
                    ),
                  const Spacer(),
                  if (onInfoPressed != null)
                    InkWell(
                      onTap: onInfoPressed,
                      borderRadius: BorderRadius.circular(50),
                      child: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.2),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.info_outline,
                          color: Colors.white,
                          size: 24,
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

  Widget _buildMetaChip({
    required String text,
    IconData? icon,
    Color? colorOverride,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.2),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(
              icon,
              size: 12,
              color: colorOverride ?? Colors.white.withValues(alpha: 0.9),
            ),
            const SizedBox(width: 4),
          ],
          Text(
            text,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.5,
              color: colorOverride ?? Colors.white.withValues(alpha: 0.9),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStat(IconData icon, String text) {
    return Row(
      children: [
        Icon(icon, size: 18, color: Colors.white.withValues(alpha: 0.9)),
        const SizedBox(width: 6),
        Text(
          text,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: Colors.white.withValues(alpha: 0.9),
          ),
        ),
      ],
    );
  }

  int _calculateHealthScore(Dish dish) {
    int score = 8;
    if ((dish.healthTags ?? []).any(
      (t) => t.toLowerCase().contains('high sugar'),
    )) {
      score -= 2;
    }
    if ((dish.healthTags ?? []).any(
      (t) => t.toLowerCase().contains('protein'),
    )) {
      score += 1;
    }
    return score.clamp(1, 10);
  }
}
