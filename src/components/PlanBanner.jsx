import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useMyAccess } from '../utils/useMyAccess'
import { planContactHref } from '../utils/planContact'
import { useActivatePlan } from '../utils/useActivatePlan'

/* Cartel fijo de vencimiento de la prueba gratis o del plan (debajo de la barra superior).
   Dueño y administradores lo ven desde 7 días antes (1 día si es un plan pago) y durante la gracia;
   en solo lectura lo ve todo el equipo. El bloqueo real lo hace el backend (requireMembership). */

const C = { crema: '#F2EDE3', arena: '#B9B4AA', bg: '#0B0B0C', warn: '#E2B663', err: '#E58373', info: '#8EB1DE' }
const TONE = {
  info: { color: C.info, bg: 'rgba(142,177,222,0.10)' },
  warn: { color: C.warn, bg: 'rgba(226,182,99,0.12)' },
  err:  { color: C.err,  bg: 'rgba(229,131,115,0.12)' },
}
const fmtDay = d => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const days = n => `${n} día${n !== 1 ? 's' : ''}`

function content(a) {
  const paid = a.kind === 'paid'
  const what = paid ? 'Tu plan' : 'Tu prueba gratis'
  const verb = paid ? 'renovar' : 'activar'
  if (a.kind === 'subscription') { // suscripción de Mercado Pago: no vence, salvo que falle el cobro del mes
    if (a.state === 'active' || (a.state === 'grace' && !a.manages)) return null
    if (a.manages) {
      return a.state === 'grace'
        ? { tone: 'warn', title: 'No se pudo cobrar tu plan', text: a.graceDaysLeft === 0 ? 'Hoy es el último día para pagarlo sin pasar a solo lectura.' : `Te quedan ${days(a.graceDaysLeft)} para pagarlo.` }
        : { tone: 'err', title: 'No se pudo cobrar tu plan: modo solo lectura', text: `Podés ver tus datos, pero no crear ni modificar. Si no se paga, el ${fmtDay(a.readonlyUntil)} es el último día con acceso.` }
    }
  }
  if (a.state === 'readonly') {
    return a.manages
      ? { tone: 'err', title: `${what} terminó: modo solo lectura`, text: `Podés ver tus datos, pero no crear ni modificar. El ${fmtDay(a.readonlyUntil)} es el último día con acceso si no se activa el pago.` }
      : { tone: 'err', title: 'Modo solo lectura', text: `Podés ver los datos, pero no crear ni modificar, hasta el ${fmtDay(a.readonlyUntil)}. Avisale al dueño de la empresa.` }
  }
  if (!a.manages) return null
  if (a.state === 'grace') {
    return { tone: 'warn', title: `${what} terminó`, text: a.graceDaysLeft === 0 ? `Hoy es el último día para ${verb} el plan sin pasar a solo lectura.` : `Te quedan ${days(a.graceDaysLeft)} para ${verb} el plan.` }
  }
  if (a.state === 'active' && a.daysLeft <= (paid ? 1 : 7)) {
    return { tone: 'info', title: a.daysLeft === 0 ? `${what} termina hoy` : `${what} termina en ${days(a.daysLeft)}`, text: `Podés ${verb} el plan cuando quieras.` }
  }
  return null
}

const cta = { display: 'inline-flex', alignItems: 'center', height: 30, padding: '0 14px', borderRadius: '0 8px 8px 0', border: 'none', background: C.crema, color: C.bg, fontSize: 12, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap', cursor: 'pointer' }

export default function PlanBanner() {
  const activate = useActivatePlan()
  const qc = useQueryClient()
  const { data } = useMyAccess()

  // Un guardado rechazado por solo lectura actualiza el cartel al instante
  useEffect(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: ['my-access'] })
    window.addEventListener('plan-readonly', refresh)
    return () => window.removeEventListener('plan-readonly', refresh)
  }, [qc])

  const c = data && content(data)
  if (!c) return null
  const tone = TONE[c.tone]

  return (
    <div role="status" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 14px', padding: '9px 20px', background: tone.bg, borderBottom: `1px solid ${tone.color}` }}>
      <p style={{ flex: '1 1 240px', minWidth: 0, margin: 0, fontSize: 12.5, lineHeight: 1.45, color: C.arena }}>
        <strong style={{ color: tone.color, fontWeight: 600 }}>{c.title}.</strong> {c.text}
      </p>
      {data.manages && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Link to="/profile#mi-plan" style={{ fontSize: 12, color: C.arena, textDecoration: 'underline', textUnderlineOffset: 3 }}>Ver mi plan</Link>
          {data.canActivate
            ? <button type="button" onClick={() => activate.mutate()} disabled={activate.isPending} style={cta}>{activate.isPending ? 'Abriendo…' : data.kind === 'subscription' ? 'Pagar con otra tarjeta' : data.kind === 'paid' ? 'Renovar el plan' : 'Activar el plan'}</button>
            : !data.online && <a href={planContactHref(data)} target="_blank" rel="noopener noreferrer" style={cta}>{data.kind === 'paid' ? 'Renovar el plan' : 'Activar el plan'}</a>}
        </div>
      )}
    </div>
  )
}
