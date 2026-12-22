// Enlace para activar o renovar el plan: WhatsApp si el backend tiene el número cargado, si no correo.
export function planContactHref({ support, organization, kind }) {
  const verb = kind === 'paid' ? 'renovar' : 'activar'
  const text = `Hola, quiero ${verb} el plan de ${organization} en DanteUP.`
  return support.whatsapp
    ? `https://wa.me/${support.whatsapp}?text=${encodeURIComponent(text)}`
    : `mailto:${support.email}?subject=${encodeURIComponent(`Quiero ${verb} el plan — ${organization}`)}&body=${encodeURIComponent(text)}`
}
