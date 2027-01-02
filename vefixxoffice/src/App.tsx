import { lazy, Suspense, useCallback, useState } from 'react'
import Loader from './components/Loader'
import Cursor from './components/Cursor'
import Header from './components/Header'
import Hero from './components/Hero'
import Contact from './components/Cta'
import Footer from './components/Footer'

// Below-the-fold sections load on demand so the first screen appears faster.
const Statement = lazy(() => import('./components/Statement'))
const Services = lazy(() => import('./components/Services'))
const DigitalServices = lazy(() => import('./components/DigitalServices'))
const Solutions = lazy(() => import('./components/Work'))
const Industries = lazy(() => import('./components/Clients'))
const WhyChoose = lazy(() => import('./components/WhyChoose'))
const Collaboration = lazy(() => import('./components/Collaboration'))
const Faq = lazy(() => import('./components/Faq'))

function SectionSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <div className="cg-section-skeleton" style={{ minHeight: tall ? '70vh' : '48vh' }} aria-hidden="true">
      <span className="cg-section-skeleton-bar" />
      <span className="cg-section-skeleton-bar cg-section-skeleton-bar--short" />
    </div>
  )
}

export default function App() {
  const [ready, setReady] = useState(false)
  const onDone = useCallback(() => setReady(true), [])

  return (
    <>
      <a className="cg-skip" href="#main-content">Skip to main content</a>
      <Loader onDone={onDone} />
      <Cursor />
      <Header />
      <main id="main-content" tabIndex={-1} style={{ opacity: ready ? 1 : 0, transition: 'opacity .5s ease' }}>
        <Hero />
        <Suspense fallback={<SectionSkeleton />}>
          <Statement />
          <Services />
          <DigitalServices />
          <Solutions />
          <Industries />
          <WhyChoose />
          <Collaboration />
          <Faq />
          <Contact />
        </Suspense>
      </main>
      <Footer />
    </>
  )
}
