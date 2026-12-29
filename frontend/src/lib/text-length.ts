export function codePointLength(value: string) {
  return Array.from(value).length;
}

export function utf8ByteLength(value: string) {
  return new TextEncoder().encode(value).length;
}
