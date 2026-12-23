import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync, realpathSync, statSync, createReadStream, openSync, fstatSync, readFileSync, closeSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'

export function which(cmd: string): string | null {
  const windows = process.platform === 'win32'
  try {
    const found = execFileSync(windows ? 'where' : 'which', [cmd]).toString().split(/\r?\n/).filter(Boolean)
    // npm leaves three files on Windows, and `where` lists first the one with no extension: a
    // script for a Unix shell, which Windows cannot run.
    return (windows ? found.find(path => /\.(exe|cmd|bat)$/i.test(path)) : found[0]) ?? null
  } catch {
    return null
  }
}

export function writeAtomic(dest: string, data: Uint8Array | Buffer): void {
  const tmp = dest + '.tmp'
  writeFileSync(tmp, data)
  renameSync(tmp, dest)
}

// Escapes the five XML metacharacters for safe interpolation into XML text or
// attribute values. The ampersand replacement must run first to avoid
// double-escaping the entities produced by the others.
export function escapeXml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export type PathError = 'invalid_path' | 'path_not_allowed' | 'not_a_regular_file'

// Canonicalizes a user-supplied path (resolving symlinks / `..`), enforces an
// optional directory whitelist, and rejects anything that is not a regular file.
export function validateFilePath(
  rawPath: string,
  whitelist: string[]
): { path: string } | { error: PathError; details: string } {
  let canonical: string
  try {
    canonical = realpathSync(rawPath)
  } catch (e: any) {
    return { error: 'invalid_path', details: String(e?.message ?? e) }
  }
  if (whitelist.length > 0) {
    const allowed = whitelist.some(dir => {
      // Canonicalize the whitelist root too. Otherwise a real path under a
      // symlinked temp/root directory is incorrectly rejected, and the
      // comparison is not consistently symlink-safe on both sides.
      let root: string
      try {
        root = realpathSync(resolve(dir))
      } catch {
        return false
      }
      return canonical === root || canonical.startsWith(root + sep)
    })
    if (!allowed) return { error: 'path_not_allowed', details: `${canonical} is outside allowed directories` }
  }
  let st
  try {
    st = statSync(canonical)
  /* c8 ignore next 2 — race condition: realpathSync succeeded but statSync failed immediately after */
  } catch (e: any) {
    return { error: 'invalid_path', details: String(e?.message ?? e) }
  }
  if (!st.isFile()) return { error: 'not_a_regular_file', details: `${canonical} is not a regular file` }
  return { path: canonical }
}

// Streams a SHA-256 digest without loading the whole file into memory, aborting
// if the file exceeds maxBytes. Rejects with an Error whose message starts with
// "file_too_large" when the cap is hit.
export async function hashFileStreaming(filePath: string, maxBytes: number): Promise<string> {
  const hash = createHash('sha256')
  let bytesRead = 0
  const limiter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      bytesRead += chunk.length
      if (bytesRead > maxBytes) cb(new Error(`file_too_large: exceeds ${maxBytes} bytes`))
      else cb(null, chunk)
    },
  })
  await pipeline(createReadStream(filePath), limiter, hash)
  return hash.digest('hex')
}

// OTS receipts are normally kilobytes, and a proof is read whole into memory before the
// parser sees it. @otskit/client refuses anything larger too.
export const MAX_PROOF_BYTES = 1024 * 1024

type ProofReadError = { error: 'proof_missing' | 'storage_error' | 'file_too_large'; details: string }

/**
 * Reads a stored proof through one descriptor, so the size that was checked is the size
 * that is read. The path is never part of the answer: it is the server's, not the agent's.
 */
/**
 * A stored proof for the tools that hand it to the client: the bytes, or the error to answer
 * with. A file that is gone is the storage's failure there, as it was before the limit.
 */
export function storedProof(path: string): Buffer | { error: 'storage_error' | 'file_too_large'; details: string } {
  const read = readProofFile(path)
  if (Buffer.isBuffer(read)) return read
  return { error: read.error === 'file_too_large' ? read.error : 'storage_error', details: read.details }
}

export function readProofFile(path: string): Buffer | ProofReadError {
  let fd: number
  try {
    fd = openSync(path, 'r')
  } catch (e) {
    const code = String((e as NodeJS.ErrnoException).code)
    return code === 'ENOENT'
      ? { error: 'proof_missing', details: 'The proof file is no longer on disk' }
      : { error: 'storage_error', details: `Cannot open the proof file: ${code}` }
  }
  try {
    const st = fstatSync(fd)
    if (!st.isFile()) return { error: 'storage_error', details: 'The proof path is not a regular file' }
    if (st.size > MAX_PROOF_BYTES) return { error: 'file_too_large', details: `proof exceeds ${MAX_PROOF_BYTES} bytes` }
    return readFileSync(fd)
  } catch (e) {
    return { error: 'storage_error', details: `Cannot read the proof file: ${String((e as NodeJS.ErrnoException).code)}` }
  } finally {
    closeSync(fd)
  }
}
