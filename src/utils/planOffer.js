// Oferta que se muestra antes de tener cuenta (registro). Dentro de la app, el precio y los días de
// prueba llegan del backend (config/plans.js): si cambian allá, actualizar acá y en la landing.
export const OFFER = { trialDays: 30, monthlyPrice: 16300 }

export const fmtArs = n => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n || 0)
