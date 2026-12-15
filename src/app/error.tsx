'use client';
import Link from 'next/link';
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="center-state"><h1>Unable to open this page</h1><p>Please try again or return to your maps.</p><button className="primary-button" onClick={reset}>Try again</button><Link href="/">Back to my maps</Link></main>; }
