import { useQuery } from '@tanstack/react-query'
import { getMyPlan } from '../../api/organizations'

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

export default function MyPlanSection({ SectionHead }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-plan'],
    queryFn: () => getMyPlan().then(r => r.data.data),
    staleTime: 5 * 60 * 1000,
  })

  if (isLoading) return <><SectionHead>Mi plan</SectionHead><div className="du-skeleton" style={{ height: 180, borderRadius: '0 16px 16px 0', marginBottom: 28 }} /></>
  if (error || !data) return null

  const { plan, usage, support, organization, canRequestChange, trial } = data
  const inTrial = !!trial?.active
  const over = usage.extraUsers > 0
  const pct = Math.min(100, (usage.activeUsers / usage.includedUsers) * 100)
  const subject = encodeURIComponent(`Cambio de plan — ${organization.name}`)
  const changeHref = support.whatsapp
    ? `https://wa.me/${support.whatsapp}?text=${encodeURIComponent(`Hola, soy el dueño de ${organization.name} en DanteUP y quiero consultar por un cambio de plan.`)}`
    : `mailto:${support.email}?subject=${subject}`
  const supportHref = support.whatsapp ? `https://wa.me/${support.whatsapp}` : `mailto:${support.email}?subject=${encodeURIComponent(`Soporte — ${organization.name}`)}`

  return (
    <section style={{ marginBottom: 28 }}>
      <SectionHead>Mi plan</SectionHead>

      {/* Plan y precio */}
      <div style={{ background: C.s2, border: `1px solid ${C.linea}`, borderRadius: '0 16px 16px 0', padding: '18px 18px 16px', marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 16, fontWeight: 600, color: C.crema, margin: 0 }}>{plan.name}</p>
            <p style={{ fontSize: 12, color: C.piedra, margin: '3px 0 0' }}>{organization.name} · desde el {fmtDate(organization.since)}</p>
          </div>
          <span style={{ display: 'inline-flex', padding: '2px 8px', borderRadius: '0 6px 6px 0', fontSize: 10.5, fontWeight: 600, background: inTrial ? 'rgba(142,177,222,0.14)' : 'rgba(125,190,147,0.12)', color: inTrial ? C.info : C.ok, whiteSpace: 'nowrap' }}>{inTrial ? 'Prueba gratis' : plan.stage}</span>
        </div>

        {/* Prueba gratis */}
        {inTrial && (
          <div style={{ marginTop: 14, padding: '12px 14px', background: 'rgba(142,177,222,0.08)', borderLeft: `3px solid ${C.info}`, borderRadius: '0 10px 10px 0' }}>
            <p style={{ fontSize: 15, fontWeight: 600, color: C.crema, margin: 0 }}>
              {trial.daysLeft === 0 ? 'Hoy es el último día de la prueba gratis' : `Quedan ${trial.daysLeft} día${trial.daysLeft !== 1 ? 's' : ''} de prueba gratis`}
            </p>
            <p style={{ fontSize: 12, color: C.arena, margin: '3px 0 0' }}>La prueba termina el {fmtDay(trial.endsAt)}. Después se cobra el plan.</p>
          </div>
        )}
        {trial && !inTrial && (
          <p style={{ fontSize: 11.5, color: C.piedra, margin: '10px 0 0' }}>La prueba gratis terminó el {fmtDay(trial.endsAt)}.</p>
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
