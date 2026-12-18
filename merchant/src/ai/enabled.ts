// The same bundle also runs offline as a portable demo.
export const aiEnabled = import.meta.env.DEV || (
  typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol) &&
  window.location.pathname.endsWith('/landing/merchant.html')
)
