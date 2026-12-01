const nodemailer = require('nodemailer');

const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM, APP_URL } = process.env;

let transporte = null;
if (SMTP_HOST) {
  transporte = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: String(SMTP_SECURE).toLowerCase() === 'true', // true = 465 (TLS directo); false = 587/25 (STARTTLS si lo hay)
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS || '' } : undefined,
  });
} else {
  console.warn('SMTP_HOST vacío: los correos NO se enviarán (solo se registrarán en el log).');
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TITULOS = {
  CREADA: 'Nueva incidencia',
  INFORMACION: 'Nueva información',
  REBOTADA: 'Incidencia reasignada',
  CERRADA: 'Incidencia cerrada',
};

/**
 * Notifica una acción sobre una incidencia.
 * @param {string[]} destinatarios correos
 * @param {object} inc incidencia completa (con nombres)
 * @param {object} ev  { accion, autorNombre, texto, destinoNombre }
 */
async function notificar(destinatarios, inc, ev) {
  const para = [...new Set(destinatarios.filter(Boolean))];
  if (!para.length) return;

  const titulo = TITULOS[ev.accion] || 'Incidencia actualizada';
  const asunto = `[Incidencias] #${inc.id} · ${titulo} · ${inc.aula} (${inc.estado})`;
  const enlace = APP_URL ? `${APP_URL.replace(/\/$/, '')}/#/incidencia/${inc.id}` : '';

  let resumen;
  if (ev.accion === 'CREADA') resumen = `${ev.autorNombre} ha grabado una incidencia.`;
  else if (ev.accion === 'INFORMACION') resumen = `${ev.autorNombre} ha añadido información.`;
  else if (ev.accion === 'REBOTADA') resumen = `${ev.autorNombre} ha reasignado la incidencia a ${ev.destinoNombre}.`;
  else resumen = `${ev.autorNombre} ha cerrado la incidencia como «${inc.estado}».`;

  const filas = [
    ['Incidencia', `#${inc.id}`],
    ['Tipo', `${inc.tipo_incidencia} – ${inc.tipo_descripcion}`],
    ['Aula', `${inc.aula} – ${inc.aula_descripcion}`],
    ['Estado', inc.estado],
    ['Propietario', `${inc.propietario_nombre} <${inc.propietario}>`],
    ['Responsable', `${inc.responsable_nombre} <${inc.responsable}>`],
    ['Descripción', inc.descripcion],
  ];

  const texto =
    `${titulo}\n${resumen}\n` +
    (ev.texto && ev.accion !== 'CREADA' ? `\n"${ev.texto}"\n` : '') +
    '\n' + filas.map(([k, v]) => `${k}: ${v}`).join('\n') +
    (enlace ? `\n\nVer la incidencia: ${enlace}` : '') + '\n';

  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:#000">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
  <div style="background:#fff;border-top:8px solid #74C5C3;padding:24px">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#555">IES Camp de Morvedre · Incidencias</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.2">${esc(titulo)} <span style="color:#74C5C3">/</span> #${inc.id}</h1>
    <p style="margin:0 0 16px;font-size:15px">${esc(resumen)}</p>
    ${ev.texto && ev.accion !== 'CREADA' ? `<p style="margin:0 0 16px;padding:12px 14px;background:#eef8f8;border-left:4px solid #74C5C3;font-size:15px;white-space:pre-wrap">${esc(ev.texto)}</p>` : ''}
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${filas.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#555;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${esc(v)}</td></tr>`).join('')}
    </table>
    ${enlace ? `<p style="margin:20px 0 0"><a href="${esc(enlace)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:bold;padding:10px 18px">Ver la incidencia</a></p>` : ''}
  </div>
  <p style="margin:12px 0 0;font-size:12px;color:#777">Mensaje automático de la aplicación de incidencias. No respondas a este correo.</p>
</div></body></html>`;

  if (!transporte) {
    console.log(`[correo no enviado] Para: ${para.join(', ')} | ${asunto}`);
    return;
  }
  try {
    await transporte.sendMail({ from: MAIL_FROM || SMTP_USER, to: para.join(', '), subject: asunto, text: texto, html });
    console.log(`[correo] ${asunto} -> ${para.join(', ')}`);
  } catch (e) {
    // Un fallo del servidor de correo no debe impedir trabajar con la incidencia
    console.error(`[correo] ERROR enviando "${asunto}" a ${para.join(', ')}: ${e.message}`);
  }
}

module.exports = { notificar };
