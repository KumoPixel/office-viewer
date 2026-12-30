<script setup lang="ts">
import WorkbenchZoomInput from '../WorkbenchZoomInput.vue'
import WorkbenchZoomSlider from '../WorkbenchZoomSlider.vue'
import { PDF_MIN_VIEW_PERCENT, PDF_ZOOM_PRESETS, pdfInputPageIndex, pdfPageNumberDraft } from '../../features/pdf/pdf-view-input.ts'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Button, Form, FormItem, Input, Select, Tooltip, theme } from 'antdv-next'
import { Minus, PanelLeft, Plus } from 'lucide-vue-next'

const props = defineProps<{ owner: unknown; revision: number; isCurrent: (owner: unknown, revision: number, pageId: string) => boolean
  getZoomOwner: () => unknown; labelChoices?: { label: string; value: string }[]; pageId: string; index: number; count: number; percentage: number; zoomDisabled?: boolean; zoomInDisabled?: boolean; zoomOutDisabled?: boolean
  navigationDisabled?: boolean; sidebarDisabled?: boolean; sidebarOpen: boolean; sidebarVisible: boolean }>()
const emit = defineEmits<{ navigate: [index: number]; navigateLabel: [pageId: string]; zoom: [value: number]; zoomStep: [delta: number]; sidebar: [] }>()
const { token } = theme.useToken()
const draft = ref<string>()
const number = computed(() => draft.value ?? String(props.index + 1))
const inputKey = ref(0)
let composing = false
let pageTimer: ReturnType<typeof setTimeout> | undefined
function resetNumber(): void {
  clearTimeout(pageTimer)
  draft.value = undefined
  // A late compositionend from the previous session must not edit its successor.
  if (composing) inputKey.value++
  composing = false
}

watch([() => props.owner, () => props.revision, () => props.index, () => props.pageId,
  () => props.count, () => props.navigationDisabled], resetNumber, { flush: 'sync' })
onBeforeUnmount(resetNumber)

function editNumber(value: unknown): void {
  if (props.navigationDisabled) return
  draft.value = pdfPageNumberDraft(String(value ?? ''))
  schedulePageCommit()
}

function schedulePageCommit() {
  clearTimeout(pageTimer)
  if (draft.value !== undefined && !composing) pageTimer = setTimeout(commit, 500)
}
function commit(): void {
  if (composing || draft.value === undefined) return
  const index = pdfInputPageIndex(draft.value, props.count)
  // Consume before dispatch: listeners can blur the input synchronously.
  resetNumber()
  if (!props.navigationDisabled && index !== undefined && index !== props.index
    && props.isCurrent(props.owner, props.revision, props.pageId)) emit('navigate', index)
}
function key(event: KeyboardEvent): void {
  if (composing || event.isComposing || event.keyCode === 229 || props.navigationDisabled) return
  if (event.key === 'Enter') {
    event.preventDefault()
    const input = event.target as HTMLInputElement
    commit()
    if (input.ownerDocument.activeElement === input) input.blur()
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    // Preserve the keyboard stepping previously provided by InputNumber.
    event.preventDefault()
    const page = pdfInputPageIndex(number.value, props.count) ?? props.index
    editNumber(Math.max(1, Math.min(props.count, page + 1 + (event.key === 'ArrowUp' ? 1 : -1))))
  }
}

</script>

<template>
  <footer class="pdf-status" aria-label="PDF 状态栏">
    <Form layout="inline" class="pdf-status-pages" @submit.prevent>
      <FormItem><Input :key="inputKey" class="pdf-status-number" :value="number" @update:value="editNumber" size="small"
        inputmode="numeric" role="spinbutton" :aria-valuemin="1" :aria-valuemax="count" :aria-valuenow="(pdfInputPageIndex(number, count) ?? index) + 1"
        aria-label="跳转页码" :disabled="navigationDisabled" @keydown="key" @blur="composing ? resetNumber() : commit()"
        @compositionstart="composing = true; schedulePageCommit()" @compositionend="composing = false; schedulePageCommit()" /></FormItem>
      <span class="pdf-count">/ {{ count }}</span>
      <FormItem v-if="labelChoices"><Select class="pdf-status-label" aria-label="按页面标签跳转" size="small" :value="pageId" :options="labelChoices"
        :virtual="labelChoices.length > 80" show-search option-filter-prop="label" :disabled="navigationDisabled"
        @update:value="id => { if (!navigationDisabled && typeof id === 'string' && labelChoices?.some(choice => choice.value === id) && isCurrent(owner, revision, pageId)) emit('navigateLabel', id) }" /></FormItem>
    </Form>
    <div class="pdf-status-zoom">
      <Button type="text" size="small" title="缩小" aria-label="缩小" :disabled="zoomDisabled || zoomOutDisabled || percentage <= PDF_MIN_VIEW_PERCENT" @click="emit('zoomStep', -10)"><template #icon><Minus :size="15" /></template></Button>
      <Form layout="inline"><FormItem><WorkbenchZoomSlider class="pdf-zoom-slider" :get-owner="getZoomOwner" :min="PDF_MIN_VIEW_PERCENT" :value="percentage" :disabled="zoomDisabled"
        label="PDF 缩放" @change="value => emit('zoom', value)" /></FormItem></Form>
      <Button type="text" size="small" title="放大" aria-label="放大" :disabled="zoomDisabled || zoomInDisabled || percentage >= 400" @click="emit('zoomStep', 10)"><template #icon><Plus :size="15" /></template></Button>
      <WorkbenchZoomInput :get-owner="getZoomOwner" :value="percentage" :presets="PDF_ZOOM_PRESETS" :disabled="zoomDisabled" label="PDF 缩放百分比" @change="value => emit('zoom', Math.max(PDF_MIN_VIEW_PERCENT, value))" />
      <Tooltip v-if="sidebarVisible" :title="sidebarOpen ? '隐藏页面导航' : '打开页面导航'">
        <Button type="text" size="small" aria-label="页面导航" :aria-pressed="sidebarOpen" :disabled="sidebarDisabled" @click="emit('sidebar')"><template #icon><PanelLeft :size="15" /></template></Button>
      </Tooltip>
    </div>
  </footer>
</template>

<style scoped>
.pdf-status { display: flex; min-height: 36px; align-items: center; justify-content: space-between; gap: 2px 8px; flex-wrap: wrap; padding-inline: 20px; border-top: 1px solid v-bind('token.colorBorderSecondary'); }
.pdf-status-zoom { display: flex; flex-wrap: wrap; }
.pdf-status-pages, .pdf-status-zoom { align-items: center; gap: 4px; }
.pdf-status :deep(.ant-form-item) { margin: 0; }
.pdf-status-number { width: 40px; height: 24px; padding-inline: 4px; text-align: center; font-size: 12px; font-variant-numeric: tabular-nums; }
.pdf-status-label { width: clamp(90px, 12vw, 160px); }
.pdf-zoom-slider { width: clamp(60px, 12vw, 126px); }
.pdf-count { color: v-bind('token.colorTextSecondary'); font-size: 12px; white-space: nowrap; }
</style>
