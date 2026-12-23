/** Bytes of an attestation: an 8-byte tag and a payload under 1 KiB or so (LEB128 length). */
const varint = (n: number): number[] => (n < 128 ? [n] : [(n & 127) | 128, ...varint(n >> 7)])
const varbytes = (b: Buffer): Buffer => Buffer.concat([Buffer.from(varint(b.length)), b])
const attestation = (tag: string, payload: Buffer): Buffer =>
  Buffer.concat([Buffer.from([0]), Buffer.from(tag, 'hex'), varbytes(payload)])

export const pending = (uri: string): Buffer => attestation('83dfe30d2ef90c8e', varbytes(Buffer.from(uri)))
export const bitcoin = (height: number): Buffer => attestation('0588960d73d71901', Buffer.from(varint(height)))
export const unknown = (): Buffer => attestation('0102030405060708', Buffer.from('x'))

/** An .ots file written by hand: a SHA-256 hash with these attestations directly under it. */
export function proofOf(attestations: Buffer[], hash = 'a'.repeat(64)): Buffer {
  return Buffer.concat([
    Buffer.from('004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294', 'hex'),
    Buffer.from([1, 8]),
    Buffer.from(hash, 'hex'),
    // 0xff: another item follows this one.
    ...attestations.flatMap((a, i) => (i < attestations.length - 1 ? [Buffer.from([0xff]), a] : [a])),
  ])
}
