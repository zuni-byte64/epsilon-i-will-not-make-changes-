import About from '../sections/About'
import Modules from '../sections/Modules'
import Schedule from '../sections/Schedule'
import Ambassadors from '../sections/Ambassadors'
import Contact from '../sections/Contact'
import Sponsors from '../sections/Sponsors'
import Team from '../sections/Team'
import Faq from '../sections/Faq'
import Gallery from '../sections/Gallery'
import RegisterCTA from '../sections/RegisterCTA'
import { usePageTitle } from '../lib/usePageTitle'

export function AboutPage() {
  usePageTitle('About')
  return (<><About /><RegisterCTA /></>)
}
export function ModulesPage() {
  usePageTitle('Modules')
  return (<><Modules /><RegisterCTA /></>)
}
export function SchedulePage() {
  usePageTitle('Schedule')
  return (<><Schedule /><RegisterCTA /></>)
}
export function AmbassadorsPage() {
  usePageTitle('Student Ambassadors')
  return <Ambassadors />
}
export function ContactPage() {
  usePageTitle('Contact')
  return <Contact />
}
export function SponsorsPage() {
  usePageTitle('Sponsors')
  return <Sponsors />
}
export function TeamPage() {
  usePageTitle('Our Team')
  return <Team />
}
export function FaqPage() {
  usePageTitle('FAQ')
  return <Faq />
}
export function PreviousEditionsPage() {
  usePageTitle('Previous Editions')
  return (<><Gallery /><RegisterCTA /></>)
}
