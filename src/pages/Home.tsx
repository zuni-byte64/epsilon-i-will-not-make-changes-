import Hero from '../sections/Hero'
import RegisterCTA from '../sections/RegisterCTA'
import Gallery from '../sections/Gallery'
import { usePageTitle } from '../lib/usePageTitle'

/** A clean homepage: branding + hero, registration call to action, previous editions preview. */
export default function Home() {
  usePageTitle('')
  return (
    <>
      <Hero />
      <RegisterCTA />
      <Gallery preview />
    </>
  )
}
