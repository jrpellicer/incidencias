const path = require('path');
const express = require('express');
const cookieSession = require('cookie-session');
const { pool, esperarBD, transaccion } = require('./db');
const { notificar } = require('./mail');

const app = express();
const PUERTO = Number(process.env.PORT || 3000);
const ESTADOS_CIERRE = ['Resuelta', 'No resuelta'];
const MAX_TEXTO = 4000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));
app.use(
  cookieSession({
    name: 'incidencias',
    secret: process.env.SESSION_SECRET || 'cambia-este-secreto',
    maxAge: 12 * 60 * 60 * 1000, // 12 h
    sameSite: 'lax',
    httpOnly: true,
  })
);

// ---------- utilidades ----------
class ErrorApp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}
const envolver = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const limpio = (v) => (typeof v === 'string' ? v.trim() : '');

function textoObligatorio(v, campo) {
  const t = limpio(v);
  if (!t) throw new ErrorApp(400, `Debes indicar ${campo}.`);
  if (t.length > MAX_TEXTO) throw new ErrorApp(400, `El texto es demasiado largo (máximo ${MAX_TEXTO} caracteres).`);
  return t;
}

function autenticado(req, res, next) {
  if (!req.session || !req.session.correo) return next(new ErrorApp(401, 'Sesión no iniciada.'));
  next();
}

const SQL_INCIDENCIA = `
  SELECT i.id, i.tipo_incidencia, t.descripcion AS tipo_descripcion,
         i.aula, a.descripcion AS aula_descripcion,
         i.descripcion, i.estado, i.texto_cierre,
         i.propietario, up.nombre AS propietario_nombre,
         i.responsable, ur.nombre AS responsable_nombre,
         i.cerrada_por, i.creada, i.actualizada, i.cerrada
    FROM incidencias i
    JOIN tipos_incidencia t ON t.codigo = i.tipo_incidencia
    JOIN aulas a            ON a.codigo = i.aula
    JOIN usuarios up        ON up.correo = i.propietario
    JOIN usuarios ur        ON ur.correo = i.responsable`;

async function leerIncidencia(db, id, bloquear = false) {
  const [f] = await db.query(`${SQL_INCIDENCIA} WHERE i.id = ?${bloquear ? ' FOR UPDATE' : ''}`, [id]);
  return f[0] || null;
}

async function nombreDe(db, correo) {
  const [f] = await db.query('SELECT nombre FROM usuarios WHERE correo = ?', [correo]);
  return f[0] ? f[0].nombre : correo;
}

/** ¿Tiene el usuario el papel de responsable de mantenimiento? */
async function esResponsable(correo) {
  const [f] = await pool.query(
    `SELECT EXISTS(SELECT 1 FROM tipos_incidencia WHERE responsable = ?)
         OR EXISTS(SELECT 1 FROM aulas WHERE responsable = ?)
         OR EXISTS(SELECT 1 FROM incidencias WHERE responsable = ?) AS es`,
    [correo, correo, correo]
  );
  return !!f[0].es;
}

function permisos(inc, correo) {
  const esPropietario = inc.propietario === correo;
  const esResp = inc.responsable === correo;
  const abierta = inc.estado === 'Pendiente';
  return {
    ver: esPropietario || esResp,
    informar: abierta && (esPropietario || esResp),
    cerrar: abierta && (esPropietario || esResp),
    rebotar: abierta && esResp,
  };
}

// ---------- API ----------
const api = express.Router();

api.get('/salud', envolver(async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
}));

// Autocompletado de la pantalla de acceso (no requiere sesión)
api.get('/usuarios/sugerencias', envolver(async (req, res) => {
  const q = limpio(req.query.q).slice(0, 100);
  if (!q) return res.json([]);
  const patron = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const [filas] = await pool.query(
    `SELECT correo, nombre FROM usuarios
      WHERE correo LIKE ? OR nombre LIKE ?
      ORDER BY (correo LIKE ?) DESC, correo LIMIT 8`,
    [patron, patron, `${patron.slice(1)}`]
  );
  res.json(filas);
}));

api.post('/sesion', envolver(async (req, res) => {
  const correo = limpio(req.body.correo).toLowerCase();
  if (!correo) throw new ErrorApp(400, 'Escribe tu correo electrónico.');
  const [f] = await pool.query('SELECT correo, nombre FROM usuarios WHERE correo = ?', [correo]);
  if (!f[0]) throw new ErrorApp(404, 'Ese correo no está dado de alta en la aplicación.');
  req.session.correo = f[0].correo;
  res.json({ usuario: f[0], esResponsable: await esResponsable(f[0].correo) });
}));

api.get('/sesion', envolver(async (req, res) => {
  if (!req.session || !req.session.correo) return res.json({ usuario: null });
  const [f] = await pool.query('SELECT correo, nombre FROM usuarios WHERE correo = ?', [req.session.correo]);
  if (!f[0]) {
    req.session = null;
    return res.json({ usuario: null });
  }
  res.json({ usuario: f[0], esResponsable: await esResponsable(f[0].correo) });
}));

api.delete('/sesion', (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

// Datos para los desplegables
api.get('/catalogo', autenticado, envolver(async (req, res) => {
  const [tipos] = await pool.query('SELECT codigo, descripcion FROM tipos_incidencia ORDER BY descripcion');
  const [rel] = await pool.query('SELECT tipo_incidencia, tipo_aula FROM incidencia_aula');
  const [aulas] = await pool.query(
    `SELECT a.codigo, a.descripcion, a.tipo_aula, ta.descripcion AS tipo_aula_descripcion
       FROM aulas a JOIN tipos_aula ta ON ta.codigo = a.tipo_aula
      ORDER BY a.tipo_aula, SUBSTRING_INDEX(a.codigo, '-', 1), CAST(SUBSTRING_INDEX(a.codigo, '-', -1) AS UNSIGNED), a.codigo`
  );
  const [usuarios] = await pool.query('SELECT correo, nombre FROM usuarios ORDER BY nombre');
  res.json({
    tipos: tipos.map((t) => ({
      ...t,
      tiposAula: rel.filter((r) => r.tipo_incidencia === t.codigo).map((r) => r.tipo_aula),
    })),
    aulas,
    usuarios,
  });
}));

api.get('/incidencias', autenticado, envolver(async (req, res) => {
  const yo = req.session.correo;
  const orden = " ORDER BY (i.estado = 'Pendiente') DESC, i.actualizada DESC, i.id DESC";
  const [propias] = await pool.query(`${SQL_INCIDENCIA} WHERE i.propietario = ?${orden}`, [yo]);
  const [recibidas] = await pool.query(`${SQL_INCIDENCIA} WHERE i.responsable = ?${orden}`, [yo]);
  res.json({ propias, recibidas, esResponsable: await esResponsable(yo) });
}));

api.post('/incidencias', autenticado, envolver(async (req, res) => {
  const yo = req.session.correo;
  const tipo = limpio(req.body.tipo);
  const aula = limpio(req.body.aula);
  if (!tipo) throw new ErrorApp(400, 'Selecciona el tipo de incidencia.');
  if (!aula) throw new ErrorApp(400, 'Selecciona el aula.');
  const descripcion = textoObligatorio(req.body.descripcion, 'la descripción de la incidencia');

  const id = await transaccion(async (db) => {
    const [t] = await db.query('SELECT codigo, responsable FROM tipos_incidencia WHERE codigo = ?', [tipo]);
    if (!t[0]) throw new ErrorApp(400, 'El tipo de incidencia no existe.');
    const [a] = await db.query(
      `SELECT a.codigo, a.responsable
         FROM aulas a JOIN incidencia_aula ia ON ia.tipo_aula = a.tipo_aula AND ia.tipo_incidencia = ?
        WHERE a.codigo = ?`,
      [tipo, aula]
    );
    if (!a[0]) throw new ErrorApp(400, 'Esa aula no admite este tipo de incidencia.');

    // Responsable: el del tipo de incidencia y, si no tiene, el del aula
    const responsable = t[0].responsable || a[0].responsable || limpio(process.env.RESPONSABLE_POR_DEFECTO).toLowerCase();
    if (!responsable) {
      throw new ErrorApp(409, 'No hay responsable definido para este tipo de incidencia ni para el aula. Avisa al administrador.');
    }
    const [r] = await db.query(
      'INSERT INTO incidencias (tipo_incidencia, aula, descripcion, propietario, responsable) VALUES (?,?,?,?,?)',
      [tipo, aula, descripcion, yo, responsable]
    );
    await db.query(
      "INSERT INTO seguimiento (incidencia_id, usuario, accion, texto, estado) VALUES (?,?, 'CREADA', ?, 'Pendiente')",
      [r.insertId, yo, descripcion]
    );
    return r.insertId;
  });

  const inc = await leerIncidencia(pool, id);
  res.status(201).json({ id });
  // Correo al propietario y al responsable
  notificar([inc.propietario, inc.responsable], inc, { accion: 'CREADA', autorNombre: inc.propietario_nombre, texto: descripcion });
}));

api.get('/incidencias/:id', autenticado, envolver(async (req, res) => {
  const yo = req.session.correo;
  const inc = await leerIncidencia(pool, Number(req.params.id) || 0);
  if (!inc) throw new ErrorApp(404, 'La incidencia no existe.');
  const p = permisos(inc, yo);
  if (!p.ver) throw new ErrorApp(403, 'No tienes acceso a esta incidencia.');
  const [seguimiento] = await pool.query(
    `SELECT s.id, s.accion, s.texto, s.estado, s.fecha,
            s.usuario, u.nombre AS usuario_nombre, s.destino, d.nombre AS destino_nombre
       FROM seguimiento s
       JOIN usuarios u ON u.correo = s.usuario
       LEFT JOIN usuarios d ON d.correo = s.destino
      WHERE s.incidencia_id = ? ORDER BY s.fecha, s.id`,
    [inc.id]
  );
  res.json({ incidencia: inc, seguimiento, permisos: p });
}));

/** Ejecuta una acción sobre una incidencia abierta dentro de una transacción y notifica. */
async function accion(req, res, permiso, aplicar) {
  const yo = req.session.correo;
  const id = Number(req.params.id) || 0;
  const ev = await transaccion(async (db) => {
    const inc = await leerIncidencia(db, id, true);
    if (!inc) throw new ErrorApp(404, 'La incidencia no existe.');
    const p = permisos(inc, yo);
    if (!p.ver) throw new ErrorApp(403, 'No tienes acceso a esta incidencia.');
    if (inc.estado !== 'Pendiente') throw new ErrorApp(409, 'La incidencia ya está cerrada.');
    if (!p[permiso]) throw new ErrorApp(403, 'No puedes realizar esta acción sobre la incidencia.');
    const e = await aplicar(db, inc, yo);
    e.responsableAnterior = inc.responsable;
    return e;
  });

  const inc = await leerIncidencia(pool, id);
  ev.autorNombre = await nombreDe(pool, yo);
  res.json({ ok: true, sinAcceso: !permisos(inc, yo).ver });

  // Siempre al propietario. Además, a los responsables implicados que no sean quien hace la acción.
  const para = [inc.propietario, inc.responsable, ev.responsableAnterior].filter((c) => c === inc.propietario || c !== yo);
  notificar(para, inc, ev);
}

// Añadir información (propietario o responsable)
api.post('/incidencias/:id/informacion', autenticado, envolver((req, res) =>
  accion(req, res, 'informar', async (db, inc, yo) => {
    const texto = textoObligatorio(req.body.texto, 'la información que quieres añadir');
    await db.query(
      "INSERT INTO seguimiento (incidencia_id, usuario, accion, texto, estado) VALUES (?,?, 'INFORMACION', ?, 'Pendiente')",
      [inc.id, yo, texto]
    );
    await db.query('UPDATE incidencias SET actualizada = NOW() WHERE id = ?', [inc.id]);
    return { accion: 'INFORMACION', texto };
  })
));

// Rebotar a otro usuario (solo el responsable)
api.post('/incidencias/:id/rebotar', autenticado, envolver((req, res) =>
  accion(req, res, 'rebotar', async (db, inc, yo) => {
    const destino = limpio(req.body.destino).toLowerCase();
    const texto = limpio(req.body.texto).slice(0, MAX_TEXTO) || null;
    if (!destino) throw new ErrorApp(400, 'Selecciona a quién quieres rebotar la incidencia.');
    if (destino === inc.responsable) throw new ErrorApp(400, 'La incidencia ya está asignada a ese usuario.');
    const [u] = await db.query('SELECT correo, nombre FROM usuarios WHERE correo = ?', [destino]);
    if (!u[0]) throw new ErrorApp(400, 'El usuario de destino no existe.');
    await db.query('UPDATE incidencias SET responsable = ?, actualizada = NOW() WHERE id = ?', [destino, inc.id]);
    await db.query(
      "INSERT INTO seguimiento (incidencia_id, usuario, accion, texto, destino, estado) VALUES (?,?, 'REBOTADA', ?, ?, 'Pendiente')",
      [inc.id, yo, texto, destino]
    );
    return { accion: 'REBOTADA', texto, destinoNombre: u[0].nombre };
  })
));

// Cerrar (propietario o responsable): texto obligatorio + Resuelta / No resuelta
api.post('/incidencias/:id/cerrar', autenticado, envolver((req, res) =>
  accion(req, res, 'cerrar', async (db, inc, yo) => {
    const estado = limpio(req.body.estado);
    if (!ESTADOS_CIERRE.includes(estado)) throw new ErrorApp(400, 'Indica si la incidencia queda Resuelta o No resuelta.');
    const texto = textoObligatorio(req.body.texto, 'un texto con la información del cierre');
    await db.query(
      'UPDATE incidencias SET estado = ?, texto_cierre = ?, cerrada_por = ?, cerrada = NOW(), actualizada = NOW() WHERE id = ?',
      [estado, texto, yo, inc.id]
    );
    await db.query(
      "INSERT INTO seguimiento (incidencia_id, usuario, accion, texto, estado) VALUES (?,?, 'CERRADA', ?, ?)",
      [inc.id, yo, texto, estado]
    );
    return { accion: 'CERRADA', texto };
  })
));

api.use((req, res) => res.status(404).json({ error: 'Recurso no encontrado.' }));

app.use('/api', api);

// ---------- estáticos ----------
app.use(
  '/fuentes',
  express.static(path.join(path.dirname(require.resolve('@fontsource/poppins/package.json')), 'files'), {
    maxAge: '30d',
    immutable: true,
  })
);
app.use(express.static(path.join(__dirname, '..', 'public')));

// ---------- errores ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof ErrorApp) return res.status(err.estado).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Petición no válida.' });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

esperarBD()
  .then(() => app.listen(PUERTO, () => console.log(`Incidencias escuchando en el puerto ${PUERTO}`)))
  .catch((e) => {
    console.error('No se pudo conectar con la base de datos:', e.message);
    process.exit(1);
  });
