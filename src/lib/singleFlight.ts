/**
 * Guards a payment submission so it can only be in flight once. Acquire before asking the
 * wallet to sign and release only when the attempt has finished, so a double click, a second
 * tab of the same form, or a re-render can never send the same payment twice.
 */
export interface SingleFlight {
  tryAcquire: () => boolean
  release: () => void
  readonly busy: boolean
}

export function createSingleFlight(): SingleFlight {
  let busy = false
  return {
    tryAcquire() {
      if (busy) return false
      busy = true
      return true
    },
    release() {
      busy = false
    },
    get busy() {
      return busy
    },
  }
}
