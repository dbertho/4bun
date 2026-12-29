export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_USER_NAME_LENGTH = 80;
export const MAX_CAPTION_LENGTH = 500;

export function normalizeUserName(value: string | null): string {
  return value?.trim().slice(0, MAX_USER_NAME_LENGTH) ?? '';
}

export function normalizeCaption(value: string | null): string {
  return value?.trim().slice(0, MAX_CAPTION_LENGTH) ?? '';
}

export function validateTextLengths(userName: string, caption: string): string | null {
  if (userName.length > MAX_USER_NAME_LENGTH) {
    return `User name must be ${MAX_USER_NAME_LENGTH} characters or fewer.`;
  }
  if (caption.length > MAX_CAPTION_LENGTH) {
    return `Caption must be ${MAX_CAPTION_LENGTH} characters or fewer.`;
  }
  return null;
}
