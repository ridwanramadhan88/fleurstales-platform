import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeEach } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { useUserStore } from '../store/userStore'

const realSetTimeout = globalThis.setTimeout


// Store-level tests that do not explicitly set a session use the normal
// scheduled Admin branch. Tests for the off-shift/no-branch case set
// branchId: undefined explicitly.
beforeEach(() => {
  const user = useUserStore.getState()
  if (user.role === 'admin' && !user.branchId) {
    useUserStore.setState({ branchId: 'Kedamaian' })
  }
})

if (typeof HTMLElement !== 'undefined') {
  Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: {
      configurable: true,
      value: () => false,
    },
    setPointerCapture: {
      configurable: true,
      value: () => undefined,
    },
    releasePointerCapture: {
      configurable: true,
      value: () => undefined,
    },
    scrollIntoView: {
      configurable: true,
      value: () => undefined,
    },
  })

  afterEach(() => cleanup())

  // Radix dialogs restore focus in a zero-delay timer after unmount. Let it run
  // while jsdom still exists; otherwise it can fire after the file's teardown
  // and fail the run as an unhandled error.
  afterAll(() => new Promise<void>((resolve) => { realSetTimeout(resolve, 0) }))
}

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class TestIntersectionObserver {
  readonly root = null
  readonly rootMargin = '0px'
  readonly thresholds = [0]
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

Object.defineProperty(globalThis, 'ResizeObserver', {
  configurable: true,
  value: TestResizeObserver,
})

Object.defineProperty(globalThis, 'IntersectionObserver', {
  configurable: true,
  value: TestIntersectionObserver,
})

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: () => undefined,
  })
}
