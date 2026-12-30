import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getMyPlan, syncPlan, cancelPlan } from '../../api/organizations'
import { useToast } from '../../components/Toast'
import { useActivatePlan } from '../../utils/useActivatePlan'
import { planContactHref } from '../../utils/planContact'

/* «Mi plan»: plan de DanteUP contratado por la empresa. Solo dueño y administradores (el backend
   lo valida); solo el dueño ve el botón para pedir un cambio, que se gestiona por soporte. */

const C = { bg: '#0B0B0C', s1: '#141415', s2: '#1E1E20', s3: '#26262A', linea: '#2C2C2F', crema: '#F2EDE3', arena: '#B9B4AA', piedra: '#8C877E', ok: '#7DBE93', warn: '#E2B663', err: '#E58373', info: '#8EB1DE' }
const CIFRAS = "'DanteUP Cifras', Geist, sans-serif"
const money = (n, currency = 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
const fmtDate = d => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
// Fechas guardadas a medianoche UTC (fin de prueba): se muestran sin corrimiento de zona
const fmtDay = d => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function CheckSvg() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.ok} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }}><polyline points="20 6 9 17 4 12" /></svg>
}

function Row({ label, value, last }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '8px 0', borderBottom: last ? 'none' : `1px solid ${C.linea}` }}>
      <span style={{ fontSize: 12, color: C.piedra }}>{label}</span>
      <span style={{ fontSize: 13, color: C.crema, textAlign: 'right' }}>{value}</span>
    </div>
  )
}

// Vuelta de Mercado Pago (?suscripcion=ok): puede tardar unos segundos en figurar
function useMercadoPagoReturn(returning) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [result, setResult] = useState(null) // null | 'ok' | 'pending'
  useEffect(() => {
    if (!returning) return
    let alive = true
    ;(async () => {
      for (let i = 0; i < 6 && alive; i++) {
        const active = await syncPlan().then(r => r.data.data.active).catch(() => false)
        if (!alive) return
        if (active || i === 5) {
          // La carga inicial puede seguir en curso con el estado viejo: se descarta y se pide de nuevo
          for (const k of ['my-plan', 'my-access']) {
            await qc.cancelQueries({ queryKey: [k] })
            qc.invalidateQueries({ queryKey: [k] })
          }
          setResult(active ? 'ok' : 'pending')
          navigate('/profile#mi-plan', { replace: true })
          return
        }
        await new Promise(ok => setTimeout(ok, 3000))
      }
    })()
    return () => { alive = false }
  }, [returning, qc, navigate])
  return returning ? 'checking' : result
}

const ctaStyle = { display: 'inline-flex', alignItems: 'center', height: 32, padding: '0 16px', borderRadius: '0 8px 8px 0', border: 'none', background: C.crema, color: C.bg, fontSize: 12.5, fontWeight: 600, textDecoration: 'none', cursor: 'pointer' }

function CancelModal({ access, onClose }) {
  const qc = useQueryClient()
  const toast = useToast()
  const cancel = useMutation({
    mutationFn: cancelPlan,
    onSuccess: () => {
      toast('Suscripción cancelada', 'success')
      ;['my-plan', 'my-access'].forEach(k => qc.invalidateQueries({ queryKey: [k] }))
      onClose()
    },
    onError: err => toast(err.response?.data?.error || 'No se pudo cancelar la suscripción', 'error'),
  })
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-label="Cancelar suscripción" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, background: C.s2, border: `1px solid ${C.linea}`, borderRadius: '0 16px 16px 0', padding: '20px 22px' }}>
        <p style={{ fontSize: 15, fontWeight: 600, color: C.crema, margin: 0 }}>¿Cancelar la suscripción?</p>
        <p style={{ fontSize: 13, color: C.arena, lineHeight: 1.55, margin: '8px 0 18px' }}>
          Mercado Pago no te cobra más. {access.state === 'readonly' ? `La empresa sigue en solo lectura hasta el ${fmtDay(access.readonlyUntil)} y después se bloquea el acceso.` : access.state === 'grace' ? `Tenés acceso completo hasta el ${fmtDay(access.graceUntil)} y después quedan 10 días de solo lectura.` : <>{access.coveredUntil ? `Seguís con acceso completo hasta el ${fmtDay(access.coveredUntil)}.` : ''} Después tenés 5 días de gracia, 10 de solo lectura y se bloquea el acceso.</>} No se borra nada y podés volver a activarla cuando quieras.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onClose} style={{ ...ctaStyle, background: 'none', border: `1px solid ${C.linea}`, color: C.crema }}>Volver</button>
          <button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending} style={{ ...ctaStyle, background: C.err }}>{cancel.isPending ? 'Cancelando…' : 'Cancelar suscripción'}</button>
        </div>
      </div>
    </div>
  )
}

export default function MyPlanSection({ SectionHead }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-plan'],
    queryFn: () => getMyPlan().then(r => r.data.data),
    staleTime: 5 * 60 * 1000,
  })

  // «Ver mi plan» del cartel de vencimiento llega con #mi-plan
  const { hash, key, search } = useLocation()
  const returning = new URLSearchParams(search).get('suscripcion') === 'ok'
  const mpReturn = useMercadoPagoReturn(returning)
  const activate = useActivatePlan()
  const [cancelling, setCancelling] = useState(false)
  const scrollRef = useCallback(el => { if (el && key && (returning || hash === '#mi-plan')) el.scrollIntoView({ block: 'start' }) }, [hash, key, returning])

  if (isLoading) return <><SectionHead>Mi plan</SectionHead><div className="du-skeleton" style={{ height: 180, borderRadius: '0 16px 16px 0', marginBottom: 28 }} /></>
  if (error || !data) return null

  const { plan, usage, support, organization, canRequestChange, trial, access, subscription, canActivate } = data
  const paid = access.kind === 'paid'
  const subscribed = access.kind === 'subscription'
  const inTrial = access.state === 'active' && access.kind === 'trial'
  const ended = access.state === 'grace' || access.state === 'readonly'
  const failed = subscribed && ended // Mercado Pago no pudo cobrar el mes
  const activateLabel = activate.isPending ? 'Abriendo…' : failed ? 'Pagar con otra tarjeta' : paid ? 'Renovar el plan' : 'Activar el plan'
  const over = usage.extraUsers > 0
  const pct = Math.min(100, (usage.activeUsers / usage.includedUsers) * 100)
  const subject = encodeURIComponent(`Cambio de plan — ${organization.name}`)
  const changeHref = support.whatsapp
    ? `https://wa.me/${support.whatsapp}?text=${encodeURIComponent(`Hola, soy el dueño de ${organization.name} en DanteUP y quiero consultar por un cambio de plan.`)}`
    : `mailto:${support.email}?subject=${subject}`
  const supportHref = support.whatsapp ? `https://wa.me/${support.whatsapp}` : `mailto:${support.email}?subject=${encodeURIComponent(`Soporte — ${organization.name}`)}`

  return (
    <section id="mi-plan" ref={scrollRef} style={{ marginBottom: 28 }}>
      <SectionHead>Mi plan</SectionHead>

      {/* Plan y precio */}
      <div style={{ background: C.s2, border: `1px solid ${C.linea}`, borderRadius: '0 16px 16px 0', padding: '18px 18px 16px', marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 16, fontWeight: 600, color: C.crema, margin: 0 }}>{plan.name}</p>
            <p style={{ fontSize: 12, color: C.piedra, margin: '3px 0 0' }}>{organization.name} · desde el {fmtDate(organization.since)}</p>
          </div>
          <span style={{ display: 'inline-flex', padding: '2px 8px', borderRadius: '0 6px 6px 0', fontSize: 10.5, fontWeight: 600, background: ended ? 'rgba(226,182,99,0.12)' : inTrial ? 'rgba(142,177,222,0.14)' : 'rgba(125,190,147,0.12)', color: ended ? C.warn : inTrial ? C.info : C.ok, whiteSpace: 'nowrap' }}>{failed ? 'Cobro rechazado' : ended ? (paid ? 'Plan vencido' : 'Prueba terminada') : inTrial ? 'Prueba gratis' : plan.stage}</span>
        </div>

        {(mpReturn === 'checking' || (mpReturn === 'ok' && subscribed) || (mpReturn === 'pending' && !subscribed)) && (
          <p role="status" style={{ margin: '14px 0 0', padding: '10px 14px', fontSize: 12.5, color: C.crema, background: C.s3, borderRadius: '0 10px 10px 0' }}>
            {mpReturn === 'checking' ? 'Confirmando la suscripción con Mercado Pago…'
              : mpReturn === 'ok' ? '¡Listo! Tu plan quedó activo.'
                : 'Mercado Pago todavía no confirmó la suscripción. Si la completaste, se activa sola en unos minutos.'}
          </p>
        )}

        {/* Prueba gratis */}
        {inTrial && (
          <div style={{ marginTop: 14, padding: '12px 14px', background: 'rgba(142,177,222,0.08)', borderLeft: `3px solid ${C.info}`, borderRadius: '0 10px 10px 0' }}>
            <p style={{ fontSize: 15, fontWeight: 600, color: C.crema, margin: 0 }}>
              {trial.daysLeft === 0 ? 'Hoy es el último día de la prueba gratis' : `Quedan ${trial.daysLeft} día${trial.daysLeft !== 1 ? 's' : ''} de prueba gratis`}
            </p>
            <p style={{ fontSize: 12, color: C.arena, margin: '3px 0 0' }}>La prueba termina el {fmtDay(trial.endsAt)}. Para seguir sin cortes, {canActivate ? 'podés activar el plan ahora: el primer cobro es al terminar la prueba.' : 'activá el plan antes de esa fecha.'}</p>
            {canActivate && <button type="button" onClick={() => activate.mutate()} disabled={activate.isPending} style={{ ...ctaStyle, marginTop: 10 }}>{activateLabel}</button>}
          </div>
        )}
        {subscribed && !ended && (
          subscription.overdue
            ? <p style={{ fontSize: 12, color: C.warn, margin: '10px 0 0' }}>Mercado Pago no pudo hacer el último cobro. Revisá la tarjeta en tu cuenta de Mercado Pago o escribinos.</p>
            : <p style={{ fontSize: 12, color: C.ok, margin: '10px 0 0' }}>Suscripción activa en Mercado Pago{subscription.nextPaymentAt ? ` · próximo cobro el ${fmtDate(subscription.nextPaymentAt)}` : ''}.</p>
        )}
        {access.state === 'active' && paid && (
          <p style={{ fontSize: 12, color: C.ok, margin: '10px 0 0' }}>Plan pago hasta el {fmtDay(access.endsAt)}.</p>
        )}
        {ended && (
          <div style={{ marginTop: 14, padding: '12px 14px', background: access.state === 'readonly' ? 'rgba(229,131,115,0.08)' : 'rgba(226,182,99,0.08)', borderLeft: `3px solid ${access.state === 'readonly' ? C.err : C.warn}`, borderRadius: '0 10px 10px 0' }}>
            <p style={{ fontSize: 15, fontWeight: 600, color: C.crema, margin: 0 }}>{failed ? 'Mercado Pago no pudo cobrar tu plan este mes' : `${paid ? 'El plan' : 'La prueba gratis'} terminó el ${fmtDay(access.endsAt)}`}</p>
            <p style={{ fontSize: 12, color: C.arena, margin: '3px 0 10px' }}>
              {access.state === 'readonly'
                ? 'La empresa está en solo lectura: podés ver tus datos, pero no crear ni modificar. No se borró nada.'
                : `Tenés acceso completo ${access.graceUntil ? `hasta el ${fmtDay(access.graceUntil)}` : `por ${access.graceDaysLeft} días más`}. Después vas a poder ver tus datos, pero no modificarlos.`}
              {failed && ' Revisá la tarjeta en tu cuenta de Mercado Pago, o pagá con otra: se corta la suscripción actual y se abre una nueva.'}
            </p>
            {canActivate
              ? <button type="button" onClick={() => activate.mutate()} disabled={activate.isPending} style={ctaStyle}>{activateLabel}</button>
              : data.online
                ? <p style={{ fontSize: 12, color: C.arena, margin: 0 }}>Lo activa el dueño de la empresa.</p>
                : <a href={planContactHref({ support, organization: organization.name, kind: access.kind })} target="_blank" rel="noopener noreferrer" style={ctaStyle}>{activateLabel}</a>}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, margin: '16px 0 4px' }}>
          <span style={{ fontSize: 26, fontWeight: 700, fontFamily: CIFRAS, color: C.crema, letterSpacing: '-0.02em' }}>{usage.monthlyTotal === 0 ? 'Sin cargo' : money(usage.monthlyTotal, plan.currency)}</span>
          <span style={{ fontSize: 12, color: C.piedra }}>{usage.monthlyTotal === 0 ? '' : inTrial ? 'por mes, al terminar la prueba' : 'por mes'}</span>
        </div>
        {plan.customPrice && plan.monthlyPrice > 0 && <p style={{ fontSize: 11.5, color: C.arena, margin: '0 0 2px' }}>Precio acordado para tu empresa.</p>}
        {over && (
          <p style={{ fontSize: 11.5, color: C.arena, margin: 0 }}>
            {money(plan.monthlyPrice, plan.currency)} del plan + {usage.extraUsers} usuario{usage.extraUsers !== 1 ? 's' : ''} adicional{usage.extraUsers !== 1 ? 'es' : ''} ({money(usage.extraCost, plan.currency)})
          </p>
        )}

        {/* Usuarios */}
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
            <span style={{ color: C.arena }}>Usuarios</span>
            <span style={{ color: over ? C.warn : C.crema, fontFamily: CIFRAS }}>{usage.activeUsers} de {usage.includedUsers} incluidos</span>
          </div>
          <div role="progressbar" aria-valuenow={usage.activeUsers} aria-valuemin={0} aria-valuemax={usage.includedUsers} aria-label="Usuarios usados del plan"
            style={{ height: 6, background: C.s3, borderRadius: '0 3px 3px 0', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: over ? C.warn : C.ok }} />
          </div>
          <p style={{ fontSize: 11, color: C.piedra, margin: '6px 0 0' }}>
            Cada usuario adicional: {money(plan.extraUserPrice, plan.currency)} por mes.
            {usage.invitedUsers > 0 && ` Hay ${usage.invitedUsers} invitación${usage.invitedUsers !== 1 ? 'es' : ''} pendiente${usage.invitedUsers !== 1 ? 's' : ''}: cuentan al aceptarse.`}
          </p>
        </div>
      </div>

      {/* Qué incluye */}
      <div style={{ background: C.s1, border: `1px solid ${C.linea}`, borderRadius: '0 16px 16px 0', padding: '16px 18px', marginBottom: 14 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: C.piedra, textTransform: 'uppercase', letterSpacing: '0.07em', margin: '0 0 10px' }}>Qué incluye</p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
          {plan.includes.map(t => (
            <li key={t} style={{ display: 'flex', gap: 9, fontSize: 12.5, color: C.arena, lineHeight: 1.45 }}><CheckSvg />{t}</li>
          ))}
        </ul>
      </div>

      {/* Facturación y soporte */}
      <div style={{ background: C.s1, border: `1px solid ${C.linea}`, borderRadius: '0 16px 16px 0', padding: '6px 18px', marginBottom: 12 }}>
        <Row label="Cobro" value={plan.billing} />
        <Row label="Soporte" value={support.hours} />
        <Row label="Contacto" value={<a href={supportHref} target="_blank" rel="noopener noreferrer" style={{ color: C.crema }}>{support.whatsapp ? 'WhatsApp' : support.email}</a>} last />
      </div>

      {subscribed && canRequestChange && (
        <button type="button" onClick={() => setCancelling(true)} style={{ background: 'none', border: 'none', padding: 0, margin: '0 0 12px', fontSize: 12, color: C.arena, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}>Cancelar suscripción</button>
      )}
      {cancelling && <CancelModal access={access} onClose={() => setCancelling(false)} />}

      {plan.notes.map(n => <p key={n} style={{ fontSize: 11, color: C.piedra, margin: '0 0 6px', lineHeight: 1.5 }}>{n}</p>)}

      {canRequestChange ? (
        <a href={changeHref} target="_blank" rel="noopener noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', height: 34, padding: '0 16px', marginTop: 8, borderRadius: '0 9px 9px 0', background: 'none', border: `1px solid ${C.linea}`, color: C.crema, fontSize: 12.5, fontWeight: 500, textDecoration: 'none' }}
          onMouseEnter={e => e.currentTarget.style.borderColor = C.arena}
          onMouseLeave={e => e.currentTarget.style.borderColor = C.linea}>
          Pedir un cambio de plan
        </a>
      ) : (
        <p style={{ fontSize: 11.5, color: C.piedra, margin: '8px 0 0' }}>Los cambios de plan los pide el dueño de la empresa.</p>
      )}
    </section>
  )
}
