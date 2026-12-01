/* ==========================================================================
   AgendaWeb · Lógica de la aplicación (JavaScript puro / vanilla)
   Todos los datos viven localmente en el navegador usando localStorage.
   ========================================================================== */

(function () {
  "use strict";

  // Constantes del modelo de datos
  const CLAVE_STORAGE = "agendaweb.eventos";
  const CATEGORIAS_VALIDAS = [
    "Trabajo",
    "Personal",
    "Estudio",
    "Ocio / Deporte"
  ];
  const MAX_TITULO = 120;
  const MAX_DESCRIPCION = 500;
  const RETRASO_BUSQUEDA_MS = 300;

  // Estado en memoria de la aplicación
  const estado = {
    eventos: [],
    filtroTexto: "",
    filtroCategoria: "Todas",
    editandoId: null,
    storageDanado: false
  };

  let temporizadorBusqueda = null;
  let accionModalPendiente = null;
  let elementoFocoPrevio = null;

  // Referencias a elementos del DOM
  const dom = {
    formulario: document.getElementById("evento-form"),
    tituloFormulario: document.getElementById("titulo-formulario"),
    campoTitulo: document.getElementById("campo-titulo"),
    campoFecha: document.getElementById("campo-fecha"),
    campoHora: document.getElementById("campo-hora"),
    campoCategoria: document.getElementById("campo-categoria"),
    campoDescripcion: document.getElementById("campo-descripcion"),
    contadorTitulo: document.getElementById("contador-titulo"),
    contadorDescripcion: document.getElementById("contador-descripcion"),
    errorTitulo: document.getElementById("error-titulo"),
    errorFecha: document.getElementById("error-fecha"),
    errorHora: document.getElementById("error-hora"),
    errorCategoria: document.getElementById("error-categoria"),
    errorDescripcion: document.getElementById("error-descripcion"),
    btnGuardar: document.getElementById("btn-guardar"),
    btnCancelarEdicion: document.getElementById("btn-cancelar-edicion"),

    buscarTexto: document.getElementById("buscar-texto"),
    filtroCategoria: document.getElementById("filtro-categoria"),
    btnLimpiarFiltros: document.getElementById("btn-limpiar-filtros"),
    contadorEventos: document.getElementById("contador-eventos"),
    listaEventos: document.getElementById("lista-eventos"),
    estadoVacio: document.getElementById("estado-vacio"),
    estadoVacioTexto: document.getElementById("estado-vacio-texto"),

    btnExportar: document.getElementById("btn-exportar"),
    btnImportar: document.getElementById("btn-importar"),
    inputImportar: document.getElementById("input-importar"),

    avisoStorage: document.getElementById("aviso-storage"),
    avisoStorageDetalle: document.getElementById("aviso-storage-detalle"),
    btnRestablecerStorage: document.getElementById("btn-restablecer-storage"),

    mensajeEstado: document.getElementById("mensaje-estado"),
    mensajeEstadoTexto: document.getElementById("mensaje-estado-texto"),
    btnCerrarMensaje: document.getElementById("btn-cerrar-mensaje"),

    modal: document.getElementById("modal-confirmacion"),
    modalTitulo: document.getElementById("modal-titulo"),
    modalMensaje: document.getElementById("modal-mensaje"),
    modalBtnCancelar: document.getElementById("modal-btn-cancelar"),
    modalBtnConfirmar: document.getElementById("modal-btn-confirmar")
  };

  /* --------------------------------------------------------------------------
     1. CAPA DE PERSISTENCIA (únicas dos funciones que tocan localStorage)
     -------------------------------------------------------------------------- */

  /**
   * Lee los eventos guardados en localStorage sin borrar ni tronar si hay errores.
   * @returns {{ ok: boolean, eventos: Array<object>, motivo?: string }}
   */
  function cargarEventos() {
    try {
      const contenidoCrudo = localStorage.getItem(CLAVE_STORAGE);

      // Si todavía no existe la clave, la agenda inicia vacía sin error
      if (contenidoCrudo === null) {
        return { ok: true, eventos: [] };
      }

      const datos = JSON.parse(contenidoCrudo);

      if (!Array.isArray(datos)) {
        return {
          ok: false,
          eventos: [],
          motivo: "El valor almacenado en localStorage no es un arreglo JSON."
        };
      }

      const todosValidos = datos.every(esEventoValido);
      if (!todosValidos) {
        return {
          ok: false,
          eventos: [],
          motivo: "Uno o más eventos guardados en localStorage tienen un formato inválido."
        };
      }

      return { ok: true, eventos: datos };
    } catch (error) {
      return {
        ok: false,
        eventos: [],
        motivo: "No se pudo interpretar el JSON guardado en localStorage."
      };
    }
  }

  /**
   * Guarda el arreglo completo de eventos en localStorage como texto JSON.
   * @param {Array<object>} eventos
   * @returns {boolean}
   */
  function guardarEventos(eventos) {
    try {
      const json = JSON.stringify(eventos);
      localStorage.setItem(CLAVE_STORAGE, json);
      return true;
    } catch (error) {
      mostrarMensajeEstado(
        "No se pudieron guardar los cambios en el navegador (espacio insuficiente o almacenamiento bloqueado).",
        "error"
      );
      return false;
    }
  }

  /* --------------------------------------------------------------------------
     2. UTILIDADES DE VALIDACIÓN Y FORMATO
     -------------------------------------------------------------------------- */

  /** Genera un identificador único con crypto.randomUUID(). */
  function generarId() {
    return crypto.randomUUID();
  }

  /** Normaliza texto a minúsculas y sin acentos para comparar búsquedas. */
  function normalizarTexto(texto) {
    return String(texto)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  /** Verifica que la fecha tenga formato AAAA-MM-DD y sea una fecha real. */
  function esFechaValida(fecha) {
    if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return false;
    }
    const partes = fecha.split("-").map(Number);
    const anio = partes[0];
    const mes = partes[1];
    const dia = partes[2];

    const prueba = new Date(Date.UTC(anio, mes - 1, dia));
    return (
      prueba.getUTCFullYear() === anio &&
      prueba.getUTCMonth() === mes - 1 &&
      prueba.getUTCDate() === dia
    );
  }

  /** Verifica que la hora sea "" o tenga formato HH:MM válido (00:00 a 23:59). */
  function esHoraValida(hora) {
    if (hora === "") {
      return true;
    }
    return typeof hora === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);
  }

  /** Convierte AAAA-MM-DD al formato visual DD/MM/AAAA. */
  function formatearFechaMX(fechaISO) {
    const partes = fechaISO.split("-");
    return partes[2] + "/" + partes[1] + "/" + partes[0];
  }

  /** Verifica que un objeto cumpla exactamente el modelo de datos de AgendaWeb. */
  function esEventoValido(evento) {
    if (!evento || typeof evento !== "object" || Array.isArray(evento)) {
      return false;
    }

    const tieneId = typeof evento.id === "string" && evento.id.trim().length > 0;
    const tieneTitulo =
      typeof evento.titulo === "string" &&
      evento.titulo.trim().length > 0 &&
      evento.titulo.trim().length <= MAX_TITULO;
    const tieneFecha = esFechaValida(evento.fecha);
    const tieneHora = typeof evento.hora === "string" && esHoraValida(evento.hora);
    const tieneCategoria = CATEGORIAS_VALIDAS.includes(evento.categoria);
    const tieneDescripcion =
      typeof evento.descripcion === "string" &&
      evento.descripcion.length <= MAX_DESCRIPCION;
    const tieneCreadoEn =
      typeof evento.creadoEn === "string" &&
      evento.creadoEn.trim().length > 0 &&
      !Number.isNaN(Date.parse(evento.creadoEn));

    return (
      tieneId &&
      tieneTitulo &&
      tieneFecha &&
      tieneHora &&
      tieneCategoria &&
      tieneDescripcion &&
      tieneCreadoEn
    );
  }

  /** Valida los campos del formulario y regresa errores por campo. */
  function validarFormulario() {
    const errores = {
      titulo: "",
      fecha: "",
      hora: "",
      categoria: "",
      descripcion: ""
    };

    const titulo = dom.campoTitulo.value.trim();
    const fecha = dom.campoFecha.value.trim();
    const hora = dom.campoHora.value.trim();
    const categoria = dom.campoCategoria.value;
    const descripcion = dom.campoDescripcion.value.trim();

    if (titulo.length === 0) {
      errores.titulo = "Escribe un título para el evento.";
    } else if (titulo.length > MAX_TITULO) {
      errores.titulo = "El título no puede superar los 120 caracteres.";
    }

    if (fecha.length === 0) {
      errores.fecha = "Selecciona una fecha.";
    } else if (!esFechaValida(fecha)) {
      errores.fecha = "Ingresa una fecha válida con formato AAAA-MM-DD.";
    }

    if (!esHoraValida(hora)) {
      errores.hora = "Ingresa una hora válida con formato HH:MM.";
    }

    if (!CATEGORIAS_VALIDAS.includes(categoria)) {
      errores.categoria = "Elige una categoría de la lista.";
    }

    if (descripcion.length > MAX_DESCRIPCION) {
      errores.descripcion = "La descripción no puede superar los 500 caracteres.";
    }

    const valido = Object.values(errores).every(function (msg) {
      return msg === "";
    });

    return {
      valido: valido,
      errores: errores,
      datos: {
        titulo: titulo,
        fecha: fecha,
        hora: hora,
        categoria: categoria,
        descripcion: descripcion
      }
    };
  }

  /** Muestra u oculta los mensajes de error junto a cada campo. */
  function pintarErroresFormulario(errores) {
    const mapa = [
      { campo: dom.campoTitulo, nodoError: dom.errorTitulo, texto: errores.titulo },
      { campo: dom.campoFecha, nodoError: dom.errorFecha, texto: errores.fecha },
      { campo: dom.campoHora, nodoError: dom.errorHora, texto: errores.hora },
      { campo: dom.campoCategoria, nodoError: dom.errorCategoria, texto: errores.categoria },
      { campo: dom.campoDescripcion, nodoError: dom.errorDescripcion, texto: errores.descripcion }
    ];

    let primerCampoInvalido = null;

    mapa.forEach(function (item) {
      item.nodoError.textContent = item.texto;
      if (item.texto !== "") {
        item.campo.classList.add("control-invalido");
        item.campo.setAttribute("aria-invalid", "true");
        if (!primerCampoInvalido) {
          primerCampoInvalido = item.campo;
        }
      } else {
        item.campo.classList.remove("control-invalido");
        item.campo.removeAttribute("aria-invalid");
      }
    });

    if (primerCampoInvalido) {
      primerCampoInvalido.focus();
    }
  }

  function limpiarErroresFormulario() {
    pintarErroresFormulario({
      titulo: "",
      fecha: "",
      hora: "",
      categoria: "",
      descripcion: ""
    });
  }

  function actualizarContadoresCaracteres() {
    dom.contadorTitulo.textContent = dom.campoTitulo.value.length + " / " + MAX_TITULO;
    dom.contadorDescripcion.textContent =
      dom.campoDescripcion.value.length + " / " + MAX_DESCRIPCION;
  }

  /* --------------------------------------------------------------------------
     3. ORDENAMIENTO, FILTRADO Y RENDERIZADO SEGURO DEL TABLERO
     -------------------------------------------------------------------------- */

  /** Ordena eventos de la fecha/hora más próxima a la más lejana. */
  function ordenarEventos(lista) {
    return lista.slice().sort(function (a, b) {
      const compFecha = a.fecha.localeCompare(b.fecha);
      if (compFecha !== 0) {
        return compFecha;
      }

      // Los eventos con hora específica aparecen antes que los que no tienen hora
      const horaA = a.hora || "99:99";
      const horaB = b.hora || "99:99";
      const compHora = horaA.localeCompare(horaB);
      if (compHora !== 0) {
        return compHora;
      }

      return a.creadoEn.localeCompare(b.creadoEn);
    });
  }

  /** Filtra eventos por categoría y texto normalizado (título o descripción). */
  function obtenerEventosFiltrados() {
    const textoBuscado = normalizarTexto(estado.filtroTexto.trim());
    const categoriaBuscada = estado.filtroCategoria;

    const filtrados = estado.eventos.filter(function (evento) {
      const coincideCategoria =
        categoriaBuscada === "Todas" || evento.categoria === categoriaBuscada;

      if (!coincideCategoria) {
        return false;
      }

      if (textoBuscado === "") {
        return true;
      }

      const tituloNorm = normalizarTexto(evento.titulo);
      const descripcionNorm = normalizarTexto(evento.descripcion);
      return (
        tituloNorm.includes(textoBuscado) ||
        descripcionNorm.includes(textoBuscado)
      );
    });

    return ordenarEventos(filtrados);
  }

  /** Actualiza el contador con singular/plural y contexto de búsqueda. */
  function actualizarContadorEventos(total, visibles, hayFiltroActivo) {
    if (hayFiltroActivo) {
      const etiqueta = visibles === 1 ? "evento encontrado" : "eventos encontrados";
      dom.contadorEventos.textContent = visibles + " " + etiqueta;
    } else {
      const etiqueta = total === 1 ? "evento registrado" : "eventos registrados";
      dom.contadorEventos.textContent = total + " " + etiqueta;
    }
  }

  /**
   * Construye una tarjeta DOM para un evento usando únicamente createElement y textContent.
   * Nunca se usa innerHTML para evitar vulnerabilidades XSS.
   */
  function crearTarjetaEvento(evento) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta-evento";
    tarjeta.dataset.id = evento.id;

    // Fila de metadatos: categoría · fecha · hora
    const metadatos = document.createElement("div");
    metadatos.className = "tarjeta-metadatos";

    const spanCategoria = document.createElement("span");
    spanCategoria.className = "tarjeta-categoria";
    spanCategoria.dataset.categoria = evento.categoria;
    spanCategoria.textContent = evento.categoria;

    const sep1 = document.createElement("span");
    sep1.className = "tarjeta-separador";
    sep1.setAttribute("aria-hidden", "true");
    sep1.textContent = "·";

    const spanFecha = document.createElement("span");
    spanFecha.textContent = formatearFechaMX(evento.fecha);

    const sep2 = document.createElement("span");
    sep2.className = "tarjeta-separador";
    sep2.setAttribute("aria-hidden", "true");
    sep2.textContent = "·";

    const spanHora = document.createElement("span");
    spanHora.textContent = evento.hora !== "" ? evento.hora : "Sin hora";

    metadatos.append(spanCategoria, sep1, spanFecha, sep2, spanHora);

    // Título (textContent garantiza que <b>hola</b> se muestre literal)
    const titulo = document.createElement("h3");
    titulo.className = "tarjeta-titulo";
    titulo.textContent = evento.titulo;

    tarjeta.append(metadatos, titulo);

    // Descripción opcional
    if (evento.descripcion !== "") {
      const descripcion = document.createElement("p");
      descripcion.className = "tarjeta-descripcion";
      descripcion.textContent = evento.descripcion;
      tarjeta.appendChild(descripcion);
    }

    // Botones de acción: Editar y Borrar
    const acciones = document.createElement("div");
    acciones.className = "tarjeta-acciones";

    const btnEditar = document.createElement("button");
    btnEditar.type = "button";
    btnEditar.className = "boton boton-secundario boton-chico";
    btnEditar.textContent = "Editar";
    btnEditar.setAttribute("aria-label", "Editar evento: " + evento.titulo);
    btnEditar.addEventListener("click", function () {
      iniciarEdicion(evento.id);
    });

    const btnBorrar = document.createElement("button");
    btnBorrar.type = "button";
    btnBorrar.className = "boton boton-peligro-suave boton-chico";
    btnBorrar.textContent = "Borrar";
    btnBorrar.setAttribute("aria-label", "Borrar evento: " + evento.titulo);
    btnBorrar.addEventListener("click", function () {
      solicitarBorrado(evento.id);
    });

    acciones.append(btnEditar, btnBorrar);
    tarjeta.appendChild(acciones);

    return tarjeta;
  }

  /** Renderiza el tablero completo según el estado y los filtros activos. */
  function renderizarTablero() {
    const hayFiltroActivo =
      estado.filtroTexto.trim() !== "" || estado.filtroCategoria !== "Todas";
    const eventosVisibles = obtenerEventosFiltrados();

    dom.btnLimpiarFiltros.hidden = !hayFiltroActivo;
    actualizarContadorEventos(
      estado.eventos.length,
      eventosVisibles.length,
      hayFiltroActivo
    );

    if (eventosVisibles.length === 0) {
      dom.listaEventos.replaceChildren();
      dom.estadoVacio.hidden = false;
      dom.estadoVacioTexto.textContent =
        estado.eventos.length === 0
          ? "Aún no tienes eventos registrados."
          : "Sin resultados para tu búsqueda.";
      return;
    }

    dom.estadoVacio.hidden = true;
    const fragmento = document.createDocumentFragment();
    eventosVisibles.forEach(function (evento) {
      fragmento.appendChild(crearTarjetaEvento(evento));
    });
    dom.listaEventos.replaceChildren(fragmento);
  }

  /* --------------------------------------------------------------------------
     4. CREAR, EDITAR Y BORRAR EVENTOS
     -------------------------------------------------------------------------- */

  function manejarEnvioFormulario(eventoDOM) {
    eventoDOM.preventDefault();

    // Si localStorage estaba dañado, pedimos resolverlo antes de sobrescribirlo
    if (estado.storageDanado) {
      mostrarMensajeEstado(
        "Primero restablece o revisa los datos dañados en el aviso superior antes de guardar nuevos eventos.",
        "error"
      );
      dom.btnRestablecerStorage.focus();
      return;
    }

    const resultado = validarFormulario();
    if (!resultado.valido) {
      pintarErroresFormulario(resultado.errores);
      return;
    }

    limpiarErroresFormulario();

    if (estado.editandoId !== null) {
      const indice = estado.eventos.findIndex(function (ev) {
        return ev.id === estado.editandoId;
      });

      if (indice !== -1) {
        const anterior = estado.eventos[indice];
        estado.eventos[indice] = {
          id: anterior.id,
          titulo: resultado.datos.titulo,
          fecha: resultado.datos.fecha,
          hora: resultado.datos.hora,
          categoria: resultado.datos.categoria,
          descripcion: resultado.datos.descripcion,
          creadoEn: anterior.creadoEn
        };

        if (guardarEventos(estado.eventos)) {
          salirModoEdicion();
          renderizarTablero();
          mostrarMensajeEstado("Evento actualizado correctamente.", "exito");
        }
      }
      return;
    }

    const nuevoEvento = {
      id: generarId(),
      titulo: resultado.datos.titulo,
      fecha: resultado.datos.fecha,
      hora: resultado.datos.hora,
      categoria: resultado.datos.categoria,
      descripcion: resultado.datos.descripcion,
      creadoEn: new Date().toISOString()
    };

    estado.eventos.push(nuevoEvento);
    if (guardarEventos(estado.eventos)) {
      dom.formulario.reset();
      actualizarContadoresCaracteres();
      renderizarTablero();
      mostrarMensajeEstado("Evento guardado.", "exito");
    }
  }

  function iniciarEdicion(id) {
    const evento = estado.eventos.find(function (ev) {
      return ev.id === id;
    });
    if (!evento) {
      return;
    }

    estado.editandoId = evento.id;
    limpiarErroresFormulario();

    dom.campoTitulo.value = evento.titulo;
    dom.campoFecha.value = evento.fecha;
    dom.campoHora.value = evento.hora;
    dom.campoCategoria.value = evento.categoria;
    dom.campoDescripcion.value = evento.descripcion;
    actualizarContadoresCaracteres();

    dom.tituloFormulario.textContent = "Editar evento";
    dom.btnGuardar.textContent = "Guardar cambios";
    dom.btnCancelarEdicion.hidden = false;

    dom.campoTitulo.scrollIntoView({ behavior: "smooth", block: "center" });
    dom.campoTitulo.focus();
  }

  function salirModoEdicion() {
    estado.editandoId = null;
    dom.formulario.reset();
    limpiarErroresFormulario();
    actualizarContadoresCaracteres();

    dom.tituloFormulario.textContent = "Nuevo evento";
    dom.btnGuardar.textContent = "Guardar evento";
    dom.btnCancelarEdicion.hidden = true;
  }

  function solicitarBorrado(id) {
    const evento = estado.eventos.find(function (ev) {
      return ev.id === id;
    });
    if (!evento) {
      return;
    }

    abrirModalConfirmacion({
      titulo: "Borrar evento",
      mensaje:
        '¿Seguro que deseas borrar el evento "' +
        evento.titulo +
        '"? Esta acción no se puede deshacer.',
      textoConfirmar: "Sí, borrar",
      alConfirmar: function () {
        estado.eventos = estado.eventos.filter(function (ev) {
          return ev.id !== id;
        });

        if (guardarEventos(estado.eventos)) {
          if (estado.editandoId === id) {
            salirModoEdicion();
          }
          renderizarTablero();
          mostrarMensajeEstado("Evento borrado.", "exito");
        }
      }
    });
  }

  /* --------------------------------------------------------------------------
     5. EXPORTAR E IMPORTAR JSON
     -------------------------------------------------------------------------- */

  function exportarJSON() {
    const contenido = JSON.stringify(estado.eventos, null, 2);
    const archivoBlob = new Blob([contenido], { type: "application/json;charset=utf-8" });
    const urlTemporal = URL.createObjectURL(archivoBlob);

    const enlace = document.createElement("a");
    enlace.href = urlTemporal;
    enlace.download = "agendaweb-eventos.json";
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);

    URL.revokeObjectURL(urlTemporal);
    mostrarMensajeEstado("Archivo agendaweb-eventos.json descargado.", "exito");
  }

  function manejarArchivoImportado(eventoCambio) {
    const archivo = eventoCambio.target.files && eventoCambio.target.files[0];
    // Reiniciamos el input para permitir volver a elegir el mismo archivo
    eventoCambio.target.value = "";

    if (!archivo) {
      return;
    }

    const lector = new FileReader();
    lector.onload = function () {
      let datos;
      try {
        datos = JSON.parse(String(lector.result));
      } catch (error) {
        mostrarMensajeEstado(
          "El archivo seleccionado no es un JSON válido. Tus eventos actuales no cambiaron.",
          "error"
        );
        return;
      }

      if (!Array.isArray(datos)) {
        mostrarMensajeEstado(
          "El archivo JSON debe contener un arreglo de eventos. Tus eventos actuales no cambiaron.",
          "error"
        );
        return;
      }

      const indiceInvalido = datos.findIndex(function (item) {
        return !esEventoValido(item);
      });

      if (indiceInvalido !== -1) {
        mostrarMensajeEstado(
          "El evento en la posición " +
            (indiceInvalido + 1) +
            " no cumple con el modelo de datos de AgendaWeb. Tus eventos actuales no cambiaron.",
          "error"
        );
        return;
      }

      const totalImportar = datos.length;
      const totalActual = estado.eventos.length;
      const textoImportar =
        totalImportar === 1 ? "1 evento" : totalImportar + " eventos";
      const textoActual =
        totalActual === 1 ? "1 evento actual" : totalActual + " eventos actuales";

      abrirModalConfirmacion({
        titulo: "Reemplazar eventos actuales",
        mensaje:
          "El archivo es válido (" +
          textoImportar +
          "). Si continúas, se REEMPLAZARÁN tus " +
          textoActual +
          ". ¿Deseas continuar?",
        textoConfirmar: "Sí, reemplazar",
        alConfirmar: function () {
          estado.eventos = datos;
          estado.storageDanado = false;
          dom.avisoStorage.hidden = true;

          if (guardarEventos(estado.eventos)) {
            salirModoEdicion();
            renderizarTablero();
            mostrarMensajeEstado(
              "Importación completada: se cargaron " + textoImportar + ".",
              "exito"
            );
          }
        }
      });
    };

    lector.onerror = function () {
      mostrarMensajeEstado(
        "No se pudo leer el archivo seleccionado. Tus eventos actuales no cambiaron.",
        "error"
      );
    };

    lector.readAsText(archivo, "UTF-8");
  }

  /* --------------------------------------------------------------------------
     6. MENSAJES DE ESTADO, AVISO DE STORAGE Y MODAL ACCESIBLE
     -------------------------------------------------------------------------- */

  function mostrarMensajeEstado(texto, tipo) {
    dom.mensajeEstadoTexto.textContent = texto;
    dom.mensajeEstado.classList.remove("es-exito", "es-error");
    dom.mensajeEstado.classList.add(tipo === "error" ? "es-error" : "es-exito");
    dom.mensajeEstado.hidden = false;
  }

  function ocultarMensajeEstado() {
    dom.mensajeEstado.hidden = true;
    dom.mensajeEstadoTexto.textContent = "";
  }

  function mostrarAvisoStorageDanado(motivo) {
    estado.storageDanado = true;
    dom.avisoStorageDetalle.textContent =
      motivo + " No se borró nada automáticamente para evitar pérdida de datos.";
    dom.avisoStorage.hidden = false;
  }

  function abrirModalConfirmacion(opciones) {
    elementoFocoPrevio = document.activeElement;
    dom.modalTitulo.textContent = opciones.titulo;
    dom.modalMensaje.textContent = opciones.mensaje;
    dom.modalBtnConfirmar.textContent = opciones.textoConfirmar || "Confirmar";
    accionModalPendiente = opciones.alConfirmar;

    dom.modal.hidden = false;
    dom.modalBtnCancelar.focus();
  }

  function cerrarModalConfirmacion() {
    dom.modal.hidden = true;
    accionModalPendiente = null;
    if (elementoFocoPrevio && typeof elementoFocoPrevio.focus === "function") {
      elementoFocoPrevio.focus();
    }
    elementoFocoPrevio = null;
  }

  /* --------------------------------------------------------------------------
     7. EVENTOS DE INTERFAZ E INICIALIZACIÓN
     -------------------------------------------------------------------------- */

  function registrarManejadores() {
    // Formulario: crear / editar y contadores en vivo
    dom.formulario.addEventListener("submit", manejarEnvioFormulario);
    dom.btnCancelarEdicion.addEventListener("click", salirModoEdicion);

    dom.campoTitulo.addEventListener("input", actualizarContadoresCaracteres);
    dom.campoDescripcion.addEventListener("input", actualizarContadoresCaracteres);

    // Buscador en vivo con debounce de 300 ms
    dom.buscarTexto.addEventListener("input", function () {
      clearTimeout(temporizadorBusqueda);
      temporizadorBusqueda = setTimeout(function () {
        estado.filtroTexto = dom.buscarTexto.value;
        renderizarTablero();
      }, RETRASO_BUSQUEDA_MS);
    });

    dom.filtroCategoria.addEventListener("change", function () {
      estado.filtroCategoria = dom.filtroCategoria.value;
      renderizarTablero();
    });

    dom.btnLimpiarFiltros.addEventListener("click", function () {
      clearTimeout(temporizadorBusqueda);
      dom.buscarTexto.value = "";
      dom.filtroCategoria.value = "Todas";
      estado.filtroTexto = "";
      estado.filtroCategoria = "Todas";
      renderizarTablero();
      dom.buscarTexto.focus();
    });

    // Exportar e Importar JSON
    dom.btnExportar.addEventListener("click", exportarJSON);
    dom.btnImportar.addEventListener("click", function () {
      dom.inputImportar.click();
    });
    dom.inputImportar.addEventListener("change", manejarArchivoImportado);

    // Restablecer almacenamiento si estaba dañado (siempre preguntando antes)
    dom.btnRestablecerStorage.addEventListener("click", function () {
      abrirModalConfirmacion({
        titulo: "Restablecer almacenamiento",
        mensaje:
          "Esto reemplazará el contenido dañado en agendaweb.eventos por una lista vacía. ¿Deseas continuar?",
        textoConfirmar: "Sí, restablecer",
        alConfirmar: function () {
          estado.eventos = [];
          if (guardarEventos(estado.eventos)) {
            estado.storageDanado = false;
            dom.avisoStorage.hidden = true;
            renderizarTablero();
            mostrarMensajeEstado("Almacenamiento restablecido correctamente.", "exito");
          }
        }
      });
    });

    // Cerrar mensaje de estado
    dom.btnCerrarMensaje.addEventListener("click", ocultarMensajeEstado);

    // Controles del modal
    dom.modalBtnCancelar.addEventListener("click", cerrarModalConfirmacion);
    dom.modalBtnConfirmar.addEventListener("click", function () {
      const callback = accionModalPendiente;
      cerrarModalConfirmacion();
      if (typeof callback === "function") {
        callback();
      }
    });

    dom.modal.addEventListener("click", function (evento) {
      if (evento.target === dom.modal) {
        cerrarModalConfirmacion();
      }
    });

    document.addEventListener("keydown", function (evento) {
      if (evento.key === "Escape" && !dom.modal.hidden) {
        cerrarModalConfirmacion();
      }
    });
  }

  function inicializar() {
    const lectura = cargarEventos();

    if (lectura.ok) {
      estado.eventos = lectura.eventos;
    } else {
      estado.eventos = [];
      mostrarAvisoStorageDanado(lectura.motivo);
    }

    actualizarContadoresCaracteres();
    registrarManejadores();
    renderizarTablero();
  }

  // Arranca cuando el DOM está listo
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", inicializar);
  } else {
    inicializar();
  }
})();
