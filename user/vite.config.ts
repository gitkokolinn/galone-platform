import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

function preloadPublicHome(): Plugin {
  return {
    name: 'preload-public-home',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const bundle = context.bundle;
        if (!bundle) return;
        const home = Object.values(bundle).find(file => file.type === 'chunk' && file.facadeModuleId?.endsWith('/pages/AppPreview.tsx'));
        if (!home || home.type !== 'chunk') return;
        const scripts = new Set<string>(), styles = new Set<string>();
        const collect = (file: typeof home) => {
          if (file.isEntry || scripts.has(file.fileName)) return;
          scripts.add(file.fileName);
          for (const css of file.viteMetadata?.importedCss ?? []) styles.add(css);
          for (const name of file.imports) {const dependency = bundle[name]; if (dependency?.type === 'chunk') collect(dependency);}
        };
        collect(home);
        const hints = [...scripts].map(file => ({href: '/' + file, rel: 'modulepreload', as: ''}));
        hints.push(...[...styles].map(file => ({href: '/' + file, rel: 'preload', as: 'style'})));
        return [{tag: 'script', injectTo: 'head', children: `(()=>{let saved=false,language=false;try{saved=!!localStorage.getItem('token');language=['my','ch'].includes(localStorage.getItem('language'))}catch{}if(saved||!language||!['/','/preview'].includes(location.pathname.replace(/\\/+$/,'')||'/'))return;for(const hint of ${JSON.stringify(hints)}){const link=document.createElement('link');link.rel=hint.rel;link.href=hint.href;if(hint.as)link.as=hint.as;link.crossOrigin='anonymous';link.dataset.publicHomePreload='';document.head.append(link)}})();`}];
      },
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    preloadPublicHome(),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, headers: {
    'Content-Security-Policy': "default-src 'self'; connect-src 'self' http://127.0.0.1:4000 http://localhost:4000 ws://127.0.0.1:* ws://localhost:* https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob: http://127.0.0.1:4000 http://localhost:4000; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; frame-src 'self'; font-src 'self' data: https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; form-action 'self'"
  } },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true },
})
