<script setup lang="ts">
const { t, locale } = useI18n()
const { isAuthenticated, login, user, isApiKeyMode, isLoading } = useFactorialAuth()
const toast = useToast()

// Handle OAuth callback
const route = useRoute()
onMounted(() => {
  if (route.query.token) {
    const { handleCallback } = useFactorialAuth()
    handleCallback(route.query.token as string)
    // Clean up URL
    navigateTo('/', { replace: true })
  }
})

const input = ref('')
const loading = ref(false)
const threadId = ref<string | null>(null)
const { sendMessage, messages, status } = useFactorialChat(threadId)

async function createChat(prompt: string) {
  if (!isAuthenticated.value) {
    toast.add({
      title: t('chat.notConnected'),
      description: t('chat.pleaseConnect'),
      icon: 'i-lucide-alert-circle',
      color: 'warning'
    })
    return
  }

  input.value = prompt
  loading.value = true
  
  try {
    // Create new thread by sending first message
    await sendMessage(prompt, locale.value)
    
    // Navigate to the chat room after thread is created
    if (threadId.value) {
      navigateTo(`/chat/${threadId.value}`)
    }
  } catch (error: any) {
    toast.add({
      title: 'Error',
      description: error.message || 'Failed to send message',
      icon: 'i-lucide-x-circle',
      color: 'error'
    })
  } finally {
    loading.value = false
    input.value = ''
  }
}

function onSubmit() {
  if (input.value.trim()) {
    createChat(input.value)
  }
}

const quickActions = computed(() => [
  {
    label: t('quickActions.clockIn'),
    icon: 'i-lucide-log-in',
    prompt: 'Clock me in now'
  },
  {
    label: t('quickActions.clockOut'),
    icon: 'i-lucide-log-out',
    prompt: 'Clock me out now'
  },
  {
    label: t('quickActions.checkStatus'),
    icon: 'i-lucide-activity',
    prompt: 'What is my attendance status today?'
  },
  {
    label: t('quickActions.findEmployee'),
    icon: 'i-lucide-search',
    prompt: 'Find employee'
  },
  {
    label: t('quickActions.viewAttendance'),
    icon: 'i-lucide-calendar',
    prompt: 'Show my attendance for this month'
  }
])
</script>

<template>
  <UDashboardPanel id="home" :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <DashboardNavbar />
    </template>

    <template #body>
      <UContainer class="flex-1 flex flex-col justify-center gap-4 sm:gap-6 py-8">

        <!-- Show messages if any -->
        <div v-if="messages.length > 0" class="mt-8 space-y-4">
          <UChatMessages
            :messages="messages as any"
            :status="status"
            class="max-w-3xl mx-auto"
          >
            <template #content="{ message }">
              <div class="space-y-4">
                <!-- Render text parts with markdown -->
                <template v-for="(part, index) in message.parts" :key="`${part.type}-${index}`">
                  <!-- Text content with streaming support -->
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
                          {{ t('chat.toolExecuting', { tool: part.toolName }) }}
                        </span>
                      </div>
                    </template>
                    <pre class="text-xs overflow-auto mt-2">{{ JSON.stringify(part.args, null, 2) }}</pre>
                  </UCard>

                  <!-- Tool Result -->
                  <UCard 
                    v-else-if="part.type === 'tool-result'"
                    :class="part.result?.success ? 'bg-success/10' : 'bg-error/10'"
                  >
                    <template #header>
                      <div class="flex items-center gap-2">
                        <UIcon 
                          :name="part.result?.success ? 'i-lucide-check-circle' : 'i-lucide-x-circle'" 
                          class="w-4 h-4" 
                        />
                        <span class="text-sm font-medium">{{ part.result?.message || 'Result' }}</span>
                      </div>
                    </template>
                  </UCard>
                </template>
              </div>
            </template>
          </UChatMessages>
        </div>

        <!-- Welcome Message -->
        <div class="text-center space-y-2" v-if="messages.length <= 0">
          <h1 class="text-3xl sm:text-4xl text-highlighted font-bold">
            {{ t('chat.welcomeMessage') }}
          </h1>
          <p v-if="user" class="text-muted">
            {{ t('app.subtitle') }}
          </p>
        </div>

        <!-- Auth Prompt if not authenticated -->
        <UCard v-if="!isAuthenticated" class="max-w-md mx-auto">
          <div class="text-center space-y-4">
            <UIcon name="i-lucide-shield-check" class="w-12 h-12 mx-auto text-primary" />
            <div class="space-y-2">
              <h2 class="text-xl font-semibold">{{ t('auth.loginPrompt') }}</h2>
              <p class="text-sm text-muted">
                Securely connect with your Factorial HR account
              </p>
            </div>
            <UButton
              :label="t('auth.login')"
              icon="i-lucide-log-in"
              size="lg"
              @click="login"
            />
          </div>
        </UCard>

        <!-- Chat Input -->
        <div v-else class="space-y-4">
          <UChatPrompt
            v-model="input"
            :status="status === 'streaming' ? 'streaming' : 'ready'"
            :placeholder="t('chat.inputPlaceholder')"
            class="[view-transition-name:chat-prompt]"
            variant="subtle"
            @submit="onSubmit"
          >
            <UChatPromptSubmit color="neutral" />
          </UChatPrompt>

          <!-- Quick Actions -->
          <div class="flex flex-wrap gap-2 justify-center">
            <UButton
              v-for="action in quickActions"
              :key="action.label"
              :icon="action.icon"
              :label="action.label"
              size="sm"
              color="neutral"
              variant="outline"
              class="rounded-full"
              @click="createChat(action.prompt)"
            />
          </div>
        </div>
      </UContainer>
    </template>
  </UDashboardPanel>
</template>

<style scoped>
/* Smooth fade-in for new content */
.space-y-4 {
  animation: fadeIn 0.3s ease-in;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Cursor blink effect during streaming */
:deep(.chat-message.streaming::after) {
  content: '▊';
  animation: blink 1s infinite;
  margin-left: 2px;
}

@keyframes blink {
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
}
</style>