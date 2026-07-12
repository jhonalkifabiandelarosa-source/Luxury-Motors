/* ==========================================================================
   LUXURY MOTORS ELITE — APP LOGIC
   ========================================================================== */

let CATALOGO = { vehiculos: [], motos: [] };
let CARRITO = [];
let ITEM_ALQUILER_ACTUAL = null; // vehicle object currently open in the rent modal
let CLIENTE_ACTUAL = null;       // nombre del cliente, se pide una sola vez
let rentModal, cartModal;
let audioCtx = null;
const LOGO_URL_ACTUAL = 'assets/logo_pagina.png';

document.addEventListener('DOMContentLoaded', () => {
  rentModal = new bootstrap.Modal(document.getElementById('rentModal'));
  cartModal = new bootstrap.Modal(document.getElementById('cartModal'));

  cargarCatalogo();

  document.getElementById('searchInput').addEventListener('input', (e) => {
    filtrarYRenderizar(e.target.value.trim().toLowerCase());
  });

  document.getElementById('rentModalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    confirmarAlquiler();
  });

  document.querySelectorAll('input[name="modalidadAlquiler"]').forEach(r => {
    r.addEventListener('change', recalcularSubtotalAlquiler);
  });
  document.getElementById('cantidadAlquiler').addEventListener('input', recalcularSubtotalAlquiler);

  document.getElementById('btnGenerarPdf').addEventListener('click', generarDocumentoPDF);

  const btnCambiarCliente = document.getElementById('btnCambiarCliente');
  if (btnCambiarCliente) {
    btnCambiarCliente.addEventListener('click', () => {
      CLIENTE_ACTUAL = null;
      pedirNombreCliente().then(() => renderizarCarrito());
    });
  }

  configurarScrollReveal();
});

/* ----------------------------- DATA LOADING -----------------------------
   Los datos vienen incrustados en catalogo-datos.js (CATALOGO_DATA), sin
   fetch(). Esto evita cualquier error de CORS o de "file://" al abrir
   index.html directamente con doble clic.
   ---------------------------------------------------------------------- */

async function cargarCatalogo() {
  try {
    if (typeof CATALOGO_DATA === 'undefined') {
      throw new Error('catalogo-datos.js no está cargado.');
    }
    CATALOGO = CATALOGO_DATA;
    renderizarLista(CATALOGO.vehiculos, 'gridVehiculos');
    renderizarLista(CATALOGO.motos, 'gridMotos');
    document.getElementById('countVehiculos').textContent = CATALOGO.vehiculos.length;
    document.getElementById('countMotos').textContent = CATALOGO.motos.length;
  } catch (err) {
    console.error(err);
    Swal.fire({
      icon: 'error',
      title: 'Error al cargar el catálogo',
      text: 'Verifica que el archivo catalogo-datos.js esté incluido antes de script.js en index.html.',
      background: '#16191d',
      color: '#f5f3ee',
      confirmButtonColor: '#c9a961'
    });
  }
}

function filtrarYRenderizar(texto) {
  const filtrar = (arr) => arr.filter(v => {
    const bolsa = `${v.marca} ${v.modelo} ${v.categoria} ${v.tipo}`.toLowerCase();
    return bolsa.includes(texto);
  });
  renderizarLista(filtrar(CATALOGO.vehiculos), 'gridVehiculos');
  renderizarLista(filtrar(CATALOGO.motos), 'gridMotos');
}

/* ------------------------------ RENDERING -------------------------------- */

function formatoMoneda(valor) {
  return '$' + Number(valor).toLocaleString('en-US', { minimumFractionDigits: 0 });
}

function renderizarLista(lista, contenedorId) {
  const cont = document.getElementById(contenedorId);
  if (!lista || lista.length === 0) {
    cont.innerHTML = `
      <div class="col-12">
        <div class="empty-cart">
          <i class="fa-solid fa-magnifying-glass"></i>
          Ningún resultado coincide con tu búsqueda.
        </div>
      </div>`;
    return;
  }

  cont.innerHTML = lista.map(v => tarjetaHTML(v)).join('');
  configurarScrollReveal();
}

function tarjetaHTML(v) {
  const puertas = v.numeroPuertas > 0
    ? `<span><i class="fa-solid fa-door-open"></i>${v.numeroPuertas} puertas</span>`
    : `<span><i class="fa-solid fa-motorcycle"></i>Sin puertas</span>`;

  return `
  <div class="col-12 col-sm-6 col-lg-4 reveal-on-scroll">
    <div class="vehicle-card">
      <div class="img-wrap">
        <img src="${v.imagen}" alt="${v.marca} ${v.modelo}" loading="lazy">
        ${v.oferta_alquiler ? `<span class="offer-badge"><i class="fa-solid fa-tag"></i> Oferta</span>` : ''}
        <span class="plate-code">${v.codigo}</span>
      </div>
      <div class="card-head">
        <img src="${v.logo}" alt="Logo ${v.marca}" class="logo-mini">
        <div>
          <span class="marca">${v.marca}</span>
          <div class="modelo">${v.modelo}</div>
        </div>
      </div>
      <div class="card-body-custom">
        <p class="caracteristicas">${v.caracteristicas}</p>
        <div class="spec-row">
          ${puertas}
          <span><i class="fa-solid fa-gauge-high"></i>${v.motor}</span>
          <span><i class="fa-solid fa-gas-pump"></i>${v.combustible}</span>
          <span><i class="fa-solid fa-tags"></i>${v.categoria}</span>
        </div>
        <ul class="price-list">
          <li class="venta"><span>Precio de venta</span><span class="amount">${formatoMoneda(v.precio_venta)}</span></li>
          <li><span>Alquiler / día</span><span class="amount">${formatoMoneda(v.precio_alquiler_dia)}</span></li>
          <li><span>Alquiler / hora</span><span class="amount">${formatoMoneda(v.precio_alquiler_hora)}</span></li>
        </ul>
        <div class="card-actions">
          <button class="btn btn-luxury btn-rent" onclick="abrirModalAlquiler(${v.codigo})">
            <i class="fa-solid fa-key"></i> Alquilar
          </button>
          <button class="btn btn-luxury btn-buy" onclick="comprarVehiculo(${v.codigo})">
            <i class="fa-solid fa-circle-check"></i> Comprar
          </button>
        </div>
        <div class="stock-tag"><i class="fa-solid fa-warehouse"></i>${v.existencia} unidades disponibles</div>
      </div>
    </div>
  </div>`;
}

function buscarPorCodigo(codigo) {
  return [...CATALOGO.vehiculos, ...CATALOGO.motos].find(v => v.codigo === codigo);
}

/* --------------------------- SCROLL REVEAL ---------------------------
   Al desplazarse hacia abajo o arriba, las tarjetas de vehículos "entran
   en escena" con un leve desplazamiento y giro, dando sensación de
   movimiento (efecto solicitado: "que se muevan los carros").
   ---------------------------------------------------------------------- */

let observadorScroll = null;

function configurarScrollReveal() {
  if (!('IntersectionObserver' in window)) return;

  if (observadorScroll) observadorScroll.disconnect();

  observadorScroll = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
      } else {
        entry.target.classList.remove('is-visible');
      }
    });
  }, { threshold: 0.15 });

  document.querySelectorAll('.reveal-on-scroll').forEach(el => observadorScroll.observe(el));
}

/* ------------------------------ SONIDOS ---------------------------------
   Se sintetiza con la Web Audio API (no requiere archivos .mp3 externos).
   ---------------------------------------------------------------------- */

function obtenerAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function reproducirSonidoCompra() {
  try {
    const ctx = obtenerAudioCtx();
    const ahora = ctx.currentTime;

    const notas = [880, 1318.5]; // "cha-ching" de dos tonos ascendentes
    notas.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ahora + i * 0.09);
      gain.gain.setValueAtTime(0.0001, ahora + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.22, ahora + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ahora + i * 0.09 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ahora + i * 0.09);
      osc.stop(ahora + i * 0.09 + 0.3);
    });
  } catch (err) {
    console.warn('No se pudo reproducir el sonido de compra:', err);
  }
}

/* ---------------------------- CLIENTE ------------------------------------
   Se solicita el nombre del cliente una sola vez por sesión y se muestra
   junto al modelo del vehículo en el carrito y en la factura/contrato PDF.
   ---------------------------------------------------------------------- */

function pedirNombreCliente() {
  if (CLIENTE_ACTUAL) return Promise.resolve(CLIENTE_ACTUAL);

  return Swal.fire({
    title: 'Datos del cliente',
    input: 'text',
    inputLabel: '¿A nombre de quién se registra la compra/alquiler?',
    inputPlaceholder: 'Nombre completo del cliente',
    background: '#16191d',
    color: '#f5f3ee',
    confirmButtonColor: '#c9a961',
    confirmButtonText: 'Continuar',
    allowOutsideClick: false,
    inputValidator: (value) => {
      if (!value || !value.trim()) return 'Debes escribir un nombre para continuar.';
    }
  }).then(result => {
    if (result.isConfirmed) {
      CLIENTE_ACTUAL = result.value.trim();
      return CLIENTE_ACTUAL;
    }
    return null;
  });
}

/* -------------------------------- CARRITO -------------------------------- */

function actualizarBadgeCarrito() {
  const badge = document.getElementById('cartBadge');
  badge.textContent = CARRITO.length;
  badge.style.display = CARRITO.length > 0 ? 'flex' : 'none';
}

async function comprarVehiculo(codigo) {
  const v = buscarPorCodigo(codigo);
  if (!v) return;

  const cliente = await pedirNombreCliente();
  if (!cliente) return; // el usuario canceló

  CARRITO.push({
    tipo: 'venta',
    codigo: v.codigo,
    marca: v.marca,
    modelo: v.modelo,
    imagen: v.imagen,
    cliente: cliente,
    detalle: 'Compra directa',
    subtotal: v.precio_venta
  });

  actualizarBadgeCarrito();
  reproducirSonidoCompra();

  Swal.fire({
    icon: 'success',
    title: 'Añadido al carrito',
    text: `${v.marca} ${v.modelo} se agregó como compra a nombre de ${cliente}.`,
    background: '#16191d',
    color: '#f5f3ee',
    confirmButtonColor: '#c9a961',
    timer: 2000,
    showConfirmButton: false
  });
}

async function abrirModalAlquiler(codigo) {
  const v = buscarPorCodigo(codigo);
  if (!v) return;

  const cliente = await pedirNombreCliente();
  if (!cliente) return;

  ITEM_ALQUILER_ACTUAL = v;

  document.getElementById('rentModalTitle').textContent = `Alquilar ${v.marca} ${v.modelo}`;
  document.getElementById('rentModalImg').src = v.imagen;
  document.getElementById('rentModalOferta').textContent = v.oferta_alquiler || 'Sin ofertas activas para este vehículo.';
  document.getElementById('rentModalCliente').textContent = cliente;
  document.getElementById('cantidadAlquiler').value = 1;
  document.getElementById('modHora').checked = true;

  recalcularSubtotalAlquiler();
  rentModal.show();
}

function recalcularSubtotalAlquiler() {
  if (!ITEM_ALQUILER_ACTUAL) return;
  const modalidad = document.querySelector('input[name="modalidadAlquiler"]:checked').value;
  const cantidad = Math.max(1, parseInt(document.getElementById('cantidadAlquiler').value) || 1);
  const precioUnit = modalidad === 'hora'
    ? ITEM_ALQUILER_ACTUAL.precio_alquiler_hora
    : ITEM_ALQUILER_ACTUAL.precio_alquiler_dia;

  const subtotal = precioUnit * cantidad;
  document.getElementById('subtotalAlquiler').textContent = formatoMoneda(subtotal);
  document.getElementById('unidadAlquilerLabel').textContent = modalidad === 'hora' ? 'hora(s)' : 'día(s)';
}

function confirmarAlquiler() {
  if (!ITEM_ALQUILER_ACTUAL || !CLIENTE_ACTUAL) return;
  const modalidad = document.querySelector('input[name="modalidadAlquiler"]:checked').value;
  const cantidad = Math.max(1, parseInt(document.getElementById('cantidadAlquiler').value) || 1);
  const precioUnit = modalidad === 'hora'
    ? ITEM_ALQUILER_ACTUAL.precio_alquiler_hora
    : ITEM_ALQUILER_ACTUAL.precio_alquiler_dia;
  const subtotal = precioUnit * cantidad;

  CARRITO.push({
    tipo: 'alquiler',
    codigo: ITEM_ALQUILER_ACTUAL.codigo,
    marca: ITEM_ALQUILER_ACTUAL.marca,
    modelo: ITEM_ALQUILER_ACTUAL.modelo,
    imagen: ITEM_ALQUILER_ACTUAL.imagen,
    cliente: CLIENTE_ACTUAL,
    modalidad: modalidad,
    cantidad: cantidad,
    precioUnit: precioUnit,
    detalle: `Alquiler por ${cantidad} ${modalidad === 'hora' ? 'hora(s)' : 'día(s)'}`,
    subtotal: subtotal
  });

  actualizarBadgeCarrito();
  rentModal.hide();
  reproducirSonidoCompra();

  Swal.fire({
    icon: 'success',
    title: 'Alquiler agregado',
    text: `${ITEM_ALQUILER_ACTUAL.marca} ${ITEM_ALQUILER_ACTUAL.modelo} se agregó al carrito a nombre de ${CLIENTE_ACTUAL}.`,
    background: '#16191d',
    color: '#f5f3ee',
    confirmButtonColor: '#c9a961',
    timer: 2000,
    showConfirmButton: false
  });
}

function abrirCarrito() {
  renderizarCarrito();
  cartModal.show();
}

function renderizarCarrito() {
  const cont = document.getElementById('cartItemsContainer');
  const totalBox = document.getElementById('cartTotalBox');
  const clienteBar = document.getElementById('cartClienteBar');

  if (CLIENTE_ACTUAL && clienteBar) {
    clienteBar.style.display = 'flex';
    clienteBar.querySelector('.nombre').textContent = CLIENTE_ACTUAL;
  } else if (clienteBar) {
    clienteBar.style.display = 'none';
  }

  if (CARRITO.length === 0) {
    cont.innerHTML = `
      <div class="empty-cart">
        <i class="fa-solid fa-cart-shopping"></i>
        Tu carrito está vacío. Explora el catálogo y añade una compra o un alquiler.
      </div>`;
    totalBox.style.display = 'none';
    return;
  }

  cont.innerHTML = CARRITO.map((item, idx) => `
    <div class="cart-item-row">
      <img src="${item.imagen}" alt="${item.marca} ${item.modelo}">
      <div>
        <div class="name">${item.marca} ${item.modelo}
          <span class="cart-tag ${item.tipo}">${item.tipo === 'venta' ? 'Venta' : 'Alquiler'}</span>
        </div>
        <div class="meta">${item.detalle} · Cliente: ${item.cliente || 'N/D'}</div>
      </div>
      <div class="sub">${formatoMoneda(item.subtotal)}</div>
      <button class="btn btn-sm btn-outline-light border-0" title="Quitar" onclick="quitarDelCarrito(${idx})">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
  `).join('');

  const total = CARRITO.reduce((acc, i) => acc + i.subtotal, 0);
  totalBox.style.display = 'flex';
  totalBox.querySelector('.num').textContent = formatoMoneda(total);
}

function quitarDelCarrito(idx) {
  CARRITO.splice(idx, 1);
  actualizarBadgeCarrito();
  renderizarCarrito();
}

/* --------------------------- PDF GENERATION ------------------------------
   Regla maestra: nunca se usa un div oculto en el HTML. Todo el documento
   se construye como String Literal en JavaScript y se inyecta directamente
   a html2pdf().from(htmlString).
   ---------------------------------------------------------------------- */

function generarDocumentoPDF() {
  if (CARRITO.length === 0) {
    Swal.fire({
      icon: 'warning',
      title: 'Carrito vacío',
      text: 'Agrega al menos una compra o un alquiler antes de generar el documento.',
      background: '#16191d',
      color: '#f5f3ee',
      confirmButtonColor: '#c9a961'
    });
    return;
  }

  const hayVenta = CARRITO.some(i => i.tipo === 'venta');
  const hayAlquiler = CARRITO.some(i => i.tipo === 'alquiler');

  let titulo = 'FACTURA DE VENTA';
  if (hayVenta && hayAlquiler) titulo = 'FACTURA DE VENTA Y CONTRATO DE ALQUILER';
  else if (!hayVenta && hayAlquiler) titulo = 'CONTRATO DE ALQUILER Y ACUERDO DE RESPONSABILIDAD';

  const incluirClausulasYFirmas = hayAlquiler; // alquiler puro o mixto

  const fecha = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
  const numeroDocumento = 'LME-' + Date.now().toString().slice(-8);
  const nombreClientePrincipal = CARRITO[0].cliente || 'Cliente no especificado';

  const filas = CARRITO.map(item => `
    <tr>
      <td style="padding:10px;border-bottom:1px solid #ddd;">
        <img src="${item.imagen}" style="width:80px;height:54px;object-fit:cover;border-radius:4px;border:1px solid #ccc;">
      </td>
      <td style="padding:10px;border-bottom:1px solid #ddd;">
        <strong>${item.marca} ${item.modelo}</strong><br>
        <span style="font-size:11px;color:#666;">Código ${item.codigo} · Modelo: ${item.modelo}</span>
      </td>
      <td style="padding:10px;border-bottom:1px solid #ddd;text-align:center;">
        <span style="background:${item.tipo === 'venta' ? '#f1e6c9' : '#f3dde1'};color:${item.tipo === 'venta' ? '#8a6d1d' : '#6b1e2a'};padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;">
          ${item.tipo === 'venta' ? 'VENTA' : 'ALQUILER'}
        </span>
      </td>
      <td style="padding:10px;border-bottom:1px solid #ddd;font-size:12px;color:#444;">
        ${item.detalle}<br>
        <span style="font-size:11px;color:#888;">Cliente: ${item.cliente || 'N/D'}</span>
      </td>
      <td style="padding:10px;border-bottom:1px solid #ddd;text-align:right;font-family:'Courier New',monospace;font-weight:700;">
        $${Number(item.subtotal).toLocaleString('en-US')}
      </td>
    </tr>
  `).join('');

  const total = CARRITO.reduce((acc, i) => acc + i.subtotal, 0);

  const clausulas = incluirClausulasYFirmas ? `
    <div style="margin-top:26px;padding:16px;border:1px solid #ddd;border-radius:6px;background:#fafafa;">
      <h4 style="margin:0 0 8px;color:#0b0d0f;font-size:14px;">CLÁUSULA DE RESPONSABILIDAD Y USO DEL VEHÍCULO</h4>
      <p style="font-size:11.5px;color:#444;line-height:1.6;margin:0;">
        El arrendatario declara recibir el/los vehículo(s) descritos en este documento en óptimas condiciones
        mecánicas y estéticas, comprometiéndose a devolverlo(s) en el mismo estado, salvo el desgaste normal
        por uso. El arrendatario asume responsabilidad total por infracciones de tránsito, daños, pérdida total
        o parcial, y cualquier multa generada durante el periodo de alquiler contratado. Luxury Motors Elite Corp.
        no se hace responsable por objetos personales dejados en el vehículo. El incumplimiento de las condiciones
        de uso podrá generar cargos adicionales conforme a la política interna de la empresa.
      </p>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:50px;">
      <div style="text-align:center;width:40%;">
        <div style="border-top:1px solid #333;padding-top:6px;font-size:12px;">Firma del Cliente<br>${nombreClientePrincipal}</div>
      </div>
      <div style="text-align:center;width:40%;">
        <div style="border-top:1px solid #333;padding-top:6px;font-size:12px;">Firma Autorizada — Luxury Motors Elite Corp.</div>
      </div>
    </div>
  ` : '';

  const htmlStringDefinitivo = `
    <div style="font-family:'Helvetica Neue',Arial,sans-serif;color:#1a1a1a;padding:34px;max-width:780px;margin:0 auto;">
      <div style="text-align:center;margin-bottom:18px;">
        <img src="${LOGO_URL_ACTUAL}" style="width:74px;height:74px;border-radius:50%;margin-bottom:8px;">
        <h2 style="margin:4px 0 0;font-size:20px;letter-spacing:1px;color:#0b0d0f;">LUXURY MOTORS ELITE CORP.</h2>
        <p style="margin:2px 0 0;font-size:11px;color:#888;letter-spacing:2px;text-transform:uppercase;">Vehículos de Alta Gama</p>
      </div>

      <hr style="border:none;border-top:2px solid #c9a961;margin:14px 0;">

      <div style="text-align:center;margin-bottom:10px;">
        <h3 style="margin:0;font-size:17px;letter-spacing:1px;color:#0b0d0f;">${titulo}</h3>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:12px;color:#444;margin-bottom:18px;">
        <div><strong>No. Documento:</strong> ${numeroDocumento}</div>
        <div><strong>Cliente:</strong> ${nombreClientePrincipal}</div>
        <div><strong>Fecha:</strong> ${fecha}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
        <thead>
          <tr style="background:#0b0d0f;color:#f5f3ee;">
            <th style="padding:9px 10px;text-align:left;font-size:11px;">FOTO</th>
            <th style="padding:9px 10px;text-align:left;font-size:11px;">VEHÍCULO</th>
            <th style="padding:9px 10px;text-align:center;font-size:11px;">TIPO</th>
            <th style="padding:9px 10px;text-align:left;font-size:11px;">DETALLE / CLIENTE</th>
            <th style="padding:9px 10px;text-align:right;font-size:11px;">MONTO</th>
          </tr>
        </thead>
        <tbody>
          ${filas}
        </tbody>
      </table>

      <div style="display:flex;justify-content:flex-end;margin-top:14px;">
        <div style="min-width:220px;background:#f5f3ee;border:1px solid #e0d9c4;border-radius:6px;padding:12px 16px;text-align:right;">
          <div style="font-size:11px;color:#888;text-transform:uppercase;letter-spacing:1px;">Total General</div>
          <div style="font-size:22px;font-weight:800;color:#0b0d0f;">$${Number(total).toLocaleString('en-US')}</div>
        </div>
      </div>

      ${clausulas}

      <p style="margin-top:34px;font-size:10px;color:#999;text-align:center;">
        Documento generado automáticamente por el sistema de Luxury Motors Elite Corp. — ${fecha}
      </p>
    </div>
  `;

  // Cerrar el modal del carrito antes de generar, para evitar que la UI se congele
  const instanciaModal = bootstrap.Modal.getInstance(document.getElementById('cartModal'));
  if (instanciaModal) instanciaModal.hide();
  document.querySelectorAll('div.modal-backdrop').forEach(el => el.remove());
  document.body.classList.remove('modal-open');
  document.body.style.removeProperty('overflow');
  document.body.style.removeProperty('padding-right');

  const opt = {
    margin: 0,
    filename: `${numeroDocumento}.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
    jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' }
  };

  Swal.fire({
    title: 'Generando documento…',
    html: 'Preparando tu ' + (incluirClausulasYFirmas ? 'contrato' : 'factura') + ', un momento.',
    background: '#16191d',
    color: '#f5f3ee',
    allowOutsideClick: false,
    didOpen: () => Swal.showLoading()
  });

  html2pdf().set(opt).from(htmlStringDefinitivo).save().then(() => {
    CARRITO = [];
    actualizarBadgeCarrito();
    Swal.fire({
      icon: 'success',
      title: '¡Documento generado!',
      text: `Tu ${incluirClausulasYFirmas ? 'contrato' : 'factura'} se descargó correctamente.`,
      background: '#16191d',
      color: '#f5f3ee',
      confirmButtonColor: '#c9a961'
    });
  }).catch((err) => {
    console.error(err);
    Swal.fire({
      icon: 'error',
      title: 'No se pudo generar el PDF',
      text: 'Ocurrió un error inesperado. Intenta de nuevo.',
      background: '#16191d',
      color: '#f5f3ee',
      confirmButtonColor: '#c9a961'
    });
  });
}
