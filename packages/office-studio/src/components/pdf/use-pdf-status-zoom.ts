import { onScopeDispose, ref, watch } from 'vue'
import type { PdfZoom } from '../../features/pdf/pdf-workbench-actions.ts'

/** Only a successful footer command can start or extend the pdfs-ui Ef preview. */
export function usePdfStatusZoom(readZoom: () => PdfZoom, readSession: () => unknown) {
  const preview = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let pendingScroll: (() => void) | undefined
  let disposed = false
  function finish(): void {
    clearTimeout(timer)
    timer = undefined
    pendingScroll = undefined
    preview.value = false
  }
  // Any other zoom source takes over immediately. A footer change re-arms the
  // preview after the command and its synchronous listeners have returned.
  watch([readZoom, readSession], finish, { flush: 'sync' })
  onScopeDispose(() => { disposed = true; finish() })

  function deferScroll(update: () => void): boolean {
    // Keep the first rollback position. The callback reads the final viewport.
    if (!preview.value) return false
    pendingScroll ??= update
    return true
  }
  function change(execute: () => boolean): void {
    if (disposed) return
    const before = readZoom(), session = readSession()
    if (!execute() || disposed || session !== readSession()) return
    const after = readZoom()
    if (typeof after !== 'number' || after === before) return
    clearTimeout(timer)
    preview.value = true
    timer = setTimeout(() => {
      const update = pendingScroll
      finish()
      update?.()
    }, 180)
  }
  return { preview, change, deferScroll }
}
