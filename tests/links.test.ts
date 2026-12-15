import { describe, expect, it } from 'vitest';
import { compactUrl, splitLinks } from '../src/lib/links';

describe('automatic links', () => {
  it('displays compact links and retains their original destinations', () => {
    expect(splitLinks('Visit https://www.example.com/path?q=one now')).toEqual([
      { text: 'Visit ' }, { text: 'example.com/path?q=one', href: 'https://www.example.com/path?q=one' }, { text: ' now' },
    ]);
    expect(compactUrl('https://www.example.com/')).toBe('example.com');
  });

  it('keeps trailing prose punctuation outside the link', () => {
    expect(splitLinks('(https://example.com),')).toEqual([
      { text: '(' }, { text: 'example.com', href: 'https://example.com' }, { text: '),' },
    ]);
  });

  it('preserves balanced parentheses inside destinations', () => {
    expect(splitLinks('(https://en.wikipedia.org/wiki/Function_(mathematics)).')).toEqual([
      { text: '(' },
      { text: 'en.wikipedia.org/wiki/Function_(mathematics)', href: 'https://en.wikipedia.org/wiki/Function_(mathematics)' },
      { text: ').' },
    ]);
  });

  it('never makes script, data, file or malformed URLs clickable', () => {
    for (const input of ['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/a', 'https://']) {
      expect(splitLinks(input).every(part => !part.href)).toBe(true);
    }
  });

  it('handles multiple links and multiline notes', () => {
    const parts = splitLinks('https://one.example\nMore: http://two.example/a.');
    expect(parts.filter(p => p.href).map(p => p.href)).toEqual(['https://one.example', 'http://two.example/a']);
    expect(parts.some(p => p.text.includes('\nMore: '))).toBe(true);
  });
});
