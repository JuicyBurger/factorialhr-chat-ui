/**
 * Composable for Factorial authentication
 * Supports both API key mode (staging) and OAuth mode (production)
 */
export function useFactorialAuth() {
  const config = useRuntimeConfig()
  const toast = useToast()
  
  // Use a simple test token for API key mode
  const token = useCookie<string>('factorial_token', {
    maxAge: 60 * 60 * 24, // 24 hours
    sameSite: 'lax',
    secure: false // Set to false for local development
  })
  
  const user = useState<{
    id: string
    email: string
    name: string
  } | null>('factorial_user', () => null)

  const isAuthenticated = computed(() => !!token.value && !!user.value)
  const isLoading = ref(false)
  const isApiKeyMode = ref(false)

  /**
   * Test backend connection and authenticate
   */
  async function testConnection() {
    isLoading.value = true
    try {
      // Try to connect with a test token (works in API key mode)
      const testToken = 'test-token-api-key-mode'
      
      const response = await $fetch<{
        id: string
        email: string
        name: string
      }>(`${config.public.apiBase}/auth/me`, {
        headers: {
          Authorization: `Bearer ${testToken}`
        }
      })

      console.log('Response:', response)
      
      // If we got a response, we're in API key mode
      if (response.id) {
        isApiKeyMode.value = true
        token.value = testToken
        user.value = response
        
        toast.add({
          title: 'Connected to Factorial',
          description: 'API key mode active',
          icon: 'i-lucide-check-circle',
          color: 'success'
        })
        
        return true
      } else {
        console.error('Connection test failed.')
      }
      
      return false
    } catch (error: any) {
      console.error('Connection test failed:', error)
      
      // If auth fails with 401, we might be in OAuth mode
      if (error.statusCode === 401) {
        isApiKeyMode.value = false
        toast.add({
          title: 'Authentication Required',
          description: 'Please login with Factorial',
          icon: 'i-lucide-alert-circle',
          color: 'warning'
        })
      } else {
        toast.add({
          title: 'Connection Failed',
          description: error.message || 'Cannot reach backend API',
          icon: 'i-lucide-x-circle',
          color: 'error'
        })
      }
      
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Initiate OAuth flow with Factorial (for OAuth mode)
   */
  function login() {
    window.location.href = `${config.public.apiBase}/auth/factorial`
  }

  /**
   * Logout and clear authentication
   */
  async function logout() {
    try {
      if (token.value && !isApiKeyMode.value) {
        await $fetch(`${config.public.apiBase}/auth/logout`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token.value}`
          }
        })
      }
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      token.value = ''
      user.value = null
    }
  }

  /**
   * Get current user info
   */
  async function fetchUser() {
    if (!token.value) {
      user.value = null
      return
    }

    isLoading.value = true
    try {
      const response = await $fetch<{
        id: string
        email: string
        name: string
      }>(`${config.public.apiBase}/auth/me`, {
        headers: {
          Authorization: `Bearer ${token.value}`
        }
      })
      
      user.value = response
      
      // Detect API key mode
      if (response.id === 'api-key-test-user') {
        isApiKeyMode.value = true
      }
    } catch (error) {
      console.error('Failed to fetch user:', error)
      token.value = ''
      user.value = null
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Handle OAuth callback with token from URL
   */
  function handleCallback(tokenFromUrl: string) {
    token.value = tokenFromUrl
    fetchUser()
  }

  // Auto-fetch user or test connection on mount
  onMounted(async () => {
    if (token.value && !user.value) {
      await fetchUser()
    } else if (!token.value) {
      // Try to connect in API key mode
      await testConnection()
    }
  })

  return {
    token,
    user,
    isAuthenticated,
    isLoading,
    isApiKeyMode,
    login,
    logout,
    fetchUser,
    handleCallback,
    testConnection
  }
}
