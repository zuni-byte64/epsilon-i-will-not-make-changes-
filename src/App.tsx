import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import SiteLayout from './components/SiteLayout'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import Cursor from './components/Cursor'

// Each page is its own file, downloaded only when visited.
const Register = lazy(() => import('./pages/Register'))
const Login = lazy(() => import('./pages/Login'))
const ModulePage = lazy(() => import('./pages/ModulePage'))
const AdminApp = lazy(() => import('./admin/AdminApp'))
const pages = () => import('./pages/SectionPages')
const AboutPage = lazy(() => pages().then((m) => ({ default: m.AboutPage })))
const ModulesPage = lazy(() => pages().then((m) => ({ default: m.ModulesPage })))
const SchedulePage = lazy(() => pages().then((m) => ({ default: m.SchedulePage })))
const AmbassadorsPage = lazy(() => pages().then((m) => ({ default: m.AmbassadorsPage })))
const ContactPage = lazy(() => pages().then((m) => ({ default: m.ContactPage })))
const SponsorsPage = lazy(() => pages().then((m) => ({ default: m.SponsorsPage })))
const TeamPage = lazy(() => pages().then((m) => ({ default: m.TeamPage })))
const FaqPage = lazy(() => pages().then((m) => ({ default: m.FaqPage })))
const PreviousEditionsPage = lazy(() => pages().then((m) => ({ default: m.PreviousEditionsPage })))
const legal = () => import('./pages/Legal')
const PrivacyPage = lazy(() => legal().then((m) => ({ default: m.PrivacyPage })))
const RulesPage = lazy(() => legal().then((m) => ({ default: m.RulesPage })))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    const lenis = (window as Window & { __lenis?: { scrollTo: (t: number, o: { immediate: boolean }) => void } }).__lenis
    if (lenis) lenis.scrollTo(0, { immediate: true })
    else window.scrollTo(0, 0)
  }, [pathname])
  return null
}

const RouteFallback = () => (
  <div className="grid min-h-dvh place-items-center">
    <p className="label-mono text-mist/60">Opening portal…</p>
  </div>
)

export default function App() {
  const { pathname } = useLocation()
  const isAdmin = pathname.startsWith('/admin')
  return (
    <>
      <ScrollToTop />
      {!isAdmin && <Cursor />}
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/modules" element={<ModulesPage />} />
            <Route path="/modules/:slug" element={<ModulePage />} />
            <Route path="/schedule" element={<SchedulePage />} />
            <Route path="/ambassadors" element={<AmbassadorsPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/sponsors" element={<SponsorsPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/previous-editions" element={<PreviousEditionsPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </Suspense>
    </>
  )
}
