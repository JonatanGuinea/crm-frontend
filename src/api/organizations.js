import api from './client'

export const getOrganizations = () => api.get('/organizations')
export const getMyPlan = () => api.get('/organizations/current/plan')
export const getMyAccess = () => api.get('/organizations/current/access')
// Suscripción de Mercado Pago (solo el dueño)
export const activatePlan = () => api.post('/organizations/current/subscription')
export const syncPlan = () => api.post('/organizations/current/subscription/sync')
export const cancelPlan = () => api.delete('/organizations/current/subscription')
export const updateOrganization = (id, data) => api.patch(`/organizations/${id}`, data)
export const deleteOrganization = (id) => api.delete(`/organizations/${id}`)
export const uploadOrgLogo = (id, file) => {
  const form = new FormData()
  form.append('logo', file)
  return api.post(`/organizations/${id}/logo`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
}
