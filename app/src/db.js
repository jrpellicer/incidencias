const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'incidencias',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'incidencias',
  charset: 'utf8mb4',
  dateStrings: true,          // fechas tal cual las guarda MySQL (hora local del centro)
  waitForConnections: true,
  connectionLimit: 10,
});

/** Espera a que MySQL acepte conexiones (el contenedor tarda en arrancar la primera vez). */
async function esperarBD(intentos = 60) {
  for (let i = 1; i <= intentos; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (e) {
      if (i === intentos) throw e;
      console.log(`Esperando a la base de datos (${i}/${intentos}): ${e.code || e.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/** Ejecuta fn(conn) dentro de una transacción. */
async function transaccion(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const r = await fn(conn);
    await conn.commit();
    return r;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { pool, esperarBD, transaccion };
