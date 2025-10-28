<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { getTextFromMessage } from '@nuxt/ui/utils/ai'

const route = useRoute()
const { t, locale } = useI18n()
const toast = useToast()
const clipboard = useClipboard()
const { isAuthenticated, login } = useFactorialAuth()

// Redirect if not authenticated
if (!isAuthenticated.value) {
  navigateTo('/')
}

const threadId = ref(route.params.id as string)
const { messages, status, error, loadThread, sendMessage, stop, regenerate } = useFactorialChat(threadId)

const input = ref('')
const showDetails = ref<Record<string, boolean>>({})

// Load thread on mount
onMounted(async () => {
  try {
    await loadThread(threadId.value)
  } catch (err) {
    toast.add({
      title: 'Error',
      description: 'Failed to load chat',
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
    navigateTo('/')
  }
})

function handleSubmit(e: Event) {
  e.preventDefault()
  if (input.value.trim()) {
    sendMessage(input.value, locale.value)
    input.value = ''
  }
}

const copied = ref(false)

function copy(message: any) {
  const text = getTextFromMessage(message)
  clipboard.copy(text)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

function toggleDetails(messageId: string) {
  showDetails.value[messageId] = !showDetails.value[messageId]
}
</script>

<template>
  <UDashboardPanel id="chat" class="relative" :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <DashboardNavbar />
    </template>

    <template #body>
      <UContainer class="flex-1 flex flex-col gap-4 sm:gap-6">
        <!-- Messages -->
        <UChatMessages
          :messages="messages as any"
          :status="status"
          :assistant="status !== 'streaming' ? { 
            actions: [
              { 
                label: t('messages.copy'), 
                icon: copied ? 'i-lucide-copy-check' : 'i-lucide-copy', 
                onClick: copy 
              }
            ] 
          } : { actions: [] }"
          class="lg:pt-(--ui-header-height) pb-4 sm:pb-6"
          :spacing-offset="160"
        >
          <template #content="{ message }">
            <div class="space-y-4">
              <!-- Render text parts with markdown -->
              <template v-for="(part, index) in message.parts" :key="`${part.type}-${index}`">
                <!-- Text content -->
                <MDCCached
                  v-if="part.type === 'text' && part.text"
                  :value="part.text"
                  :cache-key="`${message.id}-${index}`"
                  unwrap="p"
                  :parser-options="{ highlight: false }"
                />

                <!-- Tool Call Info -->
                <UCard 
                  v-else-if="part.type === 'tool-call'"
                  class="bg-muted/50"
                >
                  <template #header>
                    <div class="flex items-center gap-2">
                      <UIcon name="i-lucide-wrench" class="w-4 h-4" />
                      <span class="text-sm font-medium">
                        {{ t('chat.toolExecuting', { tool: (part as any).toolName }) }}
                      </span>
                    </div>
                  </template>

                  <!-- Toggle details -->
                  <UButton
                    :label="showDetails[`${message.id}-${index}`] ? t('messages.hideDetails') : t('messages.details')"
                    variant="link"
                    size="xs"
                    @click="toggleDetails(`${message.id}-${index}`)"
                  />

                  <!-- Details content -->
                  <div v-if="showDetails[`${message.id}-${index}`]" class="mt-2">
                    <pre class="text-xs overflow-auto">{{ JSON.stringify((part as any).args, null, 2) }}</pre>
                  </div>
                </UCard>

                <!-- Tool Result -->
                <UCard 
                  v-else-if="part.type === 'tool-result'"
                  :class="(part as any).result?.success ? 'bg-success/10' : 'bg-error/10'"
                >
                  <template #header>
                    <div class="flex items-center gap-2">
                      <UIcon 
                        :name="(part as any).result?.success ? 'i-lucide-check-circle' : 'i-lucide-x-circle'" 
                        class="w-4 h-4" 
                      />
                      <span class="text-sm font-medium">{{ (part as any).result?.message || 'Result' }}</span>
                    </div>
                  </template>

                  <!-- Toggle raw data -->
                  <UButton
                    v-if="(part as any).result?.data"
                    :label="showDetails[`${message.id}-${index}-result`] ? t('messages.hideDetails') : t('messages.details')"
                    variant="link"
                    size="xs"
                    class="mt-2"
                    @click="toggleDetails(`${message.id}-${index}-result`)"
                  />

                  <div v-if="showDetails[`${message.id}-${index}-result`]" class="mt-2">
                    <pre class="text-xs overflow-auto">{{ JSON.stringify((part as any).result?.data, null, 2) }}</pre>
                  </div>
                </UCard>
              </template>
            </div>
          </template>
        </UChatMessages>

        <!-- Input -->
        <UChatPrompt
          v-model="input"
          variant="subtle"
          :placeholder="t('chat.inputPlaceholder')"
          class="sticky bottom-0 [view-transition-name:chat-prompt] rounded-b-none z-10"
          @submit="handleSubmit"
        >
          <UChatPromptSubmit
            :status="status"
            color="neutral"
            @stop="stop"
            @reload="regenerate"
          />
        </UChatPrompt>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>