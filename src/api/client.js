import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL
})

api.interceptors.request.use(config => {
  if (!config.headers.Authorization) {
    const token = localStorage.getItem('token')
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  res => {
    window.dispatchEvent(new CustomEvent('api-connection-ok'))
    return res
  },
  err => {
    if (!err.response) {
      // Sin respuesta del servidor — backend o DB caído
      window.dispatchEvent(new CustomEvent('api-connection-error'))
    } else if (err.response.status === 503) {
      window.dispatchEvent(new CustomEvent('api-connection-error'))
    }

    // Cuenta deshabilitada desde el panel Sistema: se cierra la sesión y se informa en el login
    if (err.response?.status === 403 && /deshabilitada/i.test(err.response?.data?.error || '')) {
      localStorage.removeItem('token')
      sessionStorage.removeItem('token')
      sessionStorage.setItem('auth-notice', err.response.data.error)
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login'
      return Promise.reject(err)
    }

    // Empresa en solo lectura por plan vencido: el cartel (PlanBanner) se actualiza; el mensaje lo muestra cada pantalla
    if (err.response?.status === 403 && err.response?.data?.code === 'PLAN_READONLY') {
      window.dispatchEvent(new CustomEvent('plan-readonly'))
    }

    if (err.response?.status === 401) {
      const authPaths = ['/login', '/register', '/accept-invite']
      const isAuthPage = authPaths.some(p => window.location.pathname.startsWith(p))
      if (!isAuthPage) {
        localStorage.removeItem('token')
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export default api
