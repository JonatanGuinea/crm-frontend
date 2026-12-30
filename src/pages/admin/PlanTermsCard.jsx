import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { setOrganizationPlanTerms, updateSubscriptionAmount } from '../../api/admin'
import { useToast } from '../../components/Toast'
import { C, CIFRAS, card, Card, Row, Badge, GhostBtn, PrimaryBtn, ReasonModal, apiError } from './ui'

/* Plan DanteUP de una empresa: prueba gratis y condiciones especiales (precio, usuarios incluidos,
   nota interna). Lo que se guarda acá se ve en «Mi plan» del cliente (menos la nota). Queda en la auditoría. */

const money = n => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
const fmtDay = d => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const isoDay = d => (d ? new Date(d).toISOString().slice(0, 10) : '')
// Hoy en Argentina + n días, como 'AAAA-MM-DD'
function argDayPlus(n) {
  const arg = new Date(Date.now() - 3 * 60 * 60 * 1000)
  return new Date(Date.UTC(arg.getUTCFullYear(), arg.getUTCMonth(), arg.getUTCDate() + n)).toISOString().slice(0, 10)
}

const label = { fontSize: 12, fontWeight: 500, color: C.arena, display: 'block', marginBottom: 6 }
const hint = { fontSize: 11, color: C.piedra, margin: '5px 0 0' }

function TrialText({ trial }) {
  if (!trial) return <span style={{ color: C.piedra }}>Sin prueba</span>
  if (!trial.active) return <span style={{ color: C.piedra }}>Terminó el {fmtDay(trial.endsAt)}</span>
  return <span style={{ color: C.info }}>Hasta el {fmtDay(trial.endsAt)} · {trial.daysLeft === 0 ? 'último día' : `quedan ${trial.daysLeft} días`}</span>
}

// Situación actual: qué puede hacer la empresa hoy y hasta cuándo
function AccessText({ access: a }) {
  if (a.state === 'free') return <span style={{ color: C.piedra }}>Sin vencimiento</span>
  if (a.kind === 'subscription' && a.state === 'active') return <span style={{ color: C.ok }}>Suscripción activa · sin vencimiento</span>
  if (a.state === 'active') return <span style={{ color: C.ok }}>{a.kind === 'paid' ? 'Paga' : 'En prueba'} hasta el {fmtDay(a.endsAt)}</span>
  if (a.state === 'pending') return <span style={{ color: C.arena }}>Todavía no cargó la tarjeta: sin acceso</span>
  if (a.state === 'blocked') return <span style={{ color: C.err }}>Bloqueada desde el {fmtDay(new Date(a.readonlyUntil).getTime() + 86400000)}</span>
  if (a.state === 'readonly') return <span style={{ color: C.err }}>Solo lectura desde el {fmtDay(new Date(a.graceUntil).getTime() + 86400000)}</span>
  return <span style={{ color: C.warn }}>{a.graceUntil ? `En gracia hasta el ${fmtDay(a.graceUntil)}` : 'Vencida: la gracia empieza con el próximo aviso'}</span>
}

function EditModal({ org, onClose }) {
  const p = org.danteupPlan
  const qc = useQueryClient()
  const toast = useToast()
  const [f, setF] = useState({
    trialEndsAt: isoDay(org.trialEndsAt),
    planPrice: org.planPrice != null ? String(Number(org.planPrice)) : '',
    planIncludedUsers: org.planIncludedUsers != null ? String(org.planIncludedUsers) : '',
    planNote: org.planNote || '',
    reason: '',
  })
  const set = (k, v) => setF(s => ({ ...s, [k]: v }))
  const save = useMutation({
    mutationFn: () => setOrganizationPlanTerms(org.id, {
      trialEndsAt: f.trialEndsAt || null,
      planPrice: f.planPrice.trim() === '' ? null : Number(f.planPrice.replace(',', '.')),
      planIncludedUsers: f.planIncludedUsers.trim() === '' ? null : Number(f.planIncludedUsers),
      planNote: f.planNote,
      reason: f.reason,
    }),
    onSuccess: () => {
      toast('Plan actualizado', 'success')
      ;[['admin-org', org.id], ['admin-orgs'], ['my-plan']].forEach(k => qc.invalidateQueries({ queryKey: k }))
      onClose()
    },
    onError: err => toast(apiError(err, 'No se pudo guardar el plan'), 'error'),
  })

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: '16px' }} onClick={onClose}>
      <div style={{ ...card, background: C.s2, width: '100%', maxWidth: 500, maxHeight: '100%', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()} role="dialog" aria-label={`Plan de ${org.name}`}>
        <div style={{ background: C.linea, padding: '16px 22px', borderRadius: '0 16px 0 0' }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: C.crema, margin: 0 }}>Plan de {org.name}</p>
          <p style={{ fontSize: 11.5, color: C.piedra, margin: '3px 0 0' }}>{p.name} · lo que se deja vacío usa lo del plan</p>
        </div>
        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
          <div>
            <label style={label} htmlFor="pt-trial">Prueba gratis hasta (inclusive)</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <input id="pt-trial" type="date" value={f.trialEndsAt} onChange={e => set('trialEndsAt', e.target.value)} className="du-input" style={{ height: 34, width: 'auto', fontSize: 13, colorScheme: 'dark' }} />
              {[30, 60, 90].map(n => <GhostBtn key={n} onClick={() => set('trialEndsAt', argDayPlus(n))}>+{n} días</GhostBtn>)}
              {f.trialEndsAt && <GhostBtn danger onClick={() => set('trialEndsAt', '')}>Quitar</GhostBtn>}
            </div>
            <p style={hint}>Los atajos cuentan desde hoy. Al vencer hay 5 días de gracia, 10 de solo lectura y después se bloquea el acceso, salvo que active la suscripción de Mercado Pago.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 14 }}>
            <div>
              <label style={label} htmlFor="pt-price">Precio mensual especial (ARS)</label>
              <input id="pt-price" inputMode="decimal" value={f.planPrice} onChange={e => set('planPrice', e.target.value)} placeholder={String(p.catalogPrice)} className="du-input" style={{ height: 34, fontSize: 13 }} />
              <p style={hint}>Vacío = {money(p.catalogPrice)}. 0 = sin cargo.</p>
            </div>
            <div>
              <label style={label} htmlFor="pt-users">Usuarios incluidos</label>
              <input id="pt-users" inputMode="numeric" value={f.planIncludedUsers} onChange={e => set('planIncludedUsers', e.target.value)} placeholder={String(p.catalogUsers)} className="du-input" style={{ height: 34, fontSize: 13 }} />
              <p style={hint}>Vacío = {p.catalogUsers}, dueño incluido.</p>
            </div>
          </div>
          <div>
            <label style={label} htmlFor="pt-note">Nota interna (no la ve el cliente)</label>
            <textarea id="pt-note" value={f.planNote} onChange={e => set('planNote', e.target.value)} rows={2} maxLength={500} placeholder="Ej.: acuerdo de lanzamiento, 90 días de prueba" className="du-input" style={{ height: 'auto', padding: '10px 14px', width: '100%', resize: 'vertical' }} />
          </div>
          <div>
            <label style={label} htmlFor="pt-reason">Motivo del cambio (opcional, queda en la auditoría)</label>
            <input id="pt-reason" value={f.reason} onChange={e => set('reason', e.target.value)} maxLength={500} className="du-input" style={{ height: 34, fontSize: 13 }} />
          </div>
        </div>
        <div style={{ borderTop: `1px solid ${C.linea}`, padding: '12px 22px', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <GhostBtn onClick={onClose}>Cancelar</GhostBtn>
          <PrimaryBtn onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar'}</PrimaryBtn>
        </div>
      </div>
    </div>
  )
}

export default function PlanTermsCard({ org }) {
  const [open, setOpen] = useState(false)
  const [updating, setUpdating] = useState(false)
  const qc = useQueryClient()
  const toast = useToast()
  const updateAmount = useMutation({
    mutationFn: () => updateSubscriptionAmount(org.id),
    onSuccess: () => {
      toast('Monto actualizado en Mercado Pago', 'success')
      ;[['admin-org', org.id], ['my-plan']].forEach(k => qc.invalidateQueries({ queryKey: k }))
      setUpdating(false)
    },
    onError: err => toast(apiError(err, 'No se pudo actualizar el monto'), 'error'),
  })
  const p = org.danteupPlan
  if (!p) return null
  const sub = p.subscription
  const extra = Math.max(0, p.activeUsers - p.includedUsers)
  return (
    <>
      <Card title="Plan DanteUP" action={<GhostBtn onClick={() => setOpen(true)}>Editar</GhostBtn>}>
        <Row label="Situación" value={<AccessText access={p.access} />} />
        <Row label="Mercado Pago" value={!sub.active ? <span style={{ color: C.piedra }}>Sin suscripción</span> : <>
          <span style={{ color: sub.overdue ? C.warn : C.crema }}>{sub.overdue ? 'Cobro atrasado' : sub.nextPaymentAt ? `Próximo cobro: ${new Date(sub.nextPaymentAt).toLocaleDateString('es-AR')}` : 'Activa'}</span>
          {sub.amountDue != null && <span style={{ display: 'block', marginTop: 4, fontSize: 11.5, color: C.warn }}>Cobra {money(sub.amount)}, corresponde {sub.amountDue > 0 ? money(sub.amountDue) : 'sin cargo'} {sub.amountDue > 0 && <GhostBtn onClick={() => setUpdating(true)}>Actualizar</GhostBtn>}</span>}
        </>} />
        <Row label="Plan" value={p.name} />
        <Row label="Precio mensual" value={<>
          <span style={{ fontFamily: CIFRAS }}>{p.monthlyPrice === 0 ? 'Sin cargo' : money(p.monthlyPrice)}</span>
          {p.customPrice && <> <Badge bg="rgba(226,182,99,0.12)" color={C.warn} label="Especial" /></>}
        </>} />
        <Row label="Usuarios" value={<>
          <span style={{ fontFamily: CIFRAS, color: extra ? C.warn : C.crema }}>{p.activeUsers} de {p.includedUsers}</span>
          {p.customUsers && <> <Badge bg="rgba(226,182,99,0.12)" color={C.warn} label="Especial" /></>}
          {extra > 0 && <span style={{ fontSize: 11, color: C.piedra }}> · {extra} adicional{extra !== 1 ? 'es' : ''} ({money(extra * p.extraUserPrice)})</span>}
        </>} />
        <Row label="Prueba gratis" value={<TrialText trial={p.trial} />} last={!p.note && !org.paidUntil} />
        {org.paidUntil && <Row label="Pago hasta" value={fmtDay(org.paidUntil)} last={!p.note} />}
        {p.note && <Row label="Nota interna" value={<span style={{ fontFamily: 'inherit', fontWeight: 400, color: C.arena }}>{p.note}</span>} last />}
      </Card>
      {open && <EditModal org={org} onClose={() => setOpen(false)} />}
      {updating && <ReasonModal title="Actualizar monto en Mercado Pago" confirmLabel="Actualizar monto" busy={updateAmount.isPending}
        message={`${org.name} pasa de ${money(sub.amount)} a ${money(sub.amountDue)} por mes desde el próximo cobro. Mercado Pago le avisa por correo.`}
        onClose={() => setUpdating(false)} onConfirm={() => updateAmount.mutate()} />}
    </>
  )
}
