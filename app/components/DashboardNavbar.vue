<script setup lang="ts">
const { t, locale, locales, availableLocales } = useI18n()

onMounted(() => {
  console.log('[i18n] current locale:', locale.value)
  console.log('[i18n] available locales:', availableLocales)
  console.log('[i18n] app.title:', t('app.title'))
})

const { isAuthenticated, user, logout } = useFactorialAuth()

const languageOptions = computed(() =>
  (locales.value as any[]).map(l => ({
    label: l.name,
    value: l.code,
    icon: l.code === 'en' ? 'i-lucide-circle' : 'i-lucide-circle'
  }))
)

function changeLanguage(lang: string) {
  locale.value = lang as 'en' | 'de'
}

const userMenuItems = computed(() => [
  [{
    label: user.value?.email || 'User',
    icon: 'i-lucide-user',
    disabled: true
  }],
  [{
    label: t('auth.logout'),
    icon: 'i-lucide-log-out',
    click: logout
  }]
])
</script>

<template>
  <UDashboardNavbar
    class="sticky lg:absolute top-0 inset-x-0 border-b-0 z-10 bg-default/75 backdrop-blur lg:bg-transparent lg:backdrop-blur-none pointer-events-none"
    :ui="{ left: 'pointer-events-auto', right: 'pointer-events-auto' }">
    <template #left>
      <div class="flex items-center gap-2">
        <Logo class="w-auto h-6" />
        <span class="font-semibold text-lg hidden sm:inline">{{ t('app.title') }}</span>
      </div>
    </template>

    <template #right>
      <!-- Language Selector -->
      <UDropdownMenu :items="[languageOptions]">
        <UButton color="neutral" variant="ghost" :icon="locale === 'en' ? 'i-lucide-languages' : 'i-lucide-languages'"
          :label="locale.toUpperCase()" size="sm" />

        <template #item="{ item }">
          <div class="flex items-center gap-2" @click="changeLanguage(item.value)">
            <UIcon :name="item.icon" class="w-4 h-4" />
            <span>{{ item.label }}</span>
            <UIcon v-if="locale === item.value" name="i-lucide-check" class="w-4 h-4 ml-auto text-primary" />
          </div>
        </template>
      </UDropdownMenu>

      <UColorModeButton />

      <!-- New Chat Button -->
      <UButton color="neutral" variant="ghost" icon="i-lucide-plus" to="/" class="lg:hidden" />
    </template>
  </UDashboardNavbar>
</template>
