import { build } from 'vite';
await build({ configFile:false, publicDir:false, logLevel:'error', build:{ ssr:'tools/sim/_prof.ts', outDir:'node_modules/.cache/karafener-prof', emptyOutDir:true, minify:false, rollupOptions:{output:{entryFileNames:'prof.mjs'}} } });
