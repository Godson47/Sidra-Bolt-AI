import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'SIDRA BOLT AI — Get it done, one step at a time', description: 'Your everyday AI guide for cooking, DIY, cleaning and more.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" suppressHydrationWarning><body>{children}</body></html>; }
