<script setup lang="ts">
import { LazyModalConfirm } from '#components'

const route = useRoute()
const toast = useToast()
const overlay = useOverlay()
const config = useRuntimeConfig()
const { isAuthenticated, login, isApiKeyMode, isLoading, testConnection, token } = useFactorialAuth()

const open = ref(false)

async function handleRetryConnection() {
  await testConnection()
}

const deleteModal = overlay.create(LazyModalConfirm, {
  props: {
    title: 'Delete chat',
    description: 'Are you sure you want to delete this chat? This cannot be undone.'
  }
})

// Chat threads from backend
type ChatItem = { 
  id: string
  label: string
  icon: string
  createdAt: string
  to?: string
}
const chats = ref<ChatItem[]>([])

// Load threads from backend
async function loadChats() {
  if (!token.value) return
  
  try {
    const res = await $fetch<{ threads: Array<{ id: string; title?: string; created_at: string }> }>(
      `${config.public.apiBase}/chat/threads`,
      { headers: { Authorization: `Bearer ${token.value}` } }
    )
    
    chats.value = res.threads.map(t => ({
      id: t.id,
      label: t.title || 'Untitled',
      icon: 'i-lucide-message-square',
      createdAt: t.created_at,
      to: `/chat/${t.id}`
    }))
  } catch (error) {
    console.error('Failed to load chats:', error)
  }
}

// Load chats on mount and when authenticated
onMounted(() => {
  if (isAuthenticated.value) {
    loadChats()
  }
})

watch(isAuthenticated, (authenticated) => {
  if (authenticated) {
    loadChats()
  }
})

const { groups } = useChats(chats)

const items = computed(() => groups.value?.flatMap((group) => {
  return [{
    label: group.label,
    type: 'label' as const
  }, ...group.items.map(item => ({
    ...item,
    slot: 'chat' as const,
    icon: undefined,
    class: item.label === 'Untitled' ? 'text-muted' : ''
  }))]
}))

async function deleteChat(id: string) {
  const instance = deleteModal.open()
  const result = await instance.result
  if (!result) {
    return
  }

  try {
    await $fetch(`${config.public.apiBase}/chat/threads/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token.value}` }
    })

    toast.add({
      title: 'Chat deleted',
      description: 'Your chat has been deleted',
      icon: 'i-lucide-trash'
    })

    // Reload chat list
    await loadChats()

    // Navigate away if we're viewing the deleted chat
    if (route.params.id === id) {
      navigateTo('/')
    }
  } catch (error) {
    console.error('Failed to delete chat:', error)
    toast.add({
      title: 'Error',
      description: 'Failed to delete chat',
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
  }
}

defineShortcuts({
  c: () => {
    navigateTo('/')
  }
})
</script>

<template>
  <UDashboardGroup unit="rem">
    <UDashboardSidebar id="default" v-model:open="open" :min-size="12" collapsible resizable class="bg-elevated/50">
      <template #header="{ collapsed }">
        <NuxtLink to="/" class="flex items-end gap-0.5">
          <Logo class="h-8 w-auto shrink-0" />
          <span v-if="!collapsed" class="text-xl font-bold text-highlighted">Chat</span>
        </NuxtLink>

        <div v-if="!collapsed" class="flex items-center gap-1.5 ms-auto">
          <UDashboardSearchButton collapsed />
          <UDashboardSidebarCollapse />
        </div>
      </template>

      <template #default="{ collapsed }">
        <div class="flex flex-col gap-1.5">
          <UButton v-bind="collapsed ? { icon: 'i-lucide-plus' } : { label: 'New chat' }" variant="soft" block to="/"
            @click="open = false" />

          <template v-if="collapsed">
            <UDashboardSearchButton collapsed />
            <UDashboardSidebarCollapse />
          </template>
        </div>

        <UNavigationMenu v-if="!collapsed" :items="items" :collapsed="collapsed" orientation="vertical"
          :ui="{ link: 'overflow-hidden' }">
          <template #chat-trailing="{ item }">
            <div class="flex -mr-1.25 translate-x-full group-hover:translate-x-0 transition-transform">
              <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs"
                class="text-muted hover:text-primary hover:bg-accented/50 focus-visible:bg-accented/50 p-0.5"
                tabindex="-1" @click.stop.prevent="deleteChat((item as any).id)" />
            </div>
          </template>
        </UNavigationMenu>
      </template>

      <template #footer="{ collapsed }">
        <!-- Connection Status Badge -->
        <div class="flex-1 flex-col">
          <div v-if="!collapsed" class="py-2 mb-2">
            <div v-if="isAuthenticated || isApiKeyMode"
              class="flex items-center gap-2 px-3 py-2 rounded-lg bg-success/10 text-success">
              <UIcon name="i-lucide-check-circle" class="w-4 h-4" />
              <span class="text-xs font-medium">API Connected</span>
            </div>
            <div v-else-if="isLoading" class="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted">
              <UIcon name="i-lucide-loader-2" class="w-4 h-4 animate-spin" />
              <span class="text-xs font-medium">Connecting...</span>
            </div>
            <div v-else-if="!isAuthenticated"
              class="flex items-center gap-2 px-3 py-2 rounded-lg bg-warning/10 text-warning">
              <UIcon name="i-lucide-alert-circle" class="w-4 h-4" />
              <span class="text-xs font-medium">Not Connected</span>
            </div>
          </div>

          <!-- Collapsed mode: just show status dot -->
          <div v-else class="flex justify-center mb-2">
            <div v-if="isAuthenticated" class="w-2 h-2 rounded-full bg-success animate-pulse" title="Connected" />
            <div v-else-if="isLoading" class="w-2 h-2 rounded-full bg-muted animate-pulse" title="Connecting" />
            <div v-else class="w-2 h-2 rounded-full bg-warning animate-pulse" title="Not Connected" />
          </div>

          <!-- User Menu / Login Button -->
          <UserMenu v-if="isAuthenticated" :collapsed="collapsed" />
          <UButton v-else-if="!isApiKeyMode" :label="collapsed ? '' : 'Connect Factorial'" icon="i-lucide-log-in"
            color="neutral" variant="ghost" class="w-full" @click="login" />
          <UButton v-else :label="collapsed ? '' : 'Retry Connection'" icon="i-lucide-refresh-cw" color="neutral"
            variant="ghost" class="w-full" :loading="isLoading" @click="handleRetryConnection" />
        </div>
      </template>
    </UDashboardSidebar>

    <UDashboardSearch placeholder="Search chats..." :groups="[{
      id: 'links',
      items: [{
        label: 'New chat',
        to: '/',
        icon: 'i-lucide-square-pen'
      }]
    }, ...groups]" />

    <slot />
  </UDashboardGroup>
</template>
