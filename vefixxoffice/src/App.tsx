import { useCallback, useState } from 'react'
import Loader from './components/Loader'
import Cursor from './components/Cursor'
import Header from './components/Header'
import Hero from './components/Hero'
import Statement from './components/Statement'
import Services from './components/Services'
import DigitalServices from './components/DigitalServices'
import Solutions from './components/Work'
import Industries from './components/Clients'
import WhyChoose from './components/WhyChoose'
import Collaboration from './components/Collaboration'
import Contact from './components/Cta'
import Footer from './components/Footer'

export default function App() {
  const [ready, setReady] = useState(false)
  const onDone = useCallback(() => setReady(true), [])

  return (
    <>
      <Loader onDone={onDone} />
      <Cursor />
      <Header />
      <main style={{ opacity: ready ? 1 : 0, transition: 'opacity .5s ease' }}>
        <Hero />
        <Statement />
        <Services />
        <DigitalServices />
        <Solutions />
        <Industries />
        <WhyChoose />
        <Collaboration />
        <Contact />
      </main>
      <Footer />
    </>
  )
}
