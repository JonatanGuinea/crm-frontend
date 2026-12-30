import { useQuery } from '@tanstack/react-query'
import { getMyAccess } from '../api/organizations'

export const NO_ACCESS = ['pending', 'blocked']
export const myAccessQuery = { queryKey: ['my-access'], queryFn: () => getMyAccess().then(r => r.data.data) }

// Estado del plan de la empresa activa. Sin acceso se consulta seguido: el pago puede confirmarse por detrás.
export const useMyAccess = () => useQuery({
  ...myAccessQuery,
  staleTime: 60_000,
  refetchInterval: q => (NO_ACCESS.includes(q.state.data?.state) ? 30_000 : 10 * 60_000),
})
