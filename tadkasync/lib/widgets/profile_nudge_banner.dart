import 'package:flutter/material.dart';
import '../services/profile_nudge_service.dart';

class ProfileNudgeBanner extends StatelessWidget {
  final ProfileNudge nudge;
  final VoidCallback onAction;
  final VoidCallback onDismiss;

  const ProfileNudgeBanner({
    super.key,
    required this.nudge,
    required this.onAction,
    required this.onDismiss,
  });

  IconData _iconForNudge() {
    switch (nudge.key) {
      case 'pantry':
        return Icons.kitchen_outlined;
      case 'favorites':
        return Icons.favorite_border;
      default:
        return Icons.shield_outlined;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
      child: Material(
        color: Colors.white,
        elevation: 1,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: const Color(0xFF1B4332).withValues(alpha: 0.08)),
          ),
          padding: const EdgeInsets.all(16),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8F5F2),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(_iconForNudge(), color: const Color(0xFF1B4332)),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      nudge.eyebrow,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                        letterSpacing: 1.5,
                        color: Color(0x801B4332),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      nudge.title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF1B4332),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      nudge.body,
                      style: const TextStyle(
                        fontSize: 13,
                        height: 1.4,
                        color: Color(0xAA1B4332),
                      ),
                    ),
                    const SizedBox(height: 10),
                    FilledButton.tonal(
                      onPressed: onAction,
                      child: Text(nudge.cta),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: onDismiss,
                tooltip: 'Dismiss nudge',
                icon: const Icon(Icons.close, size: 18),
                color: const Color(0x661B4332),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
