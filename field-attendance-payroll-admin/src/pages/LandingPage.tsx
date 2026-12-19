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

/** App download section */
function DownloadSection() {
  return (
    <section id="download" className="py-20 sm:py-28">
      <div className="mx-auto max-w-4xl px-5 text-center">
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
          The VeFixx employee app handles geofenced selfie clock-in, live GPS pings to your admin console,
          payslip viewing in rupees and leave requests — made for Indian field teams.
        </p>

        {/* Download buttons */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          {/* Android APK */}
          <a
            href="https://github.com/harsh-zeroshade/vefixx-crm/releases/download/v1.0.0/vefixx-employee.apk"
            download="VeFixx-Employee.apk"
            className="inline-flex items-center gap-3 rounded-2xl px-6 py-4 text-white transition glass hover:border-white/20"
          >
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
              <path d="M6 17.5A9 9 0 1 1 18 17.5" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round"/>
              <path d="M12 12v6M9 15l3 3 3-3" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <div className="text-left">
              <div className="text-[11px] font-medium text-white/50">Download for</div>
              <div className="text-base font-semibold">Android APK</div>
            </div>
          </a>

          {/* Play Store — coming soon */}
          <div className="inline-flex cursor-not-allowed items-center gap-3 rounded-2xl px-6 py-4 text-white/30 glass opacity-50">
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
          Your company administrator gives you your login ID. For a guided trial, request a demo above.
        </p>

        {/* Feature chips */}
        <div className="mx-auto mt-10 grid max-w-2xl grid-cols-2 gap-3 text-left sm:grid-cols-3">
          {['Selfie clock-in / out', 'Geofence verification', 'Live GPS tracking', 'Offline support', 'Payslip viewer', 'Leave requests'].map(f => (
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
      <div className="relative min-h-screen bg-obsidian text-ink">
        <Navbar />
        <main>
          <Hero />
          <Bento />
          <Impact />
          <Walkthrough />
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
