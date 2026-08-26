import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'REDstudio — Physics Study 001',
  description: 'An interactive Web3D physics study for REDstudio.',
  openGraph: {
    title: 'REDstudio — Physics Study 001',
    description: 'Release REDstudio into a violent real-time collision study.',
    images: [{ url: '/og.png', width: 1536, height: 909, alt: 'REDstudio Physics Study 001' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'REDstudio — Physics Study 001',
    description: 'Release REDstudio into a violent real-time collision study.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
