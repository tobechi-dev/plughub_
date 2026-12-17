import { useEffect } from 'react'
import { Layout } from './components/Layout'
import { DocPage } from './pages/DocPage'
import { DocsIndex } from './pages/DocsIndex'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { RegistryPage } from './pages/RegistryPage'
import { usePathname } from './lib/router'

function Routes() {
  const pathname = usePathname()

  useEffect(() => {
    if (window.location.hash) return
    window.scrollTo(0, 0)
  }, [pathname])

  if (pathname === '/') return <Home />
  if (pathname === '/docs') return <DocsIndex />
  if (pathname === '/registry') return <RegistryPage />

  if (pathname.startsWith('/docs/')) {
    const slug = decodeURIComponent(pathname.slice('/docs/'.length))
    if (slug.includes('/')) return <NotFound />
    return <DocPage key={slug} slug={slug} />
  }

  return <NotFound />
}

export default function App() {
  return (
    <Layout>
      <Routes />
    </Layout>
  )
}
