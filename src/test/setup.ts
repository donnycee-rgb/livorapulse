// Tests run in Node, which has no working localStorage: install a small
// in-memory one before any test file (and so any store) is imported. Node 22+
// ships an experimental global `localStorage` that only works with a valid
// `--localstorage-file`; stores capture the object at import time, so it must
// already be this one.
import { beforeEach } from 'vitest'

class MemoryStorage {
  private data = new Map<string, string>()
  get length() { return this.data.size }
  clear() { this.data.clear() }
  getItem(key: string) { return this.data.has(key) ? this.data.get(key)! : null }
  key(i: number) { return [...this.data.keys()][i] ?? null }
  removeItem(key: string) { this.data.delete(key) }
  setItem(key: string, value: string) { this.data.set(key, String(value)) }
}

const storage = new MemoryStorage()

Object.defineProperty(globalThis, 'localStorage', {
  value: storage,
  configurable: true,
  writable: true,
})

beforeEach(() => {
  storage.clear()
})
