# Plughub website

The marketing site and documentation reader for [Plughub](https://github.com/tobechi-dev/plughub_).

## Stack

- React 19 + TypeScript
- Vite 8 with Tailwind CSS 4
- A small History API router (no routing dependency)
- `yaml` at build time for registry manifests

## Commands

```bash
pnpm dev       # local dev server
pnpm build     # type-check and build to dist/
pnpm preview   # preview the production build
pnpm lint      # ESLint
```

## Content model

This site does not keep a second copy of product content.

- **Documentation** is read from the repository's [`docs/`](../../docs) directory as raw Markdown. The pages are registered in `src/lib/docs.ts`; they are not rewritten or duplicated.
- **Registry data** is read from `registry/*/capability.yaml` and `registry/*/providers/*/provider.yaml` through the `virtual:plughub-registry` module defined in `vite.config.ts`. Capability counts, provider lists, configuration fields, versions, statuses, and install commands all come from those manifests.
- **Delivery-mode copy**: the site presents scaffold (code generation) and library (npm package) as equal, truthful paths everywhere — hero, how-it-works, registry cards, docs, command palette, metadata, and `llms.txt`. Scaffold commands come from `installCommand()` and library commands from `libraryInstallCommand()` in `src/lib/registry.ts`; do not hardcode provider package versions or duplicate registry facts in page copy.
- **Agent-facing output**: `public/llms.txt` maps the docs and states current registry facts for both delivery modes, including package URLs and the `loadConfig()` `.env` caveat. Each docs page has a "Copy Markdown" action and links to its raw source on GitHub.

To add a documentation page:

1. Add the Markdown file to `docs/`.
2. Import it in `src/lib/docs.ts` and add an entry to the `docs` array.
3. Run `pnpm build`.

To change registry content, edit the manifests under `registry/`. The site picks them up at build time. If a capability is not in the registry, the site cannot advertise it.

## Structure

```text
src/
├── components/       shared UI, docs layout, command palette
├── lib/
│   ├── docs.ts       docs registry and raw Markdown imports
│   ├── markdown.tsx  Markdown parser and renderer
│   ├── registry.ts   typed access to the virtual registry module
│   ├── router.tsx    History API router and Link
│   └── ...
├── pages/            Home, DocsIndex, DocPage, RegistryPage, NotFound
├── App.tsx           route matching
├── index.css         design tokens, prose, base styles
└── main.tsx          React root
```

## Routing and deployment

Routes are real URLs (`/docs/quickstart`, `/registry`). There is no hash routing.

- `vercel.json` rewrites unknown paths to `index.html`.
- The build copies the generated `index.html` to `404.html` so Cloudflare Pages serves the SPA shell for deep links. `wrangler.jsonc` already points at `dist/`.
- `public/robots.txt` and `public/sitemap.xml` describe the canonical URLs. Update the sitemap when adding a top-level route.

## Design notes

The visual system is intentionally editorial rather than "template SaaS": warm paper, near-black ink, one chartreuse accent, hairline rules, monospace labels, and Bricolage Grotesque for display type. Registry claims must remain traceable to a manifest. Avoid inventing social proof, waitlists, or capabilities that do not exist.
