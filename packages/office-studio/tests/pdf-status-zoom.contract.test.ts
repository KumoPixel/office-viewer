import { effectScope, ref, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePdfStatusZoom } from '../src/components/pdf/use-pdf-status-zoom.ts'
import type { PdfZoom } from '../src/features/pdf/pdf-workbench-actions.ts'

function setup() {
  vi.useFakeTimers()
  const scope = effectScope(), zoom = ref<PdfZoom>('fit-page'), session = shallowRef({})
  const { change, preview, deferScroll } = scope.run(() => usePdfStatusZoom(() => zoom.value, () => session.value))!
  function apply(value: PdfZoom) { change(() => { zoom.value = value; return true }) }
  return { scope, zoom, session, change, preview, apply, deferScroll }
}

afterEach(() => { vi.useRealTimers() })

describe('PDF status zoom preview', () => {
  it('holds until 180 ms after the last accepted change, ignoring vetoes and unchanged values', () => {
    const { scope, change, preview, apply } = setup()
    change(() => false)
    expect(preview.value).toBe(false)
    apply(100)
    vi.advanceTimersByTime(160)
    apply(140)
    vi.advanceTimersByTime(130)
    change(() => false)
    apply(140)
    vi.advanceTimersByTime(49)
    expect(preview.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(preview.value).toBe(false)
    scope.stop()
  })

  it('defers page activation until the last viewport is available without crossing sessions', () => {
    const { scope, preview, session, apply, deferScroll } = setup()
    const activate = vi.fn()
    let page = 2
    apply(175)
    deferScroll(() => activate(1, page, preview.value))
    page = 3
    deferScroll(() => activate(2, page, preview.value))
    expect(activate).not.toHaveBeenCalled()
    vi.advanceTimersByTime(180)
    expect(activate).toHaveBeenCalledExactlyOnceWith(1, 3, false)
    apply(150)
    deferScroll(activate)
    session.value = {}
    vi.advanceTimersByTime(180)
    expect(activate).toHaveBeenCalledTimes(1)
    scope.stop()
  })

  it('yields to another zoom source, a replacement session or a disposal inside the command', () => {
    const { scope, change, preview, apply, session, zoom } = setup()
    apply(120)
    zoom.value = 90
    expect(preview.value).toBe(false)
    apply(155)
    session.value = {}
    expect(preview.value).toBe(false)
    change(() => { zoom.value = 200; session.value = {}; return true })
    expect(preview.value).toBe(false)
    apply(110)
    expect(preview.value).toBe(true)
    change(() => { zoom.value = 175; scope.stop(); return true })
    expect(preview.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})
