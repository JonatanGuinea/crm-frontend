import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { getAdminActivity } from '../../api/admin'
import { EventPanel } from './AdminAudit'
import {
  C, CIFRAS, Badge, Unavailable, GhostBtn, PROJECT_STATUS, QUOTE_STATUS, fmtDate, fmtDateTime, fmtAgo, fmtMoney, apiError,
} from './ui'

/* Actividad de la plataforma en lenguaje humano: qué se hizo, sobre qué registro, quién y cuándo.
   Cada fila se abre para ver el detalle del registro (montos, cuenta, cliente, estado actual…);
   las filas de auditoría abren el evento completo (IP, ruta, valores antes/después). */

const KIND_LABEL = { quote: 'Presupuesto', project: 'Proyecto', client: 'Cliente', task: 'Tarea', cash: 'Caja', audit: 'Sistema' }
const NOUN = { quote: 'el presupuesto', project: 'el proyecto', client: 'el cliente', task: 'la tarea' }
// Conceptos que el sistema guarda como código
const CASH_CONCEPT = { quote_installment: 'Cuota de presupuesto', quote_payment: 'Pago de presupuesto', transfer: 'Transferencia entre cuentas', membership: 'Cobro de membresía' }
const HISTORY_VERB = {
  created: 'Creó', updated: 'Editó', status_changed: 'Cambió el estado de', status_change: 'Cambió el estado de',
  sent_email: 'Envió por email', reactivated: 'Reactivó', duplicated: 'Duplicó', auto_expired: 'Venció automáticamente',
  renewal_answered: 'Respondió el pedido de actualización de',
}
const CASH_TYPE = { income: 'Ingreso', expense: 'Egreso', transfer_out: 'Transferencia enviada', transfer_in: 'Transferencia recibida', adjustment: 'Ajuste' }
const TASK_STATUS = { todo: 'Por hacer', in_progress: 'En curso', done: 'Hecha', cancelled: 'Cancelada' }
const ENUMS = {
  quoteStatus: QUOTE_STATUS,
  projectStatus: PROJECT_STATUS,
  taskStatus: TASK_STATUS,
  paymentMethod: { cash: 'Efectivo', bank_transfer: 'Transferencia', check: 'Cheque', credit_card: 'Tarjeta de crédito', debit_card: 'Tarjeta de débito', mercado_pago: 'Mercado Pago', other: 'Otro' },
  cashStatus: { pending: 'Pendiente', confirmed: 'Confirmado', annulled: 'Anulado', cancelled: 'Cancelado' },
}
const AUDIT_FIXED = {
  'auth.login': 'Inició sesión', 'auth.logout': 'Cerró sesión', 'auth.login_failed': 'Intento de inicio de sesión fallido',
  'backup.run': 'Backup de la base', 'backup.failed': 'Falló el backup', 'admin.export': 'Exportó datos desde el panel',
  'admin.organization.plan': 'Cambió el plan de la empresa (panel Sistema)', 'admin.organization.plan_terms': 'Cambió las condiciones del plan (panel Sistema)',
  'admin.organization.subscription_amount': 'Actualizó el monto de la suscripción en Mercado Pago (panel Sistema)',
  'plan.subscription_on': 'Activó la suscripción de Mercado Pago', 'plan.subscription_off': 'Se cortó la suscripción de Mercado Pago', 'plan.subscription_duplicate': 'Se canceló una suscripción repetida en Mercado Pago: revisar si hay que devolver un cobro',
  'admin.organization.suspend': 'Suspendió la empresa (panel Sistema)', 'admin.organization.reactivate': 'Reactivó la empresa (panel Sistema)',
  'admin.user.disable': 'Deshabilitó un usuario (panel Sistema)', 'admin.user.enable': 'Habilitó un usuario (panel Sistema)',
  'notifications.read-all': 'Marcó todas las notificaciones como leídas',
  'installments.custom': 'Definió cuotas personalizadas de un presupuesto',
}
const ENTITY_LABEL = {
  quotes: 'un presupuesto', projects: 'un proyecto', clients: 'un cliente', tasks: 'una tarea', 'cash-movements': 'un movimiento de caja',
  'cash-accounts': 'una cuenta de caja', products: 'un producto', stock: 'el stock', suppliers: 'un proveedor', memberships: 'una membresía',
  'financial-categories': 'una categoría financiera', categories: 'una categoría', organizations: 'la empresa', profile: 'su perfil',
  invitations: 'una invitación', attachments: 'un adjunto', 'quote-images': 'una imagen de presupuesto', 'quote-notes': 'una nota de presupuesto',
  notifications: 'notificaciones', installments: 'una cuota', expenses: 'un gasto', finances: 'finanzas', activity: 'actividad',
}
const METHOD_VERB = { POST: 'Creó', PUT: 'Modificó', PATCH: 'Modificó', DELETE: 'Eliminó' }

function describe(a) {
  if (a.kind === 'cash') {
    const concept = a.ref?.label || a.detail || ''
    return { title: `${CASH_TYPE[a.action] || a.action}: ${CASH_CONCEPT[concept] || concept}`, amount: a.ref?.amount }
  }
  if (a.kind === 'audit') {
    if (AUDIT_FIXED[a.action]) return { title: AUDIT_FIXED[a.action] }
    const [entity, ...rest] = a.action.split('.')
    const sub = rest.join('.')
    const verb = METHOD_VERB[a.audit?.method] || 'Operó sobre'
    const isPlain = ['create', 'update', 'delete'].includes(sub)
    const target = a.ref?.label ? `${NOUN[a.refKind] || ENTITY_LABEL[entity] || entity} ${a.ref.label}` : (ENTITY_LABEL[entity] || entity)
    return { title: `${verb} ${target}${isPlain ? '' : ` (${sub})`}` }
  }
  const verb = HISTORY_VERB[a.action] || a.action
  const name = a.ref?.label ? `${NOUN[a.kind]} ${a.ref.label}` : `${NOUN[a.kind] || ''}${a.deleted ? ' (ya eliminado)' : ''}`
  let detail = a.detail
  if (a.kind === 'task' && detail) detail = detail.replace(/[a-z_]+/g, w => TASK_STATUS[w] || w)
  return { title: `${verb} ${name}`.replace(/\bde el\b/g, 'del').trim(), detail }
}

function factValue(f) {
  if (f.money) return fmtMoney(f.money.amount, f.money.currency)
  if (f.date) return fmtDate(f.date)
  if (f.enum) return ENUMS[f.enum]?.[f.value] || f.value
  return f.value
}

function Facts({ a, onOpenAudit }) {
  const facts = [...(a.ref?.facts || [])]
  if (a.kind === 'audit' && a.audit) {
    facts.push({ label: 'Resultado', value: `${a.audit.success ? 'OK' : 'Error'}${a.audit.statusCode ? ` (${a.audit.statusCode})` : ''}` })
    if (a.audit.path) facts.push({ label: 'Ruta', value: `${a.audit.method || ''} ${a.audit.path}`.trim() })
    if (a.audit.ip) facts.push({ label: 'IP', value: a.audit.ip })
    if (!a.userId && a.audit.email) facts.push({ label: 'Email', value: a.audit.email })
  }
  facts.push({ label: 'Fecha y hora', value: fmtDateTime(a.createdAt) })
  return (
    <div style={{ margin: '8px 0 2px', padding: '8px 12px', background: C.s2, borderRadius: '0 8px 8px 0' }}>
      {facts.map((f, i) => (
        <div key={i} style={{ display: 'flex', gap: 12, fontSize: 12, padding: '3px 0' }}>
          <span style={{ width: 130, flexShrink: 0, color: C.piedra }}>{f.label}</span>
          <span style={{ color: C.crema, overflowWrap: 'anywhere', minWidth: 0, fontFamily: f.money ? CIFRAS : undefined }}>{factValue(f) ?? '—'}</span>
        </div>
      ))}
      {a.kind === 'audit' && (
        <button onClick={() => onOpenAudit(a.eventId)} style={{ marginTop: 6, background: 'none', border: 'none', padding: 0, color: C.arena, fontSize: 11.5, cursor: 'pointer', textDecoration: 'underline' }}>
          Ver evento completo de auditoría
        </button>
      )}
    </div>
  )
}

export function ActivityList({ items, showOrg = true, showUser = true }) {
  const [open, setOpen] = useState(null)
  const [auditId, setAuditId] = useState(null)
  if (!items?.length) return <Unavailable>Sin actividad registrada.</Unavailable>
  return (
    <div>
      {items.map((a, i) => {
        const key = `${a.kind}-${a.eventId || i}`
        const d = describe(a)
        const failed = a.kind === 'audit' && a.audit && !a.audit.success
        const isOpen = open === key
        return (
          <div key={key} style={{ padding: '9px 0', borderBottom: i === items.length - 1 ? 'none' : `1px solid ${C.linea}` }}>
            <div onClick={() => setOpen(isOpen ? null : key)} style={{ display: 'flex', gap: 10, cursor: 'pointer' }}>
              <Badge bg={failed ? 'rgba(229,131,115,0.12)' : C.s3} color={failed ? C.err : C.arena} label={KIND_LABEL[a.kind] || a.kind} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <p style={{ fontSize: 12.5, color: C.crema, margin: 0, overflowWrap: 'anywhere' }}>
                  {d.title}
                  {d.amount && <span style={{ fontFamily: CIFRAS, color: a.action === 'expense' || a.action === 'transfer_out' ? C.err : C.ok }}> · {fmtMoney(d.amount.amount, d.amount.currency)}</span>}
                  {d.detail ? <span style={{ color: C.piedra }}> · {String(d.detail).slice(0, 160)}</span> : null}
                  {failed && <span style={{ color: C.err }}> · falló{a.audit.statusCode ? ` (${a.audit.statusCode})` : ''}</span>}
                </p>
                <p style={{ fontSize: 11, color: C.piedra, margin: '2px 0 0' }}>
                  {[showUser && (a.userName || 'Sistema'), showOrg && a.organizationName, fmtDateTime(a.createdAt), fmtAgo(a.createdAt)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span style={{ color: C.piedra, fontSize: 11, flexShrink: 0 }}>{isOpen ? '▴' : '▾'}</span>
            </div>
            {isOpen && <Facts a={a} onOpenAudit={setAuditId} />}
          </div>
        )
      })}
      {auditId && <EventPanel id={auditId} onClose={() => setAuditId(null)} />}
    </div>
  )
}

/* Lista paginada: muestra los primeros 10 que vienen con la página y trae de a 10 más. */
export function ActivityFeed({ initial, organizationId, userId, showOrg, showUser }) {
  const [extra, setExtra] = useState([])
  const [next, setNext] = useState(initial?.nextBefore || null)
  const [err, setErr] = useState(null)
  const more = useMutation({
    mutationFn: () => getAdminActivity({ organizationId, userId, before: next, limit: 10 }),
    onSuccess: page => { setExtra(x => [...x, ...page.items]); setNext(page.nextBefore); setErr(null) },
    onError: e => setErr(apiError(e, 'No se pudo cargar más actividad')),
  })
  const items = [...(initial?.items || []), ...extra]
  return (
    <div>
      <ActivityList items={items} showOrg={showOrg} showUser={showUser} />
      {err && <p style={{ fontSize: 12, color: C.err, margin: '8px 0 0' }}>{err}</p>}
      {(next || extra.length > 0) && (
        <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
          {next && <GhostBtn onClick={() => more.mutate()} disabled={more.isPending}>{more.isPending ? 'Cargando…' : 'Ver 10 más'}</GhostBtn>}
          {extra.length > 0 && <GhostBtn onClick={() => { setExtra([]); setNext(initial?.nextBefore || null) }} disabled={more.isPending}>Ver menos</GhostBtn>}
        </div>
      )}
    </div>
  )
}
