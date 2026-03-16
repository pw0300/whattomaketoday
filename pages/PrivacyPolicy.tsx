import React from 'react';
import LegalDocumentPage from '../components/legal/LegalDocumentPage';

const PrivacyPolicy: React.FC = () => (
  <LegalDocumentPage
    title="Privacy Policy"
    docPath="/legal/privacy-policy.md"
  />
);

export default PrivacyPolicy;
