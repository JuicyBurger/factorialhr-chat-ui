/**
 * Composable for streaming chat with Factorial HR backend
 * Replaces @ai-sdk with direct SSE connection to FastAPI
 */
import type { Ref } from 'vue'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  parts: Array<{
    type: string
    text?: string
    toolCallId?: string
    toolName?: string
    args?: Record<string, any>
    result?: any
  }>
  createdAt?: string
}

export interface ChatThread {
  id: string
  title?: string
  messages: ChatMessage[]
  createdAt: string
  updatedAt?: string
}

export type ChatStatus = 'ready' | 'streaming' | 'error' | 'submitted'

export function useFactorialChat(threadId: Ref<string | null>) {
  const config = useRuntimeConfig()
  const { token } = useFactorialAuth()
  const toast = useToast()

  const messages = ref<ChatMessage[]>([])
  const status = ref<ChatStatus>('ready')
  const error = ref<string | null>(null)
  const currentResponse = ref('')

  let eventSource: EventSource | null = null
  let abortController: AbortController | null = null

  /**
   * Load existing chat thread
   */
  async function loadThread(id: string) {
    if (!token.value) {
      throw new Error('Not authenticated')
    }

    try {
      const response = await $fetch<{ messages: ChatMessage[] }>(
        `${config.public.apiBase}/chat/threads/${id}/messages`,
        {
          headers: {
            Authorization: `Bearer ${token.value}`
          }
        }
      )

      messages.value = response.messages
    } catch (err) {
      console.error('Failed to load thread:', err)
      throw err
    }
  }

  /**
   * Send a message and stream the response
   */
  async function sendMessage(content: string, locale: string = 'en') {
    if (!token.value) {
      error.value = 'Not authenticated'
      return
    }

    if (!content.trim()) {
      return
    }

    // Add user message immediately in Nuxt UI format
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      parts: [
        {
          type: 'text',
          text: content.trim()
        }
      ],
      createdAt: new Date().toISOString()
    }
    messages.value.push(userMessage)

    // Reset state
    currentResponse.value = ''
    status.value = 'submitted'
    error.value = null

    // Prepare assistant message placeholder
    const assistantMessage: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      parts: [
        {
          type: 'text',
          text: ''
        }
      ],
      createdAt: new Date().toISOString()
    }
    messages.value.push(assistantMessage)

    try {
      abortController = new AbortController()

      const response = await fetch(`${config.public.apiBase}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token.value}`
        },
        body: JSON.stringify({
          message: content,
          thread_id: threadId.value,
          locale
        }),
        signal: abortController.signal
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      if (!reader) {
        throw new Error('No response body')
      }

      while (true) {
        const { done, value } = await reader.read()
        
        if (done) {
          status.value = 'ready'
          break
        }

        const chunk = decoder.decode(value, { stream: true })
        const lines = chunk.split('\n')

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6))
              
              if (data.event === 'connected') {
                // Connection established - capture thread_id if this is a new chat
                if (!threadId.value && data.thread_id) {
                  threadId.value = data.thread_id
                }
                console.log('Stream connected', data.thread_id)
              } else if (data.event === 'token') {
                // Change status to streaming when first token arrives
                if (status.value === 'submitted') {
                  status.value = 'streaming'
                }
                // Accumulate tokens
                currentResponse.value += data.text
                // Update text part
                assistantMessage.parts[0]!.text = currentResponse.value
              } else if (data.event === 'tool_call') {
                // Add tool call part with call number
                assistantMessage.parts.push({
                  type: 'tool-call',
                  toolCallId: `tool-${data.call_number || Date.now()}`,
                  toolName: data.tool,
                  args: data.args
                })
              } else if (data.event === 'tool_result') {
                // Add tool result part
                const resultPart: any = {
                  type: 'tool-result',
                  toolCallId: `tool-result-${Date.now()}`,
                  result: {
                    success: data.success,
                    message: data.message
                  }
                }
                // Show brief status
                if (!data.success && data.message) {
                  resultPart.result.error = data.message
                }
                assistantMessage.parts.push(resultPart)
              } else if (data.event === 'tool_error') {
                // Show tool error
                toast.add({
                  title: 'Tool Error',
                  description: data.error,
                  color: 'error',
                  icon: 'i-lucide-alert-circle'
                })
              } else if (data.event === 'final') {
                // Final message - update text part
                assistantMessage.parts[0]!.text = data.text
                currentResponse.value = ''
                status.value = 'ready'
              }
            } catch (parseError) {
              console.error('Failed to parse SSE data:', parseError)
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        status.value = 'ready' // Set back to ready when stopped
      } else {
        console.error('Stream error:', err)
        error.value = err.message || 'Failed to send message'
        status.value = 'error'
        
        // Remove the empty assistant message
        messages.value = messages.value.filter(m => m.id !== assistantMessage.id)
        
        toast.add({
          title: 'Chat Error',
          description: err.message || 'Failed to send message',
          color: 'error',
          icon: 'i-lucide-alert-circle'
        })
      }
    } finally {
      abortController = null
    }
  }

  /**
   * Stop current streaming
   */
  function stop() {
    if (abortController) {
      abortController.abort()
      status.value = 'ready'
    }
  }

  /**
   * Regenerate last response
   */
  async function regenerate() {
    // Find last user message
    const lastUserMessage = [...messages.value]
      .reverse()
      .find(m => m.role === 'user')

    if (!lastUserMessage) {
      return
    }

    // Remove messages after last user message
    const lastUserIndex = messages.value.findIndex(m => m.id === lastUserMessage.id)
    messages.value = messages.value.slice(0, lastUserIndex + 1)

    // Get text from parts
    const textPart = lastUserMessage.parts.find(p => p.type === 'text')
    if (textPart?.text) {
      // Resend
      await sendMessage(textPart.text)
    }
  }

  /**
   * Clear all messages
   */
  function clear() {
    messages.value = []
    currentResponse.value = ''
    status.value = 'ready'
    error.value = null
  }

  // Cleanup on unmount
  onUnmounted(() => {
    if (eventSource) {
      (eventSource as EventSource).close()
    }
    if (abortController) {
      abortController.abort()
    }
  })

  return {
    messages,
    status,
    error,
    loadThread,
    sendMessage,
    stop,
    regenerate,
    clear
  }
}
