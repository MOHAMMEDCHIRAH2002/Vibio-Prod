'use client';

import { usePathname } from 'next/navigation';
import { MotionConfig } from 'framer-motion';
import Navbar from './Navbar';
import '@/components/home/homepage.css';
import Footer from './Footer';

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const isHome = usePathname() === '/';
  return (
    <MotionConfig reducedMotion="user">
      <div className={`premium-storefront min-h-screen flex flex-col${isHome ? ' premium-home' : ''}`}>
        <Navbar />
        <main className="flex-1 pb-12 pt-2">{children}</main>
        <Footer />
      </div>
    </MotionConfig>
  );
}
