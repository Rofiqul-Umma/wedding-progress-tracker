import { describe, it, expect } from 'vitest';
import {
  serializeAttachment,
  parseAttachment,
  isImageAttachment,
  MAX_ATTACHMENT_BYTES,
  MAX_NON_IMAGE_BYTES,
  readFileAttachment,
  FileTooLargeError,
} from './attachments';
import type { Attachment } from '@domain/entities/types';

const img: Attachment = {
  name: 'ring.jpg',
  type: 'image/jpeg',
  data: 'data:image/jpeg;base64,AAAA',
};
const pdf: Attachment = {
  name: 'quote.pdf',
  type: 'application/pdf',
  data: 'data:application/pdf;base64,BBBB',
};

describe('serializeAttachment / parseAttachment', () => {
  it('round-trips an attachment', () => {
    expect(parseAttachment(serializeAttachment(img))).toEqual(img);
    expect(parseAttachment(serializeAttachment(pdf))).toEqual(pdf);
  });

  it('serializes null/undefined to an empty string', () => {
    expect(serializeAttachment(null)).toBe('');
    expect(serializeAttachment(undefined)).toBe('');
  });

  it('parses empty, null, and garbage input to null', () => {
    expect(parseAttachment('')).toBeNull();
    expect(parseAttachment(null)).toBeNull();
    expect(parseAttachment(undefined)).toBeNull();
    expect(parseAttachment('not json')).toBeNull();
    expect(parseAttachment('{}')).toBeNull();
    expect(parseAttachment('{"name":"x"}')).toBeNull();
  });

  it('fills missing name/type when data is present', () => {
    const parsed = parseAttachment('{"data":"data:text/plain;base64,CC"}');
    expect(parsed).toEqual({
      name: 'file',
      type: 'application/octet-stream',
      data: 'data:text/plain;base64,CC',
    });
  });
});

describe('isImageAttachment', () => {
  it('is true only for image types', () => {
    expect(isImageAttachment(img)).toBe(true);
    expect(isImageAttachment(pdf)).toBe(false);
    expect(isImageAttachment(null)).toBe(false);
  });
});

describe('MAX_ATTACHMENT_BYTES and MAX_NON_IMAGE_BYTES', () => {
  it('is roughly 1.5 MB for images and 680 KB for non-images', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(Math.round(1.5 * 1024 * 1024));
    expect(MAX_NON_IMAGE_BYTES).toBe(680 * 1024);
  });

  it('rejects non-image files exceeding MAX_NON_IMAGE_BYTES', async () => {
    const bigDoc = new File(['a'.repeat(700 * 1024)], 'contract.pdf', {
      type: 'application/pdf',
    });
    await expect(readFileAttachment(bigDoc)).rejects.toBeInstanceOf(FileTooLargeError);

    const smallDoc = new File(['small'], 'contract.pdf', {
      type: 'application/pdf',
    });
    const parsed = await readFileAttachment(smallDoc);
    expect(parsed.name).toBe('contract.pdf');
    expect(parsed.type).toBe('application/pdf');
  });
});
