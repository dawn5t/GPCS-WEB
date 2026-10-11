<script>
// Share scroll locks across drawer instances without overwriting inline body styles.
const scrollLocks = new WeakMap()

function lockScroll(body) {
  let lock = scrollLocks.get(body)
  if (!lock) {
    lock = { count: 0, hadClass: body.classList.contains('gpcs-drawer-open') }
    scrollLocks.set(body, lock)
  }
  lock.count += 1
  body.classList.add('gpcs-drawer-open')
  return () => {
    lock.count -= 1
    if (lock.count === 0) {
      if (!lock.hadClass) body.classList.remove('gpcs-drawer-open')
      scrollLocks.delete(body)
    }
  }
}
</script>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
})
const emit = defineEmits(['close'])
const dialog = ref(null)
const heading = ref(null)
const titleId = `gpcs-drawer-title-${useId()}`
let opener = null
let unlockScroll = null
let disposed = false

function release() {
  unlockScroll?.()
  unlockScroll = null
  const target = opener
  opener = null
  if (target?.isConnected && typeof target.focus === 'function') {
    target.focus({ preventScroll: true })
  }
}

function syncOpen() {
  const element = dialog.value
  if (disposed || !element) return
  if (props.open) {
    if (element.open) return
    opener ??= element.ownerDocument.activeElement
    element.showModal()
    unlockScroll ??= lockScroll(element.ownerDocument.body)
    heading.value?.focus({ preventScroll: true })
  } else {
    if (element.open) element.close()
    release()
  }
}

function requestClose() {
  // The parent owns visibility, including when it needs to keep a form open.
  emit('close')
}

function onNativeClose() {
  // close events are queued; an old event must not close a newly reopened drawer.
  if (disposed || dialog.value?.open) return
  if (props.open) {
    requestClose()
    nextTick(syncOpen)
  } else {
    release()
  }
}

function onSubmit(event) {
  const method = event.submitter?.getAttribute('formmethod')
    ?? event.target.getAttribute('method')
  if (method?.toLowerCase() === 'dialog') {
    // Native method="dialog" would bypass the controlled open prop.
    event.preventDefault()
    requestClose()
  }
}

function containTab(event) {
  if (event.key === 'Escape') {
    // Repeated native cancel events may be noncancelable. Keep visibility owned
    // by the parent by intercepting Escape before the browser closes the dialog.
    event.preventDefault()
    requestClose()
    return
  }
  if (event.key !== 'Tab') return
  const element = dialog.value
  const controls = Array.from(element.querySelectorAll(
    'a[href], area[href], button, input, select, textarea, iframe, object, embed, [tabindex], [contenteditable="true"]',
  )).filter((control) => control.tabIndex >= 0
    && !control.matches(':disabled')
    && !control.closest('[hidden], [inert], [aria-hidden="true"]')
    && control.getClientRects().length > 0
    && getComputedStyle(control).visibility !== 'hidden')
  const first = controls[0]
  const last = controls.at(-1)
  const active = element.ownerDocument.activeElement
  if (!first) {
    event.preventDefault()
    heading.value?.focus()
  } else if (!controls.includes(active) || (event.shiftKey ? active === first : active === last)) {
    event.preventDefault()
    ;(event.shiftKey ? last : first).focus()
  }
}

onMounted(syncOpen)
watch(() => props.open, syncOpen, { flush: 'post' })
onBeforeUnmount(() => {
  disposed = true
  if (dialog.value?.open) dialog.value.close()
  release()
})
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="gpcs-drawer"
      :aria-labelledby="titleId"
      @cancel.prevent="requestClose"
      @close="onNativeClose"
      @keydown="containTab"
      @submit.capture="onSubmit"
    >
      <header class="gpcs-drawer__header">
        <h2 :id="titleId" ref="heading" class="gpcs-drawer__title" tabindex="-1">{{ title }}</h2>
        <button type="button" class="gpcs-drawer__close" :aria-label="$t('ui.Close')" @click="requestClose">
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div class="gpcs-drawer__body"><slot /></div>
      <footer v-if="$slots.footer" class="gpcs-drawer__footer"><slot name="footer" /></footer>
    </dialog>
  </Teleport>
</template>
