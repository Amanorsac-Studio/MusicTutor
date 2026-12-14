import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The Content Security Policy the installed app runs under (Security Standard
 * SEC-3). Only code that ships with the app may run: no inline script, no
 * script from the network, no eval. WebAssembly is allowed because the note
 * transcriber is compiled to it.
 *
 * The page talks to one outside address, the YouTube API, for live chat.
 * Everything else that uses the network (streaming, the model download, the
 * YouTube browser) happens outside the page, in the desktop shell.
 *
 * It is added to the built page only. The development server injects inline
 * scripts of its own to reload the page, which this policy would refuse.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  // React sets element styles directly, which counts as inline.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: file:",
  "media-src 'self' data: blob: mediastream: file:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: file: https://www.googleapis.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const contentSecurityPolicy = (): Plugin => ({
  name: 'musictutor-csp',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
    injectTo: 'head-prepend',
  }],
});

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  base: './',
  publicDir: 'public',
  test: { environment: 'jsdom', setupFiles: './src/testSetup.ts' },
});
