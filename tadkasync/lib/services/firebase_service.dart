import 'dart:developer' as dev;
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../firebase_options.dart';
import '../models/models.dart';
import 'recommendation_engine.dart';

class FirebaseService {
  FirebaseAuth? _auth;
  FirebaseFirestore? _db;
  Future<void>? _initFuture;

  // Explicitly using the constructor.
  // If there's a version issue, sometimes using a more explicit config helps.
  final GoogleSignIn _googleSignIn = GoogleSignIn.instance;

  FirebaseAuth get _authInstance => _auth ??= FirebaseAuth.instance;
  FirebaseFirestore get _dbInstance => _db ??= FirebaseFirestore.instance;

  Future<void> _ensureInitialized() {
    return _initFuture ??= _initializeFirebase();
  }

  Future<void> _initializeFirebase() async {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp(
        options: DefaultFirebaseOptions.currentPlatform,
      );
    }
    _auth ??= FirebaseAuth.instance;
    _db ??= FirebaseFirestore.instance;
    try {
      await _googleSignIn.initialize();
    } catch (_) {}
  }

  Future<bool> _ensureReady() async {
    try {
      await _ensureInitialized();
      return true;
    } catch (e) {
      dev.log("Firebase init failed: $e", name: 'FirebaseService');
      return false;
    }
  }

  Future<bool> ensureReady() => _ensureReady();

  // --- Auth ---
  Stream<User?> get authStateChanges async* {
    if (!await _ensureReady()) {
      yield null;
      return;
    }
    yield* _authInstance.authStateChanges();
  }

  User? get currentUser {
    if (Firebase.apps.isEmpty) return null;
    _auth ??= FirebaseAuth.instance;
    return _auth?.currentUser;
  }

  Future<User?> ensureSignedIn() async {
    if (!await _ensureReady()) return null;
    final user = _authInstance.currentUser;
    if (user != null) return user;
    return signInAnonymously();
  }

  Future<User?> signInWithGoogle() async {
    try {
      final googleUser =
          await _googleSignIn.attemptLightweightAuthentication() ??
          await _googleSignIn.authenticate(scopeHint: const ['email']);

      final googleAuth = googleUser.authentication;
      final authZ =
          await googleUser.authorizationClient.authorizationForScopes([
            'email',
          ]) ??
          await googleUser.authorizationClient.authorizeScopes(['email']);

      final OAuthCredential credential = GoogleAuthProvider.credential(
        accessToken: authZ.accessToken,
        idToken: googleAuth.idToken,
      );

      final UserCredential userCredential = await _authInstance
          .signInWithCredential(credential);
      return userCredential.user;
    } catch (e) {
      dev.log("Error signing in with Google: $e", name: 'FirebaseService');
      return null;
    }
  }

  Future<User?> signInAnonymously() async {
    try {
      final UserCredential userCredential = await _authInstance
          .signInAnonymously();
      return userCredential.user;
    } catch (e) {
      dev.log("Error signing in anonymously: $e", name: 'FirebaseService');
      return null;
    }
  }

  Future<void> signOut() async {
    try {
      await _googleSignIn.signOut();
    } catch (e) {
      dev.log("Error signing out from Google: $e", name: 'FirebaseService');
    }
    await _authInstance.signOut();
  }

  // --- Cloud Sync ---

  Future<void> syncStateToCloud(
    String uid,
    Map<String, dynamic> appState,
  ) async {
    if (uid.isEmpty) return;
    try {
      await _dbInstance
          .collection('users')
          .doc(uid)
          .set(appState, SetOptions(merge: true));
      dev.log(
        "[Cloud Sync] State persisted for UID: $uid",
        name: 'FirebaseService',
      );
    } catch (e) {
      dev.log("Firestore Sync Error: $e", name: 'FirebaseService');
    }
  }

  Future<Map<String, dynamic>?> fetchCloudState(String uid) async {
    if (uid.isEmpty) return null;
    try {
      final docSnap = await _dbInstance.collection('users').doc(uid).get();
      if (docSnap.exists) {
        return docSnap.data();
      }
      return null;
    } catch (e) {
      dev.log("Firestore Fetch Error: $e", name: 'FirebaseService');
      return null;
    }
  }

  Future<bool> syncStateToCloudWithResult(
    String uid,
    Map<String, dynamic> appState,
  ) async {
    if (uid.isEmpty) return false;
    try {
      await _dbInstance
          .collection('users')
          .doc(uid)
          .set(appState, SetOptions(merge: true));
      dev.log(
        "[Cloud Sync] State persisted for UID: $uid",
        name: 'FirebaseService',
      );
      return true;
    } catch (e) {
      dev.log("Firestore Sync Error: $e", name: 'FirebaseService');
      return false;
    }
  }

  Future<bool> deleteUserProfileDoc(String uid) async {
    if (uid.isEmpty) return false;
    try {
      await _dbInstance.collection('users').doc(uid).delete();
      return true;
    } catch (e) {
      dev.log("Firestore Delete Error (Profile): $e", name: 'FirebaseService');
      return false;
    }
  }

  Future<bool> deleteUserConsentDoc(String uid) async {
    if (uid.isEmpty) return false;
    try {
      await _dbInstance.collection('consents').doc(uid).delete();
      return true;
    } catch (e) {
      dev.log("Firestore Delete Error (Consent): $e", name: 'FirebaseService');
      return false;
    }
  }

  Future<bool> syncConsentToCloudWithResult(
    String uid,
    Map<String, dynamic> consentData,
  ) async {
    if (uid.isEmpty) return false;
    try {
      await _dbInstance
          .collection('consents')
          .doc(uid)
          .set(consentData, SetOptions(merge: true));
      dev.log(
        "[Cloud Sync] Consent persisted for UID: $uid",
        name: 'FirebaseService',
      );
      return true;
    } catch (e) {
      dev.log("Firestore Sync Error (Consent): $e", name: 'FirebaseService');
      return false;
    }
  }

  Future<Map<String, dynamic>?> fetchConsentFromCloud(String uid) async {
    if (uid.isEmpty) return null;
    try {
      final docSnap = await _dbInstance.collection('consents').doc(uid).get();
      if (docSnap.exists) {
        return docSnap.data();
      }
      return null;
    } catch (e) {
      dev.log("Firestore Fetch Error (Consent): $e", name: 'FirebaseService');
      return null;
    }
  }

  Future<bool> deleteCurrentUserAccount() async {
    if (!await _ensureReady()) return false;
    final user = _authInstance.currentUser;
    if (user == null) return true;

    try {
      await user.delete();
      return true;
    } on FirebaseAuthException catch (e) {
      if (e.code != 'requires-recent-login' || user.isAnonymous) {
        dev.log("Account Delete Error: $e", name: 'FirebaseService');
        return false;
      }

      try {
        final googleUser =
            await _googleSignIn.attemptLightweightAuthentication() ??
            await _googleSignIn.authenticate(scopeHint: const ['email']);

        final googleAuth = googleUser.authentication;
        final authZ =
            await googleUser.authorizationClient.authorizationForScopes([
              'email',
            ]) ??
            await googleUser.authorizationClient.authorizeScopes(['email']);
        final credential = GoogleAuthProvider.credential(
          accessToken: authZ.accessToken,
          idToken: googleAuth.idToken,
        );
        await user.reauthenticateWithCredential(credential);
        await user.delete();
        return true;
      } catch (reauthError) {
        dev.log(
          "Account delete reauthentication failed: $reauthError",
          name: 'FirebaseService',
        );
        return false;
      }
    } catch (e) {
      dev.log("Account delete failed: $e", name: 'FirebaseService');
      return false;
    }
  }

  // --- Caching ---

  Future<void> cacheGeneratedDishes(List<Dish> dishes) async {
    try {
      final batch = _dbInstance.batch();
      final collectionRef = _dbInstance.collection('cached_dishes');

      for (var dish in dishes) {
        final docRef = collectionRef.doc(); // Auto-ID
        final data = dish.toJson();
        data['createdAt'] = FieldValue.serverTimestamp();
        data['searchTags'] = [
          ...dish.tags,
          ...(dish.healthTags ?? []),
          dish.cuisine,
          dish.type.toString().split('.').last,
        ];
        batch.set(docRef, data);
      }

      await batch.commit();
      dev.log("Cached dishes saved!", name: 'FirebaseService');
    } catch (e) {
      dev.log("Cache Write Failed: $e", name: 'FirebaseService');
    }
  }

  Future<List<Dish>> getCachedDishes(int count, UserProfile profile) async {
    try {
      final querySnapshot = await _dbInstance
          .collection('cached_dishes')
          .limit(50)
          .get();

      final pool = querySnapshot.docs
          .map((doc) => _safeDishFromCache(doc.id, doc.data()))
          .whereType<Dish>()
          .toList();

      final valid = pool.where((d) {
        if (profile.dietaryPreference != 'Any' && d.tags.isNotEmpty) {
          final dietary = profile.dietaryPreference.toLowerCase();
          final matchesDiet = d.tags.any((tag) => tag.toLowerCase() == dietary);
          if (!matchesDiet) {
            return false;
          }
        }

        if (d.allergens.any((a) => profile.allergens.contains(a))) {
          return false;
        }

        return true;
      }).toList();

      final ranked = RecommendationEngine.rankDishesForProfile(
        valid,
        profile,
        strictMedical: profile.strictMedical ?? false,
        candidateSource: RecommendationSource.cached,
      );
      return ranked.take(count).toList(growable: false);
    } catch (e) {
      dev.log("Cache Read Failed: $e", name: 'FirebaseService');
      return [];
    }
  }

  Future<void> saveRecommendationRun(
    String uid,
    String runId,
    Map<String, dynamic> runData,
    List<Map<String, dynamic>> candidates,
  ) async {
    if (uid.isEmpty || !await _ensureReady()) return;
    try {
      final runRef = _dbInstance.collection('recommendation_runs').doc(runId);
      final batch = _dbInstance.batch();
      final createdAtMs = DateTime.now().millisecondsSinceEpoch;

      batch.set(runRef, <String, dynamic>{
        ...runData,
        'userId': uid,
        'createdAt': FieldValue.serverTimestamp(),
        'createdAtMs': runData['createdAtMs'] ?? createdAtMs,
      });

      for (var index = 0; index < candidates.length; index++) {
        final candidate = candidates[index];
        final rawDishId = candidate['dishId']?.toString() ?? 'candidate_$index';
        final candidateId =
            '${(index + 1).toString().padLeft(3, '0')}_${_sanitizeDocumentId(rawDishId)}';
        batch.set(runRef.collection('candidates').doc(candidateId), <String, dynamic>{
          ...candidate,
          'userId': uid,
          'createdAt': FieldValue.serverTimestamp(),
          'createdAtMs': candidate['createdAtMs'] ?? createdAtMs,
        });
      }

      await batch.commit();
    } catch (e) {
      dev.log('Recommendation run write failed: $e', name: 'FirebaseService');
    }
  }

  Future<void> recordRecommendationOutcome(
    String uid,
    String runId,
    Map<String, dynamic> outcomeData,
  ) async {
    if (uid.isEmpty || runId.isEmpty || !await _ensureReady()) return;
    try {
      await _dbInstance
          .collection('recommendation_runs')
          .doc(runId)
          .collection('outcomes')
          .add(<String, dynamic>{
            ...outcomeData,
            'userId': uid,
            'createdAt': FieldValue.serverTimestamp(),
            'createdAtMs': outcomeData['createdAtMs'] ?? DateTime.now().millisecondsSinceEpoch,
          });
    } catch (e) {
      dev.log('Recommendation outcome write failed: $e', name: 'FirebaseService');
    }
  }

  String _sanitizeDocumentId(String value) {
    final sanitized = value.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');
    return sanitized.isEmpty ? 'item' : sanitized;
  }

  Dish? _safeDishFromCache(String docId, Map<String, dynamic> data) {
    try {
      final name = _asString(data['name'], fallback: 'Dish');
      final healthTags = _asStringList(data['healthTags']);

      Map<String, dynamic> macrosMap = const <String, dynamic>{};
      final rawMacros = data['macros'];
      if (rawMacros is Map<String, dynamic>) {
        macrosMap = rawMacros;
      } else if (rawMacros is Map) {
        macrosMap = rawMacros.cast<String, dynamic>();
      }

      return Dish(
        id: _asString(data['id'], fallback: docId),
        name: name,
        localName: _asString(data['localName'], fallback: name),
        description: _asString(
          data['description'],
          fallback: 'Fresh idea for your next meal.',
        ),
        primaryIngredient: _asNullableString(data['primaryIngredient']),
        cuisine: _asString(data['cuisine'], fallback: 'Mixed'),
        type: _parseDishType(data['type']),
        image: _asString(
          data['image'],
          fallback: 'https://picsum.photos/400/400?random=${docId.hashCode}',
        ),
        macros: Macros(
          protein: _asDouble(macrosMap['protein']),
          carbs: _asDouble(macrosMap['carbs']),
          fat: _asDouble(macrosMap['fat']),
          calories: _asDouble(macrosMap['calories']),
        ),
        ingredients: const [],
        instructions: const [],
        tags: _asStringList(data['tags']),
        healthTags: healthTags.isEmpty ? null : healthTags,
        chefAdvice: _asNullableString(data['chefAdvice']),
        allergens: _parseAllergens(data['allergens']),
        isStaple: data['isStaple'] is bool ? data['isStaple'] as bool : false,
        lastEaten: _asNullableInt(data['lastEaten']),
        userNotes: _asNullableString(data['userNotes']),
        servings: _asNullableInt(data['servings']),
        prepTime: _asNullableInt(data['prepTime']),
        matchScore: _asNullableDouble(data['matchScore']),
        generatedAt: _asNullableInt(data['generatedAt']),
        flavorProfile: _asNullableString(data['flavorProfile']),
        textureProfile: _asNullableString(data['textureProfile']),
        glycemicIndex: _asNullableString(data['glycemicIndex']),
      );
    } catch (e) {
      dev.log(
        'Skipping invalid cached dish $docId: $e',
        name: 'FirebaseService',
      );
      return null;
    }
  }

  String _asString(dynamic value, {String fallback = ''}) {
    if (value == null) return fallback;
    final text = value.toString().trim();
    return text.isEmpty ? fallback : text;
  }

  String? _asNullableString(dynamic value) {
    final text = _asString(value);
    return text.isEmpty ? null : text;
  }

  List<String> _asStringList(dynamic value) {
    if (value is! List) return <String>[];
    return value
        .map((item) => item?.toString().trim() ?? '')
        .where((item) => item.isNotEmpty)
        .toList();
  }

  int? _asNullableInt(dynamic value) {
    if (value is num) return value.toInt();
    return int.tryParse(value?.toString() ?? '');
  }

  double _asDouble(dynamic value) {
    if (value is num) return value.toDouble();
    return double.tryParse(value?.toString() ?? '') ?? 0;
  }

  double? _asNullableDouble(dynamic value) {
    if (value == null) return null;
    if (value is num) return value.toDouble();
    return double.tryParse(value.toString());
  }

  DishType _parseDishType(dynamic value) {
    final normalized = _asString(value, fallback: 'dinner').toLowerCase();
    switch (normalized) {
      case 'breakfast':
        return DishType.breakfast;
      case 'lunch':
        return DishType.lunch;
      case 'snack':
        return DishType.snack;
      default:
        return DishType.dinner;
    }
  }

  List<Allergen> _parseAllergens(dynamic value) {
    if (value is! List) return const <Allergen>[];

    return value
        .map((item) {
          final normalized = item.toString().trim().toLowerCase();
          for (final allergen in Allergen.values) {
            final enumName = allergen.name.toLowerCase();
            final jsonName = enumName[0].toUpperCase() + enumName.substring(1);
            if (normalized == enumName ||
                normalized == jsonName.toLowerCase()) {
              return allergen;
            }
          }
          return null;
        })
        .whereType<Allergen>()
        .toList();
  }
}



