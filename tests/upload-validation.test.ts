import { describe, expect, it } from 'vitest';
import {
  MAX_CAPTION_LENGTH,
  MAX_USER_NAME_LENGTH,
  normalizeCaption,
  normalizeUserName,
  validateTextLengths,
} from '@/lib/upload-validation';

describe('upload validation', () => {
  it('allows optional empty user name and caption', () => {
    expect(validateTextLengths('', '')).toBeNull();
    expect(normalizeUserName(null)).toBe('');
    expect(normalizeCaption(null)).toBe('');
  });

  it('trims values and enforces field lengths', () => {
    expect(normalizeUserName('  Alice  ')).toBe('Alice');
    expect(normalizeCaption('  Hello  ')).toBe('Hello');
    expect(validateTextLengths('a'.repeat(MAX_USER_NAME_LENGTH + 1), '')).toMatch('User name');
    expect(validateTextLengths('', 'a'.repeat(MAX_CAPTION_LENGTH + 1))).toMatch('Caption');
  });
});
