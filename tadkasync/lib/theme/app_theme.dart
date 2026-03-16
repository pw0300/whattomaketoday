import 'package:flutter/material.dart';

class TadkaColors {
  // Brand Colors (from tailwind.config.js)
  static const Color brand500 = Color(0xFFF97316); // Legacy alias
  static const Color orange500 = Color(0xFFF97316); // Brand Primary
  static const Color orange600 = Color(0xFFEA580C);
  static const Color orange50 = Color(0xFFFFF7ED); // Brand Background Light
  static const Color brand100 = Color(0xFFFFEDD5);

  // Ink / Text
  static const Color ink900 = Color(0xFF18181B); // Zinc 900 (Black-ish)
  static const Color ink500 = Color(0xFF71717A); // Zinc 500 (Grey)
  static const Color ink200 = Color(0xFFE4E4E7); // Zinc 200 (Light Grey)

  // Backgrounds
  static const Color backgroundLight = Color(0xFFFAFAFA); // Clean Off-White
  static const Color surfaceLight = Color(0xFFFFFFFF);

  static const Color backgroundDark = Color(0xFF18181B); // Zinc 900
  static const Color surfaceDark = Color(0xFF27272A); // Zinc 800

  // Accents
  static const Color green = Color(0xFF10B981); // Emerald
  static const Color yellow = Color(0xFFFBBF24); // Amber
  static const Color red = Color(0xFFEF4444);

  // Intro Walkthrough Colors (matches web IntroWalkthrough.tsx)
  static const Color green800 = Color(0xFF1A4D2E); // Deep Kitchen Green
  static const Color yellow400 = Color(0xFFF9C74F); // Warm Accent Yellow
  static const Color cream = Color(0xFFF8F5F2); // Off-White Cream

  // Gradients
  static const LinearGradient brandGradient = LinearGradient(
    colors: [Color(0xFFF97316), Color(0xFFF59E0B)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

class TadkaTheme {
  static const Color brandColor = TadkaColors.orange500;

  // Light Theme (Matches Web App Default)
  static ThemeData get lightTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      primaryColor: TadkaColors.orange500,
      scaffoldBackgroundColor: TadkaColors.backgroundLight,
      fontFamily: 'Inter', // Body font

      colorScheme: const ColorScheme.light(
        primary: TadkaColors.orange500,
        secondary: TadkaColors.orange600,
        surface: TadkaColors.surfaceLight,
        error: TadkaColors.red,
        onPrimary: Colors.white,
        onSecondary: Colors.white,
        onSurface: TadkaColors.ink900,
      ),

      textTheme: const TextTheme(
        displayLarge: TextStyle(
          fontFamily: 'Plus Jakarta Sans',
          fontWeight: FontWeight.w800,
          color: TadkaColors.ink900,
          fontSize: 32,
          letterSpacing: -1.0,
        ),
        displayMedium: TextStyle(
          fontFamily: 'Plus Jakarta Sans',
          fontWeight: FontWeight.bold,
          color: TadkaColors.ink900,
          fontSize: 28,
        ),
        titleLarge: TextStyle(
          fontFamily: 'Plus Jakarta Sans',
          fontWeight: FontWeight.bold,
          color: TadkaColors.ink900,
          fontSize: 22,
        ),
        bodyLarge: TextStyle(
          fontFamily: 'Inter',
          color: TadkaColors.ink900,
          fontSize: 16,
        ),
        bodyMedium: TextStyle(
          fontFamily: 'Inter',
          color: TadkaColors.ink500,
          fontSize: 14,
        ),
      ),

      // cardTheme: CardTheme(
      //   color: TadkaColors.surfaceLight,
      //   elevation: 10,
      //   shadowColor: Colors.black.withOpacity(0.05),
      //   shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      //   margin: const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
      // ),
      appBarTheme: const AppBarTheme(
        backgroundColor: TadkaColors.backgroundLight,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          fontFamily: 'Plus Jakarta Sans',
          color: TadkaColors.ink900,
          fontSize: 24,
          fontWeight: FontWeight.w800,
        ),
        iconTheme: IconThemeData(color: TadkaColors.ink900),
      ),

      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: TadkaColors.surfaceLight,
        selectedItemColor: TadkaColors.orange500,
        unselectedItemColor: TadkaColors.ink500,
        type: BottomNavigationBarType.fixed,
        showUnselectedLabels: true,
        elevation: 15,
      ),

      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: TadkaColors.orange500,
          foregroundColor: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 16),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
    );
  }

  // Dark Theme (For completeness)
  static ThemeData get darkTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      primaryColor: TadkaColors.orange500,
      scaffoldBackgroundColor: TadkaColors.backgroundDark,
      fontFamily: 'Inter',

      colorScheme: const ColorScheme.dark(
        primary: TadkaColors.orange500,
        surface: TadkaColors.surfaceDark,
        onSurface: Colors.white,
      ),

      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: TadkaColors.surfaceDark,
        selectedItemColor: TadkaColors.orange500,
        unselectedItemColor: Colors.grey,
        type: BottomNavigationBarType.fixed,
      ),
    );
  }
}
