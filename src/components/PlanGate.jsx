import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { syncPlan } from '../api/organizations'
import { useActivatePlan } from '../utils/useActivatePlan'
import { planContactHref } from '../utils/planContact'
import { fmtArs } from '../utils/planOffer'
import { useToast } from './Toast'
import OrgSwitcher from './OrgSwitcher'
import logoUrl from '../assets/danteup/logotipo-crema.svg'

/* Pantalla completa que reemplaza a la app cuando la empresa no tiene acceso:
     pending → empresa nueva, falta cargar la tarjeta en Mercado Pago (último paso del registro)
     blocked → terminó la solo lectura sin pago
   El bloqueo real lo hace el backend (requireMembership). */

const C = { bg: '#0B0B0C', s1: '#141415', linea: '#2C2C2F', crema: '#F2EDE3', arena: '#B9B4AA', piedra: '#8C877E', ok: '#7DBE93', err: '#E58373' }
const CIFRAS = "'DanteUP Cifras', Geist, sans-serif"
const btn = { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 46, padding: '0 18px', borderRadius: '0 12px 12px 0', border: 'none', background: C.crema, color: C.bg, fontSize: 14.5, fontWeight: 600, fontFamily: 'inherit', textDecoration: 'none', cursor: 'pointer' }
const chargeDate = days => new Date(Date.now() + days * 86400000).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })

// Pregunta a Mercado Pago si ya está la suscripción: una vez al entrar, y varias al volver de cargar la tarjeta
function useConfirm(isOwner, returning) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const [checking, setChecking] = useState(returning)
  useEffect(() => {
    if (!isOwner) return
    let alive = true
    ;(async () => {
      for (let i = 0; i < (returning ? 8 : 1) && alive; i++) {
        if (i) await new Promise(ok => setTimeout(ok, 3000))
        const active = alive && await syncPlan().then(r => r.data.data.active).catch(() => false)
        if (!alive) return
        if (active) {
          navigate('/', { replace: true })
          toast('¡Listo! Tu plan quedó activo.', 'success')
          await qc.cancelQueries()
          qc.invalidateQueries()
          return
        }
      }
      if (alive) setChecking(false)
    })()
    return () => { alive = false }
  }, [isOwner, returning, qc, navigate, toast])
  return checking
}

function Step({ when, what, last }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 14, padding: '11px 0', borderBottom: last ? 'none' : `1px solid ${C.linea}` }}>
      <span style={{ fontSize: 13.5, color: C.arena }}>{when}</span>
      <span style={{ fontSize: 15, fontWeight: 600, color: C.crema, fontFamily: CIFRAS, textAlign: 'right' }}>{what}</span>
    </div>
  )
}

export default function PlanGate({ access: a, multipleOrgs }) {
  const { logout } = useAuth()
  const activate = useActivatePlan()
  const returning = new URLSearchParams(useLocation().search).get('suscripcion') === 'ok'
  const checking = useConfirm(!!a.canActivate, returning)
  const pending = a.state === 'pending'
  const { trialDays = 0, monthlyTotal = 0 } = a.offer || {}
  const price = fmtArs(monthlyTotal)

  const title = pending ? (trialDays ? `Empezá tus ${trialDays} días gratis` : `Activá el plan de ${a.organization}`) : 'El acceso está bloqueado'
  const text = pending
    ? trialDays
      ? <>Para terminar el registro de <b style={{ color: C.crema }}>{a.organization}</b>, cargá una tarjeta en Mercado Pago. Hoy no se cobra el plan.</>
      : 'Ya usaste tu prueba gratis con otra empresa, así que el primer cobro es hoy.'
    : a.manages
      ? <>No registramos el pago del plan de <b style={{ color: C.crema }}>{a.organization}</b>. Tus datos están guardados: al pagar, vuelve todo como estaba.</>
      : <>No registramos el pago del plan de <b style={{ color: C.crema }}>{a.organization}</b>. Los datos están guardados. Avisale al dueño de la empresa para recuperar el acceso.</>

  return (
    <div style={{ minHeight: '100dvh', background: C.bg, color: C.crema, fontFamily: 'Geist, system-ui, sans-serif', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: '16px 20px', borderBottom: `1px solid ${C.linea}` }}>
        <img src={logoUrl} alt="DANTEUP" style={{ height: 24, width: 'auto' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          {multipleOrgs && <div style={{ width: 190, minWidth: 0, position: 'relative' }}><OrgSwitcher /></div>}
          <button type="button" onClick={logout} style={{ background: 'none', border: 'none', color: C.arena, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap', minHeight: 40 }}>Cerrar sesión</button>
        </div>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px' }}>
        <div style={{ width: '100%', maxWidth: 460, background: C.s1, border: `1px solid ${C.linea}`, borderRadius: '0 20px 20px 0', padding: '28px 24px' }}>
          {pending && trialDays > 0 && <p style={{ fontSize: 12, color: C.piedra, margin: '0 0 8px' }}>Paso 3 de 3 · Tarjeta</p>}
          <h1 style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.15, margin: 0 }}>{title}</h1>
          <p style={{ fontSize: 14.5, lineHeight: 1.55, color: C.arena, margin: '10px 0 0' }}>{text}</p>

          {a.manages && (
            <>
              <div style={{ margin: '18px 0', borderTop: `1px solid ${C.linea}`, borderBottom: `1px solid ${C.linea}` }}>
                {pending && trialDays > 0
                  ? <><Step when="Hoy" what="$ 0" /><Step when={`Desde el ${chargeDate(trialDays)}`} what={`${price} por mes`} last /></>
                  : <Step when="Plan mensual" what={`${price} por mes`} last />}
              </div>

              {checking
                ? <p role="status" style={{ fontSize: 14, color: C.crema, margin: 0, padding: '13px 0', textAlign: 'center' }}>Confirmando con Mercado Pago…</p>
                : a.canActivate
                  ? <button type="button" onClick={() => activate.mutate()} disabled={activate.isPending} style={{ ...btn, opacity: activate.isPending ? 0.6 : 1 }}>{activate.isPending ? 'Abriendo Mercado Pago…' : pending && trialDays ? 'Cargar la tarjeta' : 'Pagar con Mercado Pago'}</button>
                  : a.online
                    ? <p style={{ fontSize: 14, color: C.arena, margin: 0 }}>Lo activa el dueño de la empresa.</p>
                    : <a href={planContactHref(a)} target="_blank" rel="noopener noreferrer" style={btn}>Escribir a soporte</a>}
              {returning && !checking && <p role="status" style={{ fontSize: 13, color: C.arena, lineHeight: 1.5, margin: '12px 0 0' }}>Mercado Pago todavía no lo confirmó. Si completaste el pago, se activa solo en unos minutos: no hace falta que lo hagas de nuevo.</p>}
              <p style={{ fontSize: 12.5, color: C.piedra, lineHeight: 1.55, margin: '14px 0 0' }}>
                {pending && trialDays > 0 && 'Podés cancelar antes de esa fecha desde «Mi plan» y no pagás nada. '}
                Los datos de la tarjeta los carga y guarda Mercado Pago; DANTEUP no los ve.
              </p>
              {a.support && <p style={{ fontSize: 12.5, color: C.piedra, margin: '8px 0 0' }}>¿Necesitás ayuda? <a href={`mailto:${a.support.email}`} style={{ color: C.arena }}>{a.support.email}</a></p>}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
