import { useCallback, useState } from 'react'
import Loader from './components/Loader'
import Cursor from './components/Cursor'
import Header from './components/Header'
import Hero from './components/Hero'
import Services from './components/Services'
import Solutions from './components/Work'
import Process from './components/Process'
import Industries from './components/Clients'
import About from './components/Statement'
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
        <Services />
        <Solutions />
        <Process />
        <Industries />
        <About />
        <Contact />
      </main>
      <Footer />
    </>
  )
}
