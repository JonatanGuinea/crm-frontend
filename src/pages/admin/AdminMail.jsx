import { useQuery } from '@tanstack/react-query'
import { getAdminMailUsage } from '../../api/admin'
import { C, CIFRAS, TD, TH, PageHeader, Card, Kpi, Row, Table, Paged, Loading, ErrorBox, Unavailable, fmtNum, apiError } from './ui'

/* Registro de correos: cuántos se mandaron y cuántos quedan del cupo del proveedor.
   Con Migadu el número es conteo propio (cada envío del CRM suma uno). Con Resend se usa
   lo que informa Resend. Los límites salen de MAIL_DAILY_LIMIT / MAIL_MONTHLY_LIMIT. */

const PROVIDER = { migadu: 'Migadu (SMTP)', resend: 'Resend', smtp: 'SMTP' }
const levelColor = pct => (pct == null ? C.crema : pct >= 90 ? C.err : pct >= 70 ? C.warn : C.ok)
const fmtDay = d => { const [, m, dd] = d.split('-'); return `${dd}/${m}` }
const fmtMonth = m => { const t = new Date(`${m}-01T12:00:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1) }

function Meter({ title, s, periodLabel }) {
  const color = levelColor(s.percent)
  return (
    <Card title={title}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 30, fontWeight: 700, fontFamily: CIFRAS, color, letterSpacing: '-0.03em' }}>{fmtNum(s.used)}</span>
        <span style={{ fontSize: 13, color: C.piedra }}>{s.limit ? `de ${fmtNum(s.limit)} usados` : 'enviados'}</span>
      </div>
      {s.limit ? (
        <>
          <div role="progressbar" aria-valuenow={s.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${title}: ${s.percent} % usado`}
            style={{ position: 'relative', height: 8, background: C.s3, borderRadius: '0 4px 4px 0', overflow: 'hidden', marginBottom: 6 }}>
            <div style={{ width: `${s.percent}%`, height: '100%', background: color, transition: 'width 0.3s' }} />
            {[70, 90].map(l => <span key={l} style={{ position: 'absolute', left: `${l}%`, top: 0, bottom: 0, width: 1, background: C.bg, opacity: 0.6 }} />)}
          </div>
          <p style={{ fontSize: 12, color: C.arena, margin: '0 0 10px' }}>
            Quedan <strong style={{ color: C.crema, fontFamily: CIFRAS }}>{fmtNum(s.remaining)}</strong> {periodLabel} · {s.percent} % usado
          </p>
        </>
      ) : <div style={{ marginBottom: 10 }}><Unavailable>Sin límite cargado: definí la variable {periodLabel === 'hoy' ? 'MAIL_DAILY_LIMIT' : 'MAIL_MONTHLY_LIMIT'} en el backend para ver cuántos quedan.</Unavailable></div>}
      {s.byKind.length ? s.byKind.map((k, i) => (
        <Row key={k.kind} label={k.label} value={fmtNum(k.count)} last={i === s.byKind.length - 1} />
      )) : <p style={{ fontSize: 12, color: C.piedra, margin: 0 }}>Todavía no salió ningún correo {periodLabel === 'hoy' ? 'hoy' : 'este mes'}.</p>}
      {s.failed > 0 && <p style={{ fontSize: 12, color: C.err, margin: '10px 0 0' }}>{fmtNum(s.failed)} envío(s) fallaron {periodLabel === 'hoy' ? 'hoy' : 'este mes'} (no cuentan como usados).</p>}
      {s.source === 'proveedor' && s.counted !== s.used && <p style={{ fontSize: 11, color: C.piedra, margin: '8px 0 0' }}>Dato informado por el proveedor. El CRM registró {fmtNum(s.counted)}.</p>}
    </Card>
  )
}

function DailyChart({ series }) {
  const max = Math.max(1, ...series.map(d => d.sent + d.failed))
  return (
    <Card title="Últimos 30 días">
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 120 }} aria-label="Correos por día, últimos 30 días">
        {series.map(d => (
          <div key={d.day} title={`${fmtDay(d.day)}: ${d.sent} enviados${d.failed ? `, ${d.failed} fallidos` : ''}`}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', minWidth: 0 }}>
            {d.failed > 0 && <div style={{ height: `${(d.failed / max) * 100}%`, background: C.err, borderRadius: '0 3px 0 0' }} />}
            <div style={{ height: `${(d.sent / max) * 100}%`, minHeight: d.sent ? 2 : 0, background: C.arena, borderRadius: d.failed ? 0 : '0 3px 0 0' }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.piedra, marginTop: 6, fontFamily: CIFRAS }}>
        <span>{fmtDay(series[0].day)}</span><span>Máx. {fmtNum(max)} / día</span><span>{fmtDay(series[series.length - 1].day)}</span>
      </div>
    </Card>
  )
}

export default function AdminMail() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin-mail-usage'], queryFn: getAdminMailUsage, refetchInterval: 60_000 })

  if (isLoading) return <><PageHeader title="Correos" /><Loading /></>
  if (error) return <><PageHeader title="Correos" /><ErrorBox error={apiError(error)} onRetry={refetch} /></>

  const { today, month } = data
  const provider = PROVIDER[data.provider] || data.provider
  return (
    <div>
      <PageHeader title="Correos" subtitle={`Envíos del CRM por ${provider}${data.countingSince ? ` · registro desde el ${data.countingSince.split('-').reverse().join('/')}` : ''}`} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3" style={{ marginBottom: 16 }}>
        <Kpi label="Hoy" value={fmtNum(today.used)} color={levelColor(today.percent)} sub={today.limit ? `Quedan ${fmtNum(today.remaining)} de ${fmtNum(today.limit)}` : 'Sin límite diario cargado'} />
        <Kpi label="Este mes" value={fmtNum(month.used)} color={levelColor(month.percent)} sub={month.limit ? `Quedan ${fmtNum(month.remaining)} de ${fmtNum(month.limit)}` : 'Sin límite mensual cargado'} />
        <Kpi label="Fallidos del mes" value={fmtNum(month.failed)} color={month.failed ? C.err : C.crema} sub="Errores del servidor de correo" />
        <Kpi label="Proveedor" value={provider} sub={today.source === 'proveedor' ? 'Consumo informado por el proveedor' : 'Conteo propio del CRM'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" style={{ marginBottom: 16 }}>
        <Meter title="Cupo diario" s={today} periodLabel="hoy" />
        <Meter title="Cupo mensual" s={month} periodLabel="este mes" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DailyChart series={data.series} />
        <div>
          <p style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em', color: C.arena, margin: '0 0 8px' }}>Por mes</p>
          {data.months.length ? (
            <Paged items={data.months.slice().reverse()} pageSize={6}>{rows => <Table minWidth={320}>
              <thead><tr>{['Mes', 'Enviados', 'Fallidos'].map(h => <th key={h} style={TH}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map(m => (
                  <tr key={m.month}>
                    <td style={TD}>{fmtMonth(m.month)}</td>
                    <td style={{ ...TD, fontFamily: CIFRAS }}>{fmtNum(m.sent)}</td>
                    <td style={{ ...TD, fontFamily: CIFRAS, color: m.failed ? C.err : C.piedra }}>{fmtNum(m.failed)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>}</Paged>
          ) : <Unavailable>Todavía no hay meses registrados.</Unavailable>}
          <p style={{ fontSize: 11.5, color: C.piedra, margin: '10px 0 0', lineHeight: 1.5 }}>
            Al pasar el {data.alertLevels.join(' % y el ')} % de un límite se avisa por correo a los administradores del sistema (una vez por día o por mes).
          </p>
        </div>
      </div>
    </div>
  )
}
