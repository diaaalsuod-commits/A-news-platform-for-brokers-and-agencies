import { languageProxy } from '@reih/ui/proxy';

export default languageProxy;

export const config = {
  // Everything except the API, Next.js internals and files with an extension.
  matcher: '/((?!api|_next|_vercel|.*\\..*).*)',
};
