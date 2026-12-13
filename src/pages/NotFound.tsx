import { Link } from 'react-router-dom'
import { usePageTitle } from '../lib/usePageTitle'

export default function NotFound() {
  usePageTitle('Not found')
  return (
    <div className="grid min-h-[80dvh] place-items-center px-6 pt-20 text-center">
      <div>
        <p className="label-mono text-accent">Error 404</p>
        <h1 className="mt-4 font-display text-4xl font-semibold md:text-6xl">This universe doesn’t exist.</h1>
        <p className="mt-4 text-mist/70">The page you’re looking for collapsed into a different timeline.</p>
        <Link to="/" className="btn-accent mt-8">Return home</Link>
      </div>
    </div>
  )
}
