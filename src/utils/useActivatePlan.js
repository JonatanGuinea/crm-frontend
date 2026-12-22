import { useMutation } from '@tanstack/react-query'
import { activatePlan } from '../api/organizations'
import { useToast } from '../components/Toast'

// Crea la suscripción y lleva a Mercado Pago, donde se carga la tarjeta
export function useActivatePlan() {
  const toast = useToast()
  return useMutation({
    mutationFn: () => activatePlan().then(r => r.data.data.url),
    onSuccess: url => window.location.assign(url),
    onError: err => toast(err.response?.data?.error || 'No se pudo abrir Mercado Pago', 'error'),
  })
}
