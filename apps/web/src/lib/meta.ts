import { useEffect } from 'react'

export const SITE_NAME = 'Plughub'
export const SITE_URL = 'https://plughub-navy.vercel.app'
export const SITE_IMAGE = `${SITE_URL}/og-image.png`
export const SITE_DESCRIPTION =
  'An open-source registry of backend capabilities for Node. Scaffold TypeScript source into your repo with the backkit CLI, or install the same providers as npm packages and import them in-process.'
export const GITHUB_URL = 'https://github.com/tobechi-dev/plughub_'
export const NPM_URL = 'https://www.npmjs.com/package/@plughub_/backkit'

function setMeta(selector: string, attribute: 'name' | 'property', key: string, value: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', value)
}

export function usePageMeta(title: string, description = SITE_DESCRIPTION): void {
  useEffect(() => {
    const fullTitle =
      title === SITE_NAME
        ? `${SITE_NAME} — scaffold or import backend capabilities`
        : `${title} · ${SITE_NAME}`
    document.title = fullTitle

    setMeta('meta[name="description"]', 'name', 'description', description)
    setMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle)
    setMeta('meta[property="og:description"]', 'property', 'og:description', description)
    setMeta('meta[property="og:image"]', 'property', 'og:image', SITE_IMAGE)
    setMeta(
      'meta[property="og:url"]',
      'property',
      'og:url',
      `${SITE_URL}${window.location.pathname}`,
    )
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle)
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description)
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', SITE_IMAGE)

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = `${SITE_URL}${window.location.pathname}`
  }, [description, title])
}
