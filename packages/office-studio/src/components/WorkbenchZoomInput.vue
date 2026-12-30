<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Button, Dropdown, Form, FormItem, Input } from 'antdv-next'
import { ChevronDown } from 'lucide-vue-next'
import { parseViewZoomPercent } from '../domain/view-zoom.ts'

const props = defineProps<{ getOwner: () => unknown; value: number; presets: readonly number[]; label: string; disabled?: boolean }>()
const emit = defineEmits<{ change: [percent: number] }>()
const draft = shallowRef<{ owner: unknown; text: string; dirty: boolean }>()
const open = ref(false), inputKey = ref(0)
let composing = false, alive = true
function discard(): void { draft.value = undefined; composing = false; open.value = false }
watch([() => props.getOwner(), () => props.disabled], () => {
  if (draft.value || composing) inputKey.value++
  discard()
}, { flush: 'sync' })
onBeforeUnmount(() => { alive = false; discard() })
function begin(): void {
  if (!props.disabled) draft.value = { owner: props.getOwner(), text: String(props.value), dirty: false }
}
function edit(text: unknown): void {
  if (draft.value) draft.value = { ...draft.value, text: String(text ?? ''), dirty: true }
}
function commit(): void {
  const pending = draft.value
  draft.value = undefined
  const incomplete = composing
  composing = false
  // Focus alone must not undo a newer zoom applied by a shortcut or Facade.
  if (!alive || incomplete || props.disabled || !pending?.dirty || pending.owner !== props.getOwner()) return
  const value = parseViewZoomPercent(pending.text)
  if (value !== undefined && value !== props.value) emit('change', value)
}
function key(event: KeyboardEvent): void {
  event.stopPropagation()
  if (composing || event.isComposing || event.keyCode === 229 || event.key !== 'Enter') return
  event.preventDefault()
  commit()
  const input = event.target as HTMLInputElement
  if (input.ownerDocument.activeElement === input) input.blur()
}
const menu = computed(() => {
  const owner = props.getOwner()
  return {
    items: props.presets.map(value => ({ key: String(value), label: value + '%' })),
    selectable: true, selectedKeys: [String(props.value)],
    onClick: ({ key }: { key: string | number }) => {
      open.value = false
      const value = Number(key)
      if (alive && !props.disabled && props.getOwner() === owner && props.presets.includes(value)) emit('change', value)
    },
  }
})
</script>

<template>
  <Form layout="inline" class="workbench-zoom-input" @submit.prevent>
    <FormItem><Input :key="inputKey" size="small" :aria-label="label" :disabled="disabled" :value="draft?.text ?? value + '%'"
      @focus="begin" @update:value="edit"
      @keydown="key" @blur="commit" @compositionstart="composing = true" @compositionend="composing = false" /></FormItem>
    <Dropdown v-model:open="open" :disabled="disabled" :trigger="['click']" placement="topRight" :menu="menu">
      <Button type="text" size="small" :disabled="disabled" :aria-label="label + '预设'" :aria-expanded="open"><ChevronDown :size="12" aria-hidden="true" /></Button>
    </Dropdown>
  </Form>
</template>

<style scoped>
.workbench-zoom-input { display: inline-flex; flex-wrap: nowrap; align-items: center; }
.workbench-zoom-input :deep(.ant-form-item) { margin: 0; }
.workbench-zoom-input :deep(.ant-input) { box-sizing: border-box; width: 54px; text-align: center; font-variant-numeric: tabular-nums; }
.workbench-zoom-input :deep(.ant-btn) { padding-inline: 3px; }
</style>
