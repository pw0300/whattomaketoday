import React from 'react';
import { Helmet } from 'react-helmet-async';

interface Props {
    title?: string;
    description?: string;
    canonical?: string;
    type?: 'website' | 'article';
    image?: string;
    structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

const DEFAULT_TITLE = 'TadkaSync | Pantry-Aware Weekly Meal Planner';
const DEFAULT_DESC = 'Pantry-aware weekly meal planning for Indian homes. TadkaSync turns preferences, pantry stock, and health needs into menus, groceries, and cooking guidance.';
const DEFAULT_URL = 'https://tadkasync.web.app';
const DEFAULT_IMAGE = '/og-image.jpg';

const SEO: React.FC<Props> = ({
    title = DEFAULT_TITLE,
    description = DEFAULT_DESC,
    canonical,
    type = 'website',
    image = DEFAULT_IMAGE,
    structuredData
}) => {
    const fullTitle = title === DEFAULT_TITLE ? title : `${title} | TadkaSync`;
    const baseUrl = (import.meta as any).env?.VITE_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : DEFAULT_URL);
    const resolvedUrl = canonical || (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : baseUrl);
    const resolvedImage = image.startsWith('http') ? image : `${baseUrl}${image.startsWith('/') ? image : `/${image}`}`;
    const structuredDataItems = Array.isArray(structuredData) ? structuredData : structuredData ? [structuredData] : [];

    return (
        <Helmet>
            <title>{fullTitle}</title>
            <meta name="description" content={description} />
            <link rel="canonical" href={resolvedUrl} />
            <link rel="alternate" hrefLang="en-IN" href={resolvedUrl} />
            <link rel="alternate" hrefLang="en" href={resolvedUrl} />

            <meta property="og:type" content={type} />
            <meta property="og:url" content={resolvedUrl} />
            <meta property="og:title" content={fullTitle} />
            <meta property="og:description" content={description} />
            <meta property="og:image" content={resolvedImage} />

            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:url" content={resolvedUrl} />
            <meta name="twitter:title" content={fullTitle} />
            <meta name="twitter:description" content={description} />
            <meta name="twitter:image" content={resolvedImage} />

            <meta name="robots" content="index, follow" />

            {structuredDataItems.map((entry, index) => (
                <script key={`structured-data-${index}`} type="application/ld+json">
                    {JSON.stringify(entry)}
                </script>
            ))}
        </Helmet>
    );
};

export default SEO;