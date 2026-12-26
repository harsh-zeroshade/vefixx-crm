/**
 * VeFixx Landing Page
 * Flow: Landing (/) → Login (/login) → Dashboard (/*) 
 */
import { AppProvider } from '../landing/context/AppContext';
import Navbar from '../landing/components/Navbar';
import Hero from '../landing/components/Hero';
import Bento from '../landing/components/Bento';
import Impact from '../landing/components/Impact';
import Walkthrough from '../landing/components/Walkthrough';
import Customers from '../landing/components/Customers';
import ConversionBanner from '../landing/components/ConversionBanner';
import Footer from '../landing/components/Footer';
import DemoModal from '../landing/components/DemoModal';
import InfoModal from '../landing/components/InfoModal';
import { Smartphone } from 'lucide-react';

/** Pexels field photos: real Indian worksites for the landing story. */
const FIELD_PHOTOS = [
  {
    src: '/images/field-40537868.jpg',
    alt: 'Road construction workers on a mountain road in India',
    kicker: 'Geofenced check-in',
    title: 'Every site, every shift',
  },
  {
    src: '/images/field-32826199.jpg',
    alt: 'Two Indian construction workers wearing helmets at a site',
    kicker: 'Verified people',
    title: 'Face-checked on site',
  },
  {
    src: '/images/field-30592257.jpg',
    alt: 'Construction workers with safety gear at a Delhi building site',
    kicker: 'Live attendance',
    title: 'Hours turn into pay',
  },
  {
    src: '/images/field-40537872.jpg',
    alt: 'Workers in high visibility jackets paving a road in India',
    kicker: 'Built for field teams',
    title: 'Made for Indian crews',
  },
];

/** Field photo band */
function FieldGallery() {
  return (
    <section id="field" className="relative scroll-mt-20 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-5">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-3 font-mono text-xs uppercase tracking-[0.24em] text-volt">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-volt" />
            Built for the field
          </div>
          <h2 className="mt-4 font-display text-3xl font-bold leading-[1.04] tracking-[-0.035em] sm:text-4xl">
            Real teams. Real sites. <span className="text-gradient">Real hours.</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/55 sm:text-base">
            SERA by Vefixx is made for the people who build, deliver and maintain India — on roads, at sites and on every shift.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FIELD_PHOTOS.map((p) => (
            <figure key={p.src} className="group relative overflow-hidden rounded-3xl glass">
              <img
                src={p.src}
                alt={p.alt}
                loading="lazy"
                className="h-60 w-full object-cover opacity-80 transition duration-500 group-hover:scale-105 group-hover:opacity-100 sm:h-72"
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-obsidian via-obsidian/70 to-transparent p-4 pt-10">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-volt">{p.kicker}</div>
                <div className="mt-1 font-display text-base font-semibold text-white">{p.title}</div>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-white/30">
          Photos from Pexels · free to use
        </p>
      </div>
    </section>
  );
}

/** App download section */
function DownloadSection() {
  return (
    <section id="download" className="py-16 sm:py-28">
      <div className="mx-auto max-w-4xl px-4 text-center sm:px-5">
        <div
          className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] mb-6"
          style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.25)', color: '#3B82F6' }}
        >
          <Smartphone className="h-3.5 w-3.5" />
          Mobile App for Field Staff
        </div>

        <h2
          className="font-display font-bold leading-[1.05] tracking-tight"
          style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', color: '#F0F5FF' }}
        >
          Your team punches in from the field.<br />
          <span style={{ color: '#22e6ff' }}>You see it happen, live.</span>
        </h2>

        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-white/55">
          The SERA employee app by Vefixx handles geofenced selfie clock-in, live GPS pings to your admin console,
          daily tasks you add or receive, monthly salary slips in rupees and leave requests — made for Indian field teams.
        </p>

        {/* Download buttons */}
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:mt-10 sm:flex-row sm:flex-wrap sm:gap-4">
          {/* Android APK */}
          <a
            href="https://github.com/harsh-zeroshade/vefixx-crm/releases/download/v1.0.0/vefixx-employee.apk"
            download="SERA-Employee.apk"
            className="inline-flex w-full max-w-xs items-center justify-center gap-3 rounded-2xl px-5 py-4 text-white transition glass hover:border-white/20 sm:w-auto sm:max-w-none sm:px-6"
          >
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
              <path d="M6 17.5A9 9 0 1 1 18 17.5" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round"/>
              <path d="M12 12v6M9 15l3 3 3-3" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <div className="text-left">
              <div className="text-[11px] font-medium text-white/50">Download for</div>
              <div className="text-base font-semibold">SERA Android APK</div>
            </div>
          </a>

          {/* iOS — coming soon */}
          <div className="inline-flex w-full max-w-xs cursor-not-allowed items-center justify-center gap-3 rounded-2xl px-5 py-4 text-white/30 glass opacity-50 sm:w-auto sm:max-w-none sm:px-6">
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
              <path d="M16.4 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.8-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.9-.7 1.3 0 1.7.7 2.9.7 1.2 0 2-1.1 2.7-2.1.8-1.2 1.2-2.4 1.2-2.5-.1 0-2.7-1-2.8-3.5ZM14.3 6.3c.6-.7 1-1.7.9-2.8-.9 0-2 .6-2.6 1.3-.6.6-1.1 1.7-.9 2.7 1 .1 2-.5 2.6-1.2Z"/>
            </svg>
            <div className="text-left">
              <div className="text-[11px] font-medium">Coming soon</div>
              <div className="text-base font-semibold">iOS (iPhone)</div>
            </div>
          </div>

          {/* Play Store — coming soon */}
          <div className="inline-flex w-full max-w-xs cursor-not-allowed items-center justify-center gap-3 rounded-2xl px-5 py-4 text-white/30 glass opacity-50 sm:w-auto sm:max-w-none sm:px-6">
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
              <path d="M5 3l14 9-14 9V3Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
            </svg>
            <div className="text-left">
              <div className="text-[11px] font-medium">Coming soon</div>
              <div className="text-base font-semibold">Google Play</div>
            </div>
          </div>
        </div>

        <p className="mx-auto mt-6 max-w-lg text-sm leading-relaxed text-white/45">
          On Android, open the downloaded file and allow installs from this browser if asked.
          The iPhone app is coming soon.
          Your company administrator gives you your login ID. For a guided trial, request a demo above.
        </p>

        {/* Feature chips */}
        <div className="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-2.5 text-left min-[420px]:grid-cols-2 sm:mt-10 sm:grid-cols-3 sm:gap-3">
          {['Selfie clock-in / out', 'Geofence verification', 'Live GPS tracking', 'Daily tasks you add', 'Monthly salary slips', 'Profile & bank details', 'Leave requests'].map(f => (
            <div key={f} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 glass">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-volt" />
              <span className="text-sm text-white/65">{f}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  return (
    <AppProvider>
      <div className="relative min-h-screen overflow-x-clip bg-obsidian text-ink">
        <Navbar />
        <main>
          <Hero />
          <Bento />
          <Impact />
          <Walkthrough />
          <FieldGallery />
          <Customers />
          <DownloadSection />
          <ConversionBanner />
        </main>
        <Footer />
        <DemoModal />
        <InfoModal />
        {/* Landing page uses static India-based demo data only. */}
      </div>
    </AppProvider>
  );
}
