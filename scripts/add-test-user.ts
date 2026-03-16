import { adminAuth } from './firebase-admin-helper';

async function addTestUser() {
    const email = 'tester@tadkasync.com';
    const password = 'TadkaSync2026!';

    console.log(`Checking if user ${email} exists...`);

    if (!adminAuth) {
        console.error('❌ Firebase Auth is not initialized. Check your service-account.json.');
        process.exit(1);
    }

    try {
        const userRecord = await adminAuth.getUserByEmail(email);
        console.log(`✅ User ${email} already exists (UID: ${userRecord.uid}).`);
    } catch (error: any) {
        if (error.code === 'auth/user-not-found') {
            try {
                const newUser = await adminAuth.createUser({
                    email: email,
                    password: password,
                    displayName: 'Play Store Reviewer',
                });
                console.log(`Successfully created new user: ${email} (UID: ${newUser.uid})`);
            } catch (createError) {
                console.error('❌ Error creating user:', createError);
                process.exit(1);
            }
        } else {
            console.error('❌ Error fetching user:', error);
            process.exit(1);
        }
    }
    process.exit(0);
}

addTestUser();
