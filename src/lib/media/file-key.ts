// The keys of stored files, apart from the storage itself: the forms in the browser check them too.

const keyPattern = /^[a-z]{1,32}\/[0-9a-f]{32}\.webp$/;

// The only shape a key can have, so none leads outside the storage folder.
export function isFileKey(key: string): boolean {
  return keyPattern.test(key);
}
