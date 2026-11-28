import { describe, it, expect } from 'vitest';
import { safeExternalUrl } from './safeUrl';

describe('safeExternalUrl', () => {
  it('allows valid https and http URLs', () => {
    expect(safeExternalUrl('https://example.com/test')).toBe('https://example.com/test');
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com/');
  });

  it('prefixes domain names missing protocol with https://', () => {
    expect(safeExternalUrl('instagram.com/user')).toBe('https://instagram.com/user');
    expect(safeExternalUrl('www.vendor.co.id/catalog')).toBe('https://www.vendor.co.id/catalog');
  });

  it('rejects unsafe protocols (javascript:, data:, vbscript:)', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==')).toBeNull();
    expect(safeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalUrl('file:///etc/passwd')).toBeNull();
  });

  it('rejects invalid or empty inputs', () => {
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl('   ')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
    expect(safeExternalUrl(12345)).toBeNull();
  });
});
