import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import Logo from './Logo';
import MagneticButton from './MagneticButton';
import { useApp } from '../context/AppContext';
import { EASE_OUT } from '../lib/motion';

const NAV = [
  { label: 'Modules',    href: '#modules' },
  { label: 'Workflow',   href: '#walkthrough' },
  { label: 'Impact',     href: '#impact' },
  { label: 'FAQ',        href: '#faq' },
  { label: 'Download App', href: '#download' },
];

export default function Navbar() {
  const { openDemo } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-4">
      <motion.nav
        initial={{ y: -28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.15 }}
        className={`mx-auto flex max-w-5xl items-center justify-between rounded-full px-3 py-2 transition-colors duration-300 ${
          scrolled
            ? 'glass-nav shadow-[0_24px_70px_-24px_rgba(0,0,0,0.95)]'
            : 'border border-white/8 bg-white/[0.035] backdrop-blur-md'
        }`}
      >
        <a href="#top" className="flex min-w-0 items-center gap-2 pl-1.5 sm:gap-2.5 sm:pl-2" aria-label="Vefixx home">
          <Logo />
        </a>

        <ul className="hidden items-center gap-1 lg:flex">
          {NAV.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 py-2 text-sm text-white/65 transition-colors hover:bg-white/5 hover:text-white"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <a
            href="/login"
            className="btn-volt hidden min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-semibold lg:inline-flex"
          >
            Sign In to Vefixx
            <ArrowUpRight className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </motion.nav>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-nav"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="mx-auto mt-2 max-w-5xl overflow-hidden rounded-3xl glass-nav p-3 lg:hidden"
          >
            <ul className="space-y-1">
              {NAV.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center rounded-2xl px-4 py-3 text-sm text-white/75 transition-colors hover:bg-white/5 hover:text-white"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
            <a
              href="/login"
              onClick={() => setOpen(false)}
              className="btn-volt mt-2 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-sm font-semibold"
            >
              Sign In to Console
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}