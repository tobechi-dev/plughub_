import {
  type AnchorHTMLAttributes,
  createContext,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

interface RouterValue {
  pathname: string
  hash: string
  navigate: (to: string, options?: { replace?: boolean }) => void
}

const RouterContext = createContext<RouterValue | null>(null)

function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

function readLocation() {
  return {
    pathname: normalizePath(window.location.pathname),
    hash: window.location.hash,
  }
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState(readLocation)

  useEffect(() => {
    const sync = () => setLocation(readLocation())
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
    }
  }, [])

  useEffect(() => {
    if (!window.location.hash) return
    const id = window.location.hash.slice(1)
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView()
    })
  }, [])

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin)

    if (url.origin !== window.location.origin) {
      window.location.assign(url.href)
      return
    }

    const nextPath = normalizePath(url.pathname)
    const samePath = nextPath === normalizePath(window.location.pathname)

    if (samePath && url.hash) {
      document.getElementById(url.hash.slice(1))?.scrollIntoView()
      return
    }

    const nextUrl = `${url.pathname}${url.search}${url.hash}`
    if (options?.replace) {
      window.history.replaceState({}, '', nextUrl)
    } else {
      window.history.pushState({}, '', nextUrl)
    }

    setLocation({ pathname: nextPath, hash: url.hash })

    if (url.hash) {
      window.requestAnimationFrame(() => {
        document.getElementById(url.hash.slice(1))?.scrollIntoView()
      })
    } else {
      window.scrollTo(0, 0)
    }
  }, [])

  const value = useMemo(
    () => ({ pathname: location.pathname, hash: location.hash, navigate }),
    [location.hash, location.pathname, navigate],
  )

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
}

export function useRouter(): RouterValue {
  const context = useContext(RouterContext)
  if (!context) throw new Error('useRouter must be used inside RouterProvider')
  return context
}

export function usePathname(): string {
  return useRouter().pathname
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string
}

const EXTERNAL = /^(?:[a-z]+:)?\/\//i

export function Link({ to, onClick, children, target, ...rest }: LinkProps) {
  const { navigate } = useRouter()

  const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)

    const external = EXTERNAL.test(to) || to.startsWith('mailto:') || to.startsWith('tel:')
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    if (
      event.defaultPrevented ||
      external ||
      modified ||
      target === '_blank' ||
      event.button !== 0
    ) {
      return
    }

    event.preventDefault()
    navigate(to)
  }

  return (
    <a href={to} target={target} onClick={handleClick} {...rest}>
      {children}
    </a>
  )
}
