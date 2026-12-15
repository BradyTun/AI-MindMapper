import type { Metadata, Viewport } from 'next';
import './globals.css';
export const viewport: Viewport = { themeColor: '#0b0d17', colorScheme: 'dark' };
export const metadata: Metadata = { title: 'Kyawko Maps', description: 'Create and organize mind maps in a high-contrast workspace.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
