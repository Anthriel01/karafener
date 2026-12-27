/** The page asks for these files before the script runs: a stale entry would be fetched for nothing. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kitUrl, quayTexture } from '../src/content/environment/manifest';

const page = readFileSync('index.html', 'utf8');
const links = [...page.matchAll(/<link rel="preload"[^>]*>/g)].map(([tag]) => ({
  tag,
  href: /href="\/([^"]+)"/.exec(tag)?.[1] ?? '',
}));

describe('index.html preloads', () => {
  it.each(links.map((link) => [link.href, link] as const))('%s exists', (href) => {
    expect(existsSync(`assets/${href}`)).toBe(true);
  });

  it('name what the first room is built from', () => {
    expect(links.map((link) => link.href)).toEqual(expect.arrayContaining([kitUrl, quayTexture]));
  });

  it('match how the game asks, or the file is fetched twice', () => {
    // Models go through fetch() and textures through a cross-origin image; the title painting is a plain <img>.
    for (const { href, tag } of links) {
      if (href.endsWith('.glb')) expect(tag).toMatch(/as="fetch" crossorigin/);
      else if (href.startsWith('textures/')) expect(tag).toMatch(/as="image".* crossorigin/);
      else if (href.startsWith('art/')) expect(tag).not.toContain('crossorigin');
    }
  });
});
