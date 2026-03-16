import React from 'react';
import { Link } from 'react-router-dom';

const DeleteAccount: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F8F5F2] text-[#1A4D2E]">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="font-serif text-4xl mb-4">Delete Account & Data</h1>
        <p className="text-[#1A4D2E]/80 leading-relaxed mb-8">
          You can request deletion of your TadkaSync account and associated data without using the Android app.
        </p>

        <article className="bg-white border border-[#1A4D2E]/10 rounded-2xl p-8 space-y-6">
          <section>
            <h2 className="font-serif text-2xl mb-2">Option 1: Self-service (fastest)</h2>
            <p className="leading-relaxed text-[#1A4D2E]/90">
              Sign in to TadkaSync, then go to <strong>Profile &gt; Advanced &gt; Delete My Data</strong>.
              This removes your cloud profile and consent records, clears local data, and signs you out.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-2xl mb-2">Option 2: Web request</h2>
            <p className="leading-relaxed text-[#1A4D2E]/90">
              If you cannot access the app, email your deletion request (and your account identifier if available)
              to <a className="underline ml-1" href="mailto:[TO_BE_FILLED_SUPPORT_EMAIL]">[TO_BE_FILLED_SUPPORT_EMAIL]</a>.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-2xl mb-2">Important Notes</h2>
            <ul className="list-disc pl-6 space-y-2 text-[#1A4D2E]/90">
              <li>Cloud records targeted for deletion include `/users/{`{uid}`}` and `/user_consents/{`{uid}`}`.</li>
              <li>Local app data on your device/browser is cleared during delete flow.</li>
              <li>For some signed-in providers, account deletion may require recent re-authentication.</li>
            </ul>
          </section>

          <div className="pt-2">
            <Link
              to="/app"
              className="inline-flex items-center rounded-full bg-[#1A4D2E] text-[#F8F5F2] px-6 py-3 font-mono text-xs uppercase tracking-widest font-bold hover:bg-[#143d24]"
            >
              Open App
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
};

export default DeleteAccount;
