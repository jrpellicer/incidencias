(() => {
  'use strict';

  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

  const estado = { usuario: null, esResponsable: false, catalogo: null, listas: null, incidenciaAbierta: null };

  // ---------- utilidades ----------
  async function api(ruta, opciones = {}) {
    const r = await fetch('/api' + ruta, {
      method: opciones.method || 'GET',
      headers: opciones.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opciones.body ? JSON.stringify(opciones.body) : undefined,
      credentials: 'same-origin',
    });
    let datos = null;
    try { datos = await r.json(); } catch { /* sin cuerpo */ }
    if (!r.ok) {
      const e = new Error((datos && datos.error) || 'No se ha podido completar la operación.');
      e.estado = r.status;
      throw e;
    }
    return datos;
  }

  /** Crea un elemento: el('li', {class:'x'}, 'texto', otroNodo…) — el texto nunca se interpreta como HTML */
  function el(etiqueta, attrs = {}, ...hijos) {
    const n = document.createElement(etiqueta);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const h of hijos.flat()) if (h != null && h !== false) n.append(h);
    return n;
  }

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function fecha(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(s || '');
    if (!m) return s || '';
    return `${Number(m[3])} ${MESES[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]}`;
  }

  const claseEstado = (e) => 'estado estado--' + e.toLowerCase().replace(/\s+/g, '-');
  const insignia = (e) => el('span', { class: claseEstado(e) }, e);

  let temporizadorAviso;
  function aviso(texto) {
    const a = $('#aviso');
    a.textContent = texto;
    a.hidden = false;
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => (a.hidden = true), 3500);
  }

  function mostrarError(form, texto) {
    const p = $('.error', form);
    p.textContent = texto || '';
    p.hidden = !texto;
  }

  // ---------- acceso con autocompletado ----------
  const inputCorreo = $('#correo');
  const listaSug = $('#sugerencias');
  let sugerencias = [];
  let activa = -1;
  let temporizadorSug;
  let peticion = 0;

  function resaltar(texto, q) {
    const i = texto.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0 || !q) return [texto];
    return [texto.slice(0, i), el('mark', {}, texto.slice(i, i + q.length)), texto.slice(i + q.length)];
  }

  function pintarSugerencias(q) {
    listaSug.replaceChildren(
      ...sugerencias.map((u, i) =>
        el('li', { role: 'option', id: 'sug-' + i, 'aria-selected': i === activa ? 'true' : 'false', 'data-i': i },
          el('span', { class: 'combo__correo' }, resaltar(u.correo, q)),
          el('span', { class: 'combo__nombre' }, u.nombre))
      )
    );
    const abierta = sugerencias.length > 0;
    listaSug.hidden = !abierta;
    inputCorreo.setAttribute('aria-expanded', String(abierta));
    if (activa >= 0) inputCorreo.setAttribute('aria-activedescendant', 'sug-' + activa);
    else inputCorreo.removeAttribute('aria-activedescendant');
  }

  function cerrarSugerencias() {
    sugerencias = [];
    activa = -1;
    pintarSugerencias('');
  }

  function elegir(i) {
    inputCorreo.value = sugerencias[i].correo;
    cerrarSugerencias();
    inputCorreo.focus();
  }

  inputCorreo.addEventListener('input', () => {
    mostrarError($('#form-acceso'), '');
    clearTimeout(temporizadorSug);
    const q = inputCorreo.value.trim();
    if (!q) return cerrarSugerencias();
    temporizadorSug = setTimeout(async () => {
      const n = ++peticion;
      try {
        const r = await api('/usuarios/sugerencias?q=' + encodeURIComponent(q));
        if (n !== peticion) return; // llegó una respuesta antigua
        // si lo escrito ya es exactamente el único resultado, no hace falta la lista
        sugerencias = r.length === 1 && r[0].correo === q.toLowerCase() ? [] : r;
        activa = -1;
        pintarSugerencias(q);
      } catch { cerrarSugerencias(); }
    }, 120);
  });

  inputCorreo.addEventListener('keydown', (ev) => {
    if (!sugerencias.length) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const paso = ev.key === 'ArrowDown' ? 1 : -1;
      activa = (activa + paso + sugerencias.length) % sugerencias.length;
      pintarSugerencias(inputCorreo.value.trim());
      const li = $('#sug-' + activa);
      if (li) li.scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter' && activa >= 0) {
      ev.preventDefault();
      elegir(activa);
    } else if (ev.key === 'Escape') {
      cerrarSugerencias();
    }
  });

  // mousedown: evita que el input pierda el foco; se elige en el click para que
  // el toque no "atraviese" la lista y pulse lo que hay debajo
  listaSug.addEventListener('mousedown', (ev) => ev.preventDefault());
  listaSug.addEventListener('click', (ev) => {
    const li = ev.target.closest('li');
    if (li) elegir(Number(li.dataset.i));
  });
  inputCorreo.addEventListener('blur', () => setTimeout(cerrarSugerencias, 150));

  $('#form-acceso').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const boton = $('button[type=submit]', form);
    cerrarSugerencias();
    boton.disabled = true;
    try {
      const r = await api('/sesion', { method: 'POST', body: { correo: inputCorreo.value } });
      iniciar(r);
    } catch (e) {
      mostrarError(form, e.message);
    } finally {
      boton.disabled = false;
    }
  });

  $('#boton-salir').addEventListener('click', async () => {
    await api('/sesion', { method: 'DELETE' }).catch(() => {});
    estado.usuario = null;
    estado.catalogo = null;
    history.replaceState(null, '', location.pathname);
    mostrarAcceso();
  });

  function mostrarAcceso() {
    $('#vista-app').hidden = true;
    $('#vista-acceso').hidden = false;
    inputCorreo.value = '';
    mostrarError($('#form-acceso'), '');
    inputCorreo.focus();
  }

  async function iniciar(sesion) {
    estado.usuario = sesion.usuario;
    estado.esResponsable = sesion.esResponsable;
    $('#usuario-nombre').textContent = sesion.usuario.nombre;
    $('#saludo').textContent = 'Hola, ' + sesion.usuario.nombre.split(' ')[0];
    $('#vista-acceso').hidden = true;
    $('#vista-app').hidden = false;
    await enrutar();
  }

  /** Si la sesión ha caducado, vuelve a la pantalla de acceso. */
  function controlarSesion(e) {
    if (e.estado === 401) {
      mostrarAcceso();
      return true;
    }
    return false;
  }

  // ---------- rutas ----------
  async function enrutar() {
    if (!estado.usuario) return;
    const m = /^#\/incidencia\/(\d+)$/.exec(location.hash);
    $('#vista-panel').hidden = !!m;
    $('#vista-detalle').hidden = !m;
    window.scrollTo(0, 0);
    try {
      if (m) await cargarDetalle(Number(m[1]));
      else await cargarPanel();
    } catch (e) {
      if (controlarSesion(e)) return;
      if (m) {
        $('#detalle').replaceChildren(el('p', { class: 'vacio' }, e.message));
      } else aviso(e.message);
    }
  }
  window.addEventListener('hashchange', enrutar);

  // ---------- panel ----------
  function tarjeta(inc, lista) {
    const otro = lista === 'propias'
      ? 'Responsable: ' + inc.responsable_nombre
      : 'De: ' + inc.propietario_nombre;
    return el('li', {},
      el('a', { class: 'tarjeta' + (inc.estado === 'Pendiente' ? '' : ' tarjeta--cerrada'), href: '#/incidencia/' + inc.id },
        el('div', { class: 'tarjeta__cab' },
          el('span', {}, el('span', { class: 'tarjeta__id' }, '#' + inc.id), ' · ', el('span', { class: 'tarjeta__aula' }, inc.aula_descripcion)),
          insignia(inc.estado)),
        el('div', { class: 'tarjeta__tipo' }, inc.tipo_descripcion),
        el('div', { class: 'tarjeta__desc' }, inc.descripcion),
        el('div', { class: 'tarjeta__pie' }, el('span', {}, otro), el('span', {}, fecha(inc.actualizada)))
      ));
  }

  function pintarListas() {
    const { propias, recibidas } = estado.listas;
    const soloPend = $('#solo-pendientes').checked;
    const filtra = (l) => (soloPend ? l.filter((i) => i.estado === 'Pendiente') : l);
    const vacio = (texto) => el('li', { class: 'vacio' }, texto);

    const p = filtra(propias);
    $('#lista-propias').replaceChildren(
      ...(p.length ? p.map((i) => tarjeta(i, 'propias'))
        : [vacio(soloPend && propias.length ? 'No tienes incidencias pendientes.' : 'Todavía no has grabado ninguna incidencia.')]));

    const r = filtra(recibidas);
    $('#lista-recibidas').replaceChildren(
      ...(r.length ? r.map((i) => tarjeta(i, 'recibidas'))
        : [vacio(soloPend && recibidas.length ? 'No tienes incidencias recibidas pendientes.' : 'No has recibido ninguna incidencia.')]));

    const pendientes = (l) => l.filter((i) => i.estado === 'Pendiente').length || '';
    $('#cuenta-propias').textContent = pendientes(propias);
    $('#cuenta-recibidas').textContent = pendientes(recibidas);
  }

  async function cargarPanel() {
    estado.listas = await api('/incidencias');
    estado.esResponsable = estado.listas.esResponsable;
    const doble = estado.esResponsable;
    $('#pestanas').hidden = !doble;
    $('.lista[data-lista=recibidas]').hidden = !doble;
    $('#listas').classList.toggle('listas--doble', doble);
    if (!doble) activarPestana('propias');
    pintarListas();
  }

  function activarPestana(nombre) {
    $('#listas').dataset.activa = nombre;
    $$('#pestanas button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.lista === nombre)));
  }
  $('#pestanas').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) activarPestana(b.dataset.lista);
  });
  $('#solo-pendientes').addEventListener('change', pintarListas);

  // ---------- detalle ----------
  const TEXTO_ACCION = {
    CREADA: (s) => `${s.usuario_nombre} grabó la incidencia`,
    INFORMACION: (s) => `${s.usuario_nombre} añadió información`,
    REBOTADA: (s) => `${s.usuario_nombre} la rebotó a ${s.destino_nombre}`,
    CERRADA: (s) => `${s.usuario_nombre} la cerró como ${s.estado}`,
  };

  async function cargarDetalle(id) {
    const { incidencia: inc, seguimiento, permisos } = await api('/incidencias/' + id);
    estado.incidenciaAbierta = inc;

    const dato = (titulo, valor, extra) => el('div', {}, el('dt', {}, titulo), el('dd', {}, valor, extra && el('small', {}, extra)));
    const acciones = [];
    if (permisos.informar) acciones.push(el('button', { class: 'boton boton--secundario', type: 'button', onclick: () => abrir('dlg-info') }, 'Añadir información'));
    if (permisos.rebotar) acciones.push(el('button', { class: 'boton boton--secundario', type: 'button', onclick: abrirRebotar }, 'Rebotar'));
    if (permisos.cerrar) acciones.push(el('button', { class: 'boton boton--primario', type: 'button', onclick: () => abrir('dlg-cerrar') }, 'Cerrar incidencia'));

    $('#detalle').replaceChildren(
      el('div', { class: 'ficha' },
        el('div', { class: 'ficha__cab' },
          el('h1', { class: 'ficha__titulo' }, 'Incidencia ', el('span', {}, '/'), ' #' + inc.id),
          insignia(inc.estado)),
        el('p', { class: 'ficha__desc' }, inc.descripcion),
        inc.estado !== 'Pendiente' && el('div', { class: 'cierre' + (inc.estado === 'No resuelta' ? ' cierre--no' : '') },
          el('strong', {}, `${inc.estado} · ${fecha(inc.cerrada)}`), inc.texto_cierre),
        el('dl', { class: 'datos' },
          dato('Tipo', inc.tipo_descripcion, inc.tipo_incidencia),
          dato('Aula', inc.aula_descripcion),
          dato('Grabada por', inc.propietario_nombre, inc.propietario),
          dato('Responsable', inc.responsable_nombre, inc.responsable),
          dato('Grabada', fecha(inc.creada)),
          dato('Última actividad', fecha(inc.actualizada))),
        acciones.length ? el('div', { class: 'acciones' }, acciones) : null),
      el('h2', { class: 'seccion-titulo' }, 'Seguimiento'),
      el('ol', { class: 'cronologia' },
        seguimiento.map((s) => el('li', {},
          el('div', { class: 'cronologia__cab' }, (TEXTO_ACCION[s.accion] || (() => s.accion))(s)),
          el('div', { class: 'cronologia__fecha' }, fecha(s.fecha)),
          s.texto && s.accion !== 'CREADA' ? el('div', { class: 'cronologia__texto' }, s.texto) : null)))
    );
  }

  // ---------- diálogos ----------
  function abrir(id) {
    const d = document.getElementById(id);
    const form = $('form', d);
    form.reset();
    mostrarError(form, '');
    d.showModal();
    return d;
  }
  $$('dialog [data-cerrar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  /** Conecta el envío de un diálogo con una función async; gestiona errores y el botón. */
  function alEnviar(id, fn) {
    const d = document.getElementById(id);
    const form = $('form', d);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const boton = $('button[type=submit]', form);
      boton.disabled = true;
      mostrarError(form, '');
      try {
        await fn();
        d.close();
      } catch (e) {
        if (controlarSesion(e)) d.close();
        else mostrarError(form, e.message);
      } finally {
        boton.disabled = false;
      }
    });
  }

  // Nueva incidencia
  const selTipo = $('#n-tipo');
  const selAula = $('#n-aula');

  $('#boton-nueva').addEventListener('click', async () => {
    try {
      if (!estado.catalogo) estado.catalogo = await api('/catalogo');
    } catch (e) {
      if (!controlarSesion(e)) aviso(e.message);
      return;
    }
    abrir('dlg-nueva');
    selTipo.replaceChildren(
      el('option', { value: '' }, 'Selecciona un tipo…'),
      ...estado.catalogo.tipos.map((t) => el('option', { value: t.codigo }, t.descripcion)));
    rellenarAulas();
  });

  function rellenarAulas() {
    const tipo = estado.catalogo.tipos.find((t) => t.codigo === selTipo.value);
    if (!tipo) {
      selAula.replaceChildren(el('option', { value: '' }, 'Elige antes el tipo'));
      selAula.disabled = true;
      return;
    }
    const aulas = estado.catalogo.aulas.filter((a) => tipo.tiposAula.includes(a.tipo_aula));
    const grupos = new Map();
    for (const a of aulas) {
      if (!grupos.has(a.tipo_aula_descripcion)) grupos.set(a.tipo_aula_descripcion, []);
      grupos.get(a.tipo_aula_descripcion).push(a);
    }
    const opcion = (a) => el('option', { value: a.codigo }, a.descripcion);
    selAula.replaceChildren(
      el('option', { value: '' }, 'Selecciona un aula…'),
      ...(grupos.size === 1
        ? aulas.map(opcion)
        : [...grupos].map(([nombre, lista]) => el('optgroup', { label: nombre }, lista.map(opcion)))));
    selAula.disabled = false;
  }
  selTipo.addEventListener('change', rellenarAulas);

  alEnviar('dlg-nueva', async () => {
    const r = await api('/incidencias', {
      method: 'POST',
      body: { tipo: selTipo.value, aula: selAula.value, descripcion: $('#n-desc').value },
    });
    aviso(`Incidencia #${r.id} grabada. Se ha avisado por correo.`);
    await cargarPanel();
  });

  // Acciones sobre la incidencia abierta
  async function trasAccion(r, texto) {
    aviso(texto);
    if (r.sinAcceso) location.hash = '#/';       // la he rebotado y ya no es mía
    else await cargarDetalle(estado.incidenciaAbierta.id);
  }

  alEnviar('dlg-info', async () => {
    const r = await api(`/incidencias/${estado.incidenciaAbierta.id}/informacion`, { method: 'POST', body: { texto: $('#i-texto').value } });
    await trasAccion(r, 'Información añadida.');
  });

  async function abrirRebotar() {
    try {
      if (!estado.catalogo) estado.catalogo = await api('/catalogo');
    } catch (e) {
      if (!controlarSesion(e)) aviso(e.message);
      return;
    }
    abrir('dlg-rebotar');
    $('#r-destino').replaceChildren(
      el('option', { value: '' }, 'Selecciona un usuario…'),
      ...estado.catalogo.usuarios
        .filter((u) => u.correo !== estado.incidenciaAbierta.responsable)
        .map((u) => el('option', { value: u.correo }, `${u.nombre} (${u.correo})`)));
  }

  alEnviar('dlg-rebotar', async () => {
    const r = await api(`/incidencias/${estado.incidenciaAbierta.id}/rebotar`, {
      method: 'POST',
      body: { destino: $('#r-destino').value, texto: $('#r-texto').value },
    });
    await trasAccion(r, 'Incidencia rebotada.');
  });

  alEnviar('dlg-cerrar', async () => {
    const marcado = $('input[name=c-estado]:checked');
    const r = await api(`/incidencias/${estado.incidenciaAbierta.id}/cerrar`, {
      method: 'POST',
      body: { estado: marcado ? marcado.value : '', texto: $('#c-texto').value },
    });
    await trasAccion(r, 'Incidencia cerrada.');
  });

  // ---------- arranque ----------
  api('/sesion')
    .then((s) => (s.usuario ? iniciar(s) : mostrarAcceso()))
    .catch(() => mostrarAcceso());
})();
