
import {
    GoogleAuthProvider,
    deleteUser,
    reauthenticateWithPopup,
    signInAnonymously,
    signInWithPopup,
    onAuthStateChanged as firebaseOnAuthStateChanged,
    User
} from "firebase/auth";
import {
    deleteDoc,
    doc,
    setDoc,
    getDoc,
} from "firebase/firestore";
import { AppState } from '../types';
import { mergeRecommendationSignals } from './recommendationFeedbackService';

// Import Firebase instances from centralized lib
import { auth, db } from '../lib/firebaseAuthDb';
import { migratePantry } from './pantryService';
import { PantryItem } from '../types';

// Google Auth Provider
const provider = new GoogleAuthProvider();

export { auth, db };

/**
 * IDENTITY & AUTH
 * Handles Google OAuth flow and session management.
 */
export const signInWithGoogle = async () => {
    if (!auth) {
        alert("Authentication unavailable: Missing Configuration");
        throw new Error("Missing Config");
    }
    try {
        const result = await signInWithPopup(auth, provider);
        const user = result.user;
        return {
            uid: user.uid,
            name: user.displayName || 'Home Chef',
            photo: user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`
        };
    } catch (error: any) {
        console.error("Firebase Auth Error:", error);
        if (error.code === 'auth/popup-closed-by-user') {
            console.warn("User closed popup before finishing sign in.");
        } else if (error.code === 'auth/network-request-failed') {
            alert("Network Error: Please check your connection.");
        } else {
            alert(`Login Failed: ${error.message}`);
        }
        throw error;
    }
};

export const logout = () => auth?.signOut();

export const ensureSignedIn = async (): Promise<User | null> => {
    if (!auth) return null;
    if (auth.currentUser) return auth.currentUser;
    const credential = await signInAnonymously(auth);
    return credential.user;
};

export const onAuthStateChanged = (callback: (user: User | null) => void) => {
    if (!auth) return () => { };
    return firebaseOnAuthStateChanged(auth, callback);
};

import { sanitizeForFirestore } from '../utils/firestoreUtils';

/**
 * DATA PERSISTENCE (FIRESTORE)
 * Synchronizes the entire AppState to the cloud.
 */
export const syncStateToCloud = async (uid: string, state: AppState): Promise<void> => {
    if (!uid) return;
    try {
        const userDocRef = doc(db, "users", uid);
        // Sanitize data before sending to Firestore to remove 'undefined' values
        const cleanState = sanitizeForFirestore(state);

        // We use merge: true to avoid overwriting fields if we only sync partial updates later
        await setDoc(userDocRef, cleanState, { merge: true });
        console.debug(`[Cloud Sync] State persisted for UID: ${uid}`);
    } catch (error) {
        console.error("Firestore Sync Error:", error);
    }
};

export const fetchCloudState = async (uid: string): Promise<AppState | null> => {
    if (!uid) return null;
    try {
        const userDocRef = doc(db, "users", uid);
        const docSnap = await getDoc(userDocRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            // Data Migration: Check if pantryStock is old format (string[])
            if (Array.isArray(data.pantryStock) && data.pantryStock.length > 0 && typeof data.pantryStock[0] === 'string') {
                console.info("Migrating legacy pantry data...");
                data.pantryStock = migratePantry(data.pantryStock as unknown as string[]);
            }
            return data as AppState;
        }
        return null;
    } catch (error) {
        console.error("Firestore Fetch Error:", error);
        return null;
    }
};

export const deleteCloudUserData = async (uid: string): Promise<void> => {
    if (!uid) return;
    try {
        await deleteDoc(doc(db, "users", uid));
        await deleteDoc(doc(db, "user_consents", uid));
    } catch (error) {
        console.error("Firestore Delete Error:", error);
    }
};

export const deleteCurrentUserAccount = async (): Promise<boolean> => {
    if (!auth?.currentUser) return true;

    try {
        await deleteUser(auth.currentUser);
        return true;
    } catch (error: any) {
        if (error?.code !== 'auth/requires-recent-login') {
            console.error("Account delete failed:", error);
            return false;
        }

        if (auth.currentUser.isAnonymous) {
            console.warn("Anonymous account requires recent login but cannot reauthenticate.");
            return false;
        }

        try {
            await reauthenticateWithPopup(auth.currentUser, provider);
            await deleteUser(auth.currentUser);
            return true;
        } catch (reauthError) {
            console.error("Account delete reauth failed:", reauthError);
            return false;
        }
    }
};

/**
 * RECONCILIATION
 * Merges local guest swipes into the cloud profile upon successful authentication.
 */
export const reconcileGuestToUser = (guestState: AppState, cloudState: AppState | null): AppState => {
    if (!cloudState) return guestState;

    const mergedApproved = [...cloudState.approvedDishes];
    guestState.approvedDishes.forEach(guestDish => {
        if (!mergedApproved.find(d => d.id === guestDish.id)) {
            mergedApproved.push(guestDish);
        }
    });

    const mergedProfile: AppState['profile'] = cloudState.profile || guestState.profile
        ? ({
            ...(guestState.profile || {}),
            ...(cloudState.profile || {}),
            likedDishes: Array.from(new Set([
                ...((cloudState.profile?.likedDishes) || []),
                ...((guestState.profile?.likedDishes) || []),
            ])),
            dislikedDishes: Array.from(new Set([
                ...((cloudState.profile?.dislikedDishes) || []),
                ...((guestState.profile?.dislikedDishes) || []),
            ])),
            recommendationSignals: mergeRecommendationSignals(
                guestState.profile?.recommendationSignals,
                cloudState.profile?.recommendationSignals,
            ),
        } as AppState['profile'])
        : null;

    return {
        profile: mergedProfile,
        approvedDishes: mergedApproved,
        weeklyPlan: cloudState.weeklyPlan && cloudState.weeklyPlan.length > 0
            ? cloudState.weeklyPlan
            : guestState.weeklyPlan,
        pantryStock: [...(cloudState.pantryStock || []), ...(guestState.pantryStock || [])]
    };
};

