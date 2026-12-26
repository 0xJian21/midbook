// Every page the client router renders. App.tsx shows the not-found page for anything else, and the server and the
// Vercel routes answer it with 404, so a route that is missing here fails in development too. ":id" is one segment.
export const CLIENT_ROUTES = [
  "/",
  "/intro",
  "/slides",
  "/app",
  "/app/c/:id",
  "/app/portfolio",
  "/app/lp",
  "/app/plugins",
  "/app/strategies",
  "/app/prediction",
  "/app/settings",
]

// A regular expression source, because the Vercel config needs a string. Matched against the raw path, without the
// query, ignoring case and one trailing slash, like the router.
const paths = CLIENT_ROUTES.filter((r) => r !== "/").map((r) => r.slice(1).replace(/:\w+/g, "[^/]+"))
export const CLIENT_ROUTE_PATTERN = `^/(?:(?:${paths.join("|")})/?)?$`

const pattern = new RegExp(CLIENT_ROUTE_PATTERN, "i")
export const isClientRoute = (pathname: string) => pattern.test(pathname)

// The usual spelling of a path that names a client route with repeated slashes or needless percent-encoding
// ("/app//", "/%61pp"), or null when it names none. Every match starts with one "/" and a route's own first segment, so
// a redirect to it cannot leave the site; "//evil.example/x" is null. ":id" keeps its encoding ("a%2Fb").
export function canonicalClientRoute(pathname: string): string | null {
  const segments = pathname.split("/").filter(Boolean).map((s) => encodeURIComponent(decodeURIComponent(s)))
  const canonical = `/${segments.join("/")}`
  return isClientRoute(canonical) ? canonical : null
}
