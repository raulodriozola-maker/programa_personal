const C = window.CONFIG, PRUEBA = !C.url || !C.anon;
// Colores: paleta índigo, siempre en modo claro (?modo=oscuro sirve solo para mirar el oscuro).
document.documentElement.dataset.tema = 'indigo';
document.documentElement.dataset.modo = new URLSearchParams(location.search).get('modo') === 'oscuro' ? 'oscuro' : 'claro';
const $ = s => document.querySelector(s);
const main = $('#main'), dlg = $('#dlg');
const PROP = { casa: 'Casa', san_luis: 'San Luis' };
// Personal = gasto sin propiedad (así se guarda: vacío).
const FILTROS = [['', 'Todas'], ['casa', 'Casa'], ['personal', 'Personal'], ['san_luis', 'San Luis']];
const esDe = g => !casa || (g.propiedad || 'personal') === casa;
const MINUTOS = Infinity; // entra solo mientras el teléfono esté desbloqueado; la clave se pide solo si se toca "Salir" o la sesión se cierra (antes eran 10 minutos)

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo' }).format(new Date());
const plata = (m, mon) => (mon === 'USD' ? 'U$S ' : '$ ') + Number(m).toLocaleString('es-UY', { maximumFractionDigits: 2 });
const dia = f => f ? f.split('-').reverse().join('/') : '';
const hace = f => { const d = Math.round((Date.parse(hoy()) - Date.parse(f)) / 864e5); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : d < 60 ? 'hace ' + d + ' días' : 'hace ' + Math.floor(d / 30.4) + ' meses'; };

// ---------- Sesión y datos ----------
let ses = null;
try { ses = JSON.parse(localStorage.getItem('ses')); } catch { /* sin sesión */ }
const guardarSes = s => { ses = s; s ? localStorage.setItem('ses', JSON.stringify(s)) : localStorage.removeItem('ses'); };
const marcarUso = () => localStorage.setItem('uso', Date.now());
const vencida = () => Date.now() - Number(localStorage.getItem('uso') || 0) > MINUTOS * 60000;

async function auth(tipo, cuerpo) {
  const r = await fetch(`${C.url}/auth/v1/token?grant_type=${tipo}`, { method: 'POST', headers: { apikey: C.anon, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const j = await r.json();
  if (!r.ok) throw new Error(tipo === 'password' ? 'Correo o clave incorrectos.' : 'La sesión venció, volvé a entrar.');
  guardarSes({ token: j.access_token, refresh: j.refresh_token, vence: Date.now() + (j.expires_in - 60) * 1000 });
}

async function rest(ruta, metodo = 'GET', cuerpo) {
  if (Date.now() > ses.vence) await auth('refresh_token', { refresh_token: ses.refresh });
  const r = await fetch(`${C.url}/rest/v1/${ruta}`, { method: metodo, headers: { apikey: C.anon, Authorization: 'Bearer ' + ses.token, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: cuerpo && JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error('No se pudo (' + r.status + '). Probá de nuevo.');
  return r.status === 204 ? [] : r.json();
}

const remoto = {
  sel: t => rest(t + '?select=*&order=creado.desc'),
  ins: async (t, f) => (await rest(t, 'POST', f))[0],
  upd: (t, id, c) => rest(`${t}?id=eq.${id}`, 'PATCH', c),
  del: (t, id) => rest(`${t}?id=eq.${id}`, 'DELETE'),
};

const mesAnterior = m => { let [a, b] = m.split('-').map(Number); b--; if (!b) { b = 12; a--; } return a + '-' + String(b).padStart(2, '0'); };
const mesSiguiente = m => { let [a, b] = m.split('-').map(Number); b++; if (b > 12) { b = 1; a++; } return a + '-' + String(b).padStart(2, '0'); };

function datosDePrueba() {
  const h = hoy(), antes = n => new Date(Date.parse(h) - n * 864e5).toISOString().slice(0, 10);
  const t = {
    personas: [{ id: 'p1', nombre: 'Juan (inventado)', no_prestar: false }, { id: 'p2', nombre: 'Pedro (inventado)', no_prestar: true, motivo: 'tardó un año en pagar' }],
    prestamos: [{ id: 'l1', persona_id: 'p1', sentido: 'me_deben', monto: 5000, moneda: 'UYU', fecha: antes(75), nota: 'para la moto' }, { id: 'l2', persona_id: 'p2', sentido: 'debo', monto: 200, moneda: 'USD', fecha: antes(10) }],
    pagos: [{ id: 'g1', prestamo_id: 'l1', monto: 1500, fecha: antes(20) }],
    gastos: [{ id: 'a1', fecha: h, monto: 350, moneda: 'UYU', categoria: 'panadería' }, { id: 'a2', fecha: h, monto: 2480, moneda: 'UYU', categoria: 'supermercado' }, { id: 'a3', fecha: h, monto: 40, moneda: 'USD', categoria: 'ferretería', propiedad: 'san_luis' }],
    recurrentes: [{ id: 'r1', categoria: 'internet', monto: 1200, moneda: 'UYU', propiedad: 'casa', dia: 1, ultimo: mesAnterior(h.slice(0, 7)) }],
    alimentos: [['milanesa de carne', '1 unidad (150 g)', 400], ['puré de papa', '1 porción (200 g)', 210], ['pan flauta', '1 flauta (250 g)', 690], ['café con leche', '1 taza (200 ml)', 100], ['manzana', '1 unidad', 80], ['asado de tira', '1 porción (250 g)', 750]].map(([nombre, porcion, kcal], i) => ({ id: 'k' + i, nombre, porcion, kcal })),
    comidas: [{ id: 'c1', fecha: h, momento: 'desayuno', comida: 'café con leche', cantidad: '1 taza', kcal: 100 }, { id: 'c2', fecha: h, momento: 'almuerzo', comida: 'milanesa de carne con puré', cantidad: '1 plato', kcal: 610 }, { id: 'c3', fecha: antes(1), momento: 'cena', comida: 'asado de tira', cantidad: '2 porciones', kcal: 1500 }, { id: 'c4', fecha: antes(1), momento: 'almuerzo', comida: 'tallarines con salsa', cantidad: '1 plato', kcal: 650, estimado: true }, ...[[2, 1850], [3, 2300], [4, 1600], [6, 2150], [7, 1900], [9, 1700], [10, 2450], [12, 1800]].map(([d, k], i) => ({ id: 'cv' + i, fecha: antes(d), momento: 'almuerzo', comida: 'comida inventada', cantidad: '1 plato', kcal: k }))],
    ajustes: [{ id: 'j1', clave: 'limite_kcal', valor: '2000' }, { id: 'jp1', clave: 'iphone_ultimo', valor: JSON.stringify(new Date().toISOString()) }, { id: 'jp2', clave: 'iphone_clave', valor: '"clavedeprueba"' },
      { id: 'jp3', clave: 'salud_actividad', valor: JSON.stringify([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(d => ({ fecha: antes(d), pasos: [6200, 8100, 4300, 9800, 7200, 5100, 11200, 6800, 3900, 8700, 7600, 10400, 5900, 4232][13 - d], activas: 250 + (d * 37) % 300, ejercicio: [12, 35, 0, 40, 22, 15, 55, 30, 5, 28, 33, 45, 20, 18][13 - d], depie: 8 + d % 5 }))) },{ id: 'j0', clave: 'ej_dias', valor: JSON.stringify([[1, 'Piernas en casa', 'piernas', 30, 5, 5], [3, 'Espalda con bandas', 'espalda', 27, 4, 5], [5, 'Piernas en casa', 'piernas', 30, 5, 5], [8, 'Brazos en el gimnasio', 'brazos', 45, 6, 6]].map(([d, titulo, musculo, minutos, hechos, total], i) => ({ rid: 'p' + i, fecha: antes(d), titulo, musculo, minutos, hechos, total, ejercicios: ['Sentadilla', 'Estocadas', 'Puente de glúteos'].slice(0, 3) }))) },
      { id: 'j2', clave: 'salud', valor: JSON.stringify({ nacimiento: '1962-05-14', altura: 176, sangre: 'O+', alergias: 'Penicilina', mutualista: 'Camedur', contacto: 'Ana – 099 123 456' }) },
      { id: 'j3', clave: 'salud_controles', valor: JSON.stringify([{ id: 'k1', fecha: hoy(), peso: 82.5, alta: 132, baja: 84, pulso: 70 }, { id: 'k2', fecha: new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), peso: 83.1 }]) },
      { id: 'j4', clave: 'salud_estudios', valor: JSON.stringify([
        { id: 'e1', nombre: 'Metabolismo lipídico (colesterol)', fecha: '2026-01-26', lugar: 'Laboratorio', valores: [['Colesterol total', 241, 'mg/dL', 0, 200], ['LDL (colesterol malo)', 179.4, 'mg/dL', 0, 100], ['HDL (colesterol bueno)', 49, 'mg/dL', 45, null], ['Triglicéridos', 63, 'mg/dL', 0, 150]] },
        { id: 'e2', nombre: 'Metabolismo lipídico (colesterol)', fecha: '2024-02-02', lugar: 'Laboratorio', valores: [['Colesterol total', 219, 'mg/dL', 0, 200], ['LDL (colesterol malo)', 143.6, 'mg/dL', 0, 100], ['HDL (colesterol bueno)', 53, 'mg/dL', 45, null], ['Triglicéridos', 112, 'mg/dL', 0, 150]] },
        { id: 'e3', nombre: 'Glicemia (azúcar)', fecha: '2026-01-26', lugar: 'Laboratorio', valores: [['Glicemia', 0.95, 'g/L', 0.65, 1]] },
        { id: 'e4', nombre: 'Ecocardiograma', fecha: '2025-12-24', lugar: 'Cardiología (inventado)', valores: [['Fracción de eyección (FEVI)', 60, '%', 52, 72], ['Tabique (TIV)', 13, 'mm', 6, 11]], informe: 'Ventrículo izquierdo de tamaño normal que bombea bien.', alertas: ['Insuficiencia aórtica moderada'] }]) },
      { id: 'j5', clave: 'salud_medicamentos', valor: JSON.stringify([{ id: 'm1', nombre: 'Losartán', dosis: '50 mg', cuando: '1 en la mañana', para: 'presión', receta: new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 10), estado: 'si' }]) },
      { id: 'jc1', clave: 'clima_campos', valor: JSON.stringify([{ id: 'cp1', nombre: 'San Luis (inventado)', lat: -34.77, lon: -55.6 }, { id: 'cp2', nombre: 'Campo del norte (inventado)', lat: -31.38, lon: -57.96 }, { id: 'cp3', nombre: 'La Chacra (inventado)', lat: null, lon: null }]) },
      { id: 'jc3', clave: 'clima_inumet', valor: JSON.stringify({ estacion: 'Atlántida', dias: Object.fromEntries([[0, 4.6, 11], [1, 0, 24], [2, 17.4, 24], [3, 2, 12], [5, 0, 24], [9, 33.2, 24], [14, 6, 24]].map(([d, mm, h]) => [antes(d), { mm, h }])) }) },
      { id: 'jc2', clave: 'clima_lluvias', valor: JSON.stringify([[0, 'cp1', 12], [2, 'cp1', 4.5], [3, 'cp2', 30], [5, 'cp1', 18], [9, 'cp1', 41, 'con granizo'], [9, 'cp2', 22], [14, 'cp1', 8], [16, 'cp2', 15], [21, 'cp1', 27], [33, 'cp1', 10], [38, 'cp2', 44], [47, 'cp1', 35], [60, 'cp1', 22], [75, 'cp2', 18], [90, 'cp1', 55], [120, 'cp1', 31], [150, 'cp1', 64], [180, 'cp2', 25], [210, 'cp1', 40], [250, 'cp1', 70], [300, 'cp1', 38], [340, 'cp1', 52]].map(([d, campo, mm, nota], i) => ({ id: 'lp' + i, campo, fecha: antes(d), mm, origen: i % 3 ? 'mano' : 'foto', ...(nota ? { nota } : {}) }))) },
      { id: 'j6', clave: 'salud_citas', valor: JSON.stringify([{ id: 'c1', especialidad: 'Cardiología – Dr. Pérez', fecha: new Date(Date.now() + 864e5).toISOString().slice(0, 10), hora: '10:30', lugar: 'Camedur sede central', nota: 'llevar análisis' }]) }],
    facturas: [{ id: 'f1', empresa: 'UTE', propiedad: 'san_luis', monto: 1890, moneda: 'UYU', vence: antes(2), pagada: false }, { id: 'f2', empresa: 'Antel', propiedad: 'casa', monto: 1450, moneda: 'UYU', vence: antes(-9), pagada: false }, { id: 'f3', empresa: 'UTE', cuenta: '0000000000', estado: 'confirmar', monto: 990, moneda: 'UYU', vence: antes(-5), pagada: false }],
  };
  let n = 0;
  return {
    sel: async x => t[x].slice(),
    ins: async (x, f) => { const fila = { id: 'n' + ++n, creado: new Date().toISOString(), ...f }; t[x].unshift(fila); return fila; },
    upd: async (x, id, c) => { Object.assign(t[x].find(f => f.id === id), c); },
    del: async (x, id) => {
      t[x] = t[x].filter(f => f.id !== id);
      if (x === 'prestamos') t.pagos = t.pagos.filter(p => p.prestamo_id !== id);
      if (x === 'personas') { const suyos = t.prestamos.filter(p => p.persona_id === id).map(p => p.id); t.prestamos = t.prestamos.filter(p => p.persona_id !== id); t.pagos = t.pagos.filter(p => !suyos.includes(p.prestamo_id)); }
    },
  };
}
const db = PRUEBA ? datosDePrueba() : remoto;

// ---------- Pantallas ----------
const PANTALLAS = { inicio: 'Asistente personal', gastos: 'Gastos', me_deben: 'Me deben', debo: 'Debo yo', facturas: 'Facturas', avisos: 'Avisos', repetidos: 'Se repiten cada mes', graficos: 'Gráficos', buscar: 'Buscar', categorias: 'Categorías', categoria: 'Categoría', dolar: 'Dólar', asistente: 'Asistente', agenda: 'Mi día', alimentacion: 'Alimentación', tabla_kcal: 'Tabla de calorías', ejercicios: 'Ejercicios', economia: 'Mi economía', ingresar: 'Ingresar gasto', salud: 'Salud', salud_controles: 'Peso y presión', salud_iphone: 'Salud del iPhone',salud_estudios: 'Estudios', salud_estudio: 'Estudio', salud_medicamentos: 'Medicamentos', salud_reservas: 'Reservas', clima: 'Clima', clima_campo: 'Campo', noticias: 'Noticias' };
const SUBPANTALLAS = ['repetidos', 'graficos', 'categorias', 'categoria', 'buscar'];
const ATRAS = tab => tab === 'categoria' ? 'categorias' : tab === 'tabla_kcal' ? 'alimentacion' : tab === 'agenda' ? 'asistente' : tab === 'salud_estudio' ? 'salud_estudios' : tab === 'clima_campo' ? 'clima' : tab.startsWith('salud_') ? 'salud' : SUBPANTALLAS.includes(tab) ? 'gastos' : ['gastos', 'me_deben', 'debo', 'facturas', 'dolar', 'ingresar'].includes(tab) ? 'economia' : 'inicio'; // cuelgan de Gastos: el "volver" va a Gastos
const deLaDireccion = () => { const h = location.hash.slice(1); return Object.hasOwn(PANTALLAS, h) && !(h === 'categoria' && !catSel) ? (h === 'salud_estudio' && !estSel ? 'salud_estudios' : h === 'clima_campo' && !campoSel ? 'clima' : h) : 'inicio'; };
let catSel = null, estSel = null, campoSel = null, tab = deLaDireccion(), mes = hoy().slice(0, 7), casa = '', D = {};
const fila = (id, izq, sub, der, extra = '', clase = '') => `<button class="fila" data-id="${esc(id)}"><span>${esc(izq)}<span class="sub">${esc(sub)}</span></span><span class="${clase}">${esc(der)}<span class="sub">${esc(extra)}</span></span></button>`;
const totales = pares => `<div class="totales">${pares.map(([t, v]) => `<div><small>${t}</small>${v}</div>`).join('')}</div>`;
const sumas = (lista, campo) => ['UYU', 'USD'].map(m => `<b>${plata(lista.filter(x => x.moneda === m).reduce((s, x) => s + Number(x[campo]), 0), m)}</b>`).join('');
const saldo = p => Number(p.monto) - D.pagos.filter(x => x.prestamo_id === p.id).reduce((s, x) => s + Number(x.monto), 0);
const montos = (lista, campo) => {
  const por = m => lista.filter(x => x.moneda === m).reduce((s, x) => s + Number(x[campo]), 0);
  const l = ['UYU', 'USD'].filter(m => por(m) > 0).map(m => `<b>${plata(por(m), m)}</b>`);
  return l.length ? l.join('') : '<b>$ 0</b>';
};
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONOS = {
  billetera: svg('<path d="M3 7a2 2 0 0 1 2-2h12v3"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r=".8"/>'),
  recibo_plata: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-7 7M9 8.5v6.5h6.5"/>'),
  paga_plata: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 15.5l7-7M9 8.5h6.5V15"/>'),
  factura: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  dolar: svg('<text x="12" y="15.5" text-anchor="middle" font-size="10" font-weight="800" font-family="system-ui,sans-serif" fill="currentColor" stroke="none">U$S</text>'),
  charla: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
  calendario: svg('<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4"/>'),
  ok: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>'),
  campana: svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  plato: svg('<circle cx="12" cy="13" r="6.500"/><circle cx="12" cy="13" r="3.500"/><path d="M3 4v5a1.500 1.500 0 0 0 1.500 1.500V20M4.500 4v4M21 4c-1.500 1-2 3-2 5h2v11"/>'),
  corazon: svg('<path d="M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.500-7 10-7 10z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>'),
  recibo_mas: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M12 8v6M9 11h6"/>'),
  pesa: svg('<path d="M6.500 6.500v11M17.500 6.500v11M3.500 9v6M20.500 9v6M6.500 12h11"/>'),
  diario: svg('<path d="M4 5h13v14a1 1 0 0 0 1 1H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 12.500h7M7 16h4"/>'),
  nube: svg('<path d="M7 15a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8a3.5 3.5 0 0 1 .5 7z"/><path d="M8.500 18l-1 2.500M12.500 18l-1 2.500M16.500 18l-1 2.500"/>'),
  duda: svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1.1.8-1.1 1.5M12 17h.01"/>'),
};
// Lo que pide atención y lo que se cargó desde la última vez que se miraron los avisos (por el bot o el Gmail).
function datosAvisos() {
  const h = hoy(), en3 = new Date(Date.parse(h) + 3 * 864e5).toISOString().slice(0, 10);
  const atender = [], novedades = [], mañana = new Date(Date.parse(h) + 864e5).toISOString().slice(0, 10);
  for (const f of D.facturas) {
    if (f.pagada || f.estado === 'descartada') continue;
    if (f.estado === 'confirmar') atender.push(['facturas', '¿Es tuya? ' + f.empresa, 'Cuenta ' + f.cuenta + ' · tocá para confirmar', plata(f.monto, f.moneda), '']);
    else if (f.vence && f.vence <= en3) atender.push(['facturas', f.empresa + (PROP[f.propiedad] ? ' · ' + PROP[f.propiedad] : ''), f.vence < h ? 'Venció el ' + dia(f.vence) : 'Vence el ' + dia(f.vence), plata(f.monto, f.moneda), f.vence < h ? 'alerta' : '']);
  }
  for (const p of D.prestamos) {
    const s = saldo(p);
    if (s > 0 && p.recordar && p.recordar <= h) atender.push([p.sentido, (p.sentido === 'me_deben' ? 'Recordatorio: ' : 'Recordatorio, debés a ') + persona(p.persona_id).nombre, hace(p.fecha), plata(s, p.moneda), 'alerta']);
  }
  // Lo que se repite y se va a cargar en los próximos días (si ya le tocó, se carga solo al abrir).
  for (const r of D.recurrentes) {
    const mesProx = (r.ultimo || '') >= h.slice(0, 7) ? mesSiguiente(h.slice(0, 7)) : h.slice(0, 7);
    const fecha = mesProx + '-' + String(r.dia).padStart(2, '0');
    if (fecha > h && fecha <= en3) atender.push(['repetidos', (fecha === mañana ? 'Mañana toca: ' : 'Se carga el ' + dia(fecha) + ': ') + r.categoria, 'Gasto que se repite cada mes' + (PROP[r.propiedad] ? ' · ' + PROP[r.propiedad] : ''), plata(r.monto, r.moneda), '']);
  }
  if (faltaPrex()) atender.push(['economia', 'Cargar Prex', 'Falta el resumen de ' + faltaPrex(), '', '']);
  const visto = Number(localStorage.getItem('avisos_visto') || 0);
  const nuevo = x => x.creado && Date.parse(x.creado) > visto;
  for (const g of D.gastos.filter(nuevo)) novedades.push(['gastos', 'Gasto nuevo · ' + g.categoria, dia(g.fecha), plata(g.monto, g.moneda), '']);
  for (const p of D.prestamos.filter(nuevo)) novedades.push([p.sentido, 'Préstamo nuevo · ' + persona(p.persona_id).nombre, dia(p.fecha), plata(p.monto, p.moneda), '']);
  for (const f of D.facturas.filter(nuevo)) novedades.push(['facturas', 'Factura nueva · ' + f.empresa, f.vence ? 'Vence el ' + dia(f.vence) : '', plata(f.monto, f.moneda), '']);
  return { atender, novedades };
}
const filaLink = ([a, izq, sub, der, clase]) => `<a class="fila" href="#${a}"><span>${esc(izq)}<span class="sub">${esc(sub)}</span></span><span class="${clase}">${esc(der)}</span></a>`;

const persona = id => D.personas.find(x => x.id === id) || { nombre: '?' };
// Lo gastado en el mes en esa categoría y moneda (de todas las casas).

// ---------- Gráficos (SVG simples, sin librerías) ----------
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const corto = v => v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' M' : v >= 1000 ? (v / 1000).toFixed(v >= 1e4 ? 0 : 1).replace('.', ',') + ' mil' : String(Math.round(v));
function graficoMeses(moneda) {
  const meses = []; let m = mes;
  for (let i = 0; i < 6; i++) { meses.unshift(m); m = mesAnterior(m); }
  const val = meses.map(x => D.gastos.filter(g => g.moneda === moneda && g.fecha.startsWith(x) && esDe(g)).reduce((s, g) => s + Number(g.monto), 0));
  const max = Math.max(...val);
  if (!max) return '';
  const W = 320, bw = 34, gap = (W - 6 * bw) / 7;
  const barras = val.map((v, i) => {
    const h = Math.max(2, v / max * 92), x = gap + i * (bw + gap), y = 112 - h;
    return `<rect class="g-barra${i === 5 ? ' sel' : ''}" x="${x}" y="${y}" width="${bw}" height="${h}" rx="5"/>` +
      (v ? `<text class="g-txt" x="${x + bw / 2}" y="${y - 5}" text-anchor="middle">${corto(v)}</text>` : '') +
      `<text class="g-mes" x="${x + bw / 2}" y="130" text-anchor="middle">${MESES[Number(meses[i].slice(5)) - 1]}</text>`;
  }).join('');
  const resumen = meses.map((x, i) => MESES[Number(x.slice(5)) - 1] + ' ' + plata(val[i], moneda)).join(', ');
  return `<div class="grafico"><small>${moneda === 'USD' ? 'Dólares' : 'Pesos'}</small><svg viewBox="0 0 ${W} 138" role="img" aria-label="Gastos de los últimos 6 meses en ${moneda === 'USD' ? 'dólares' : 'pesos'}: ${esc(resumen)}">${barras}</svg></div>`;
}
const COLORES = ['#4f46e5', '#0891b2', '#d97706', '#db2777', '#059669', '#7c3aed', '#64748b'];
function dona(entradas, moneda) {
  const lista = entradas.filter(([k]) => k.endsWith('|' + moneda)).map(([k, v]) => [k.split('|')[0], v]);
  const total = lista.reduce((s, [, v]) => s + v, 0);
  if (!total) return '';
  const top = lista.slice(0, 6), resto = lista.slice(6).reduce((s, [, v]) => s + v, 0);
  if (resto) top.push(['otras', resto]);
  const R = 40, L = 2 * Math.PI * R;
  let acum = 0;
  const trozos = top.map(([, v], i) => {
    const largo = v / total * L, c = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${COLORES[i]}" stroke-width="22" stroke-dasharray="${largo} ${L - largo}" stroke-dashoffset="${-acum}" transform="rotate(-90 60 60)"/>`;
    acum += largo; return c;
  }).join('');
  const leyenda = top.map(([c, v], i) => `<li><i style="background:${COLORES[i]}"></i><span>${esc(c)}</span><b>${Math.round(v / total * 100)}%</b></li>`).join('');
  const resumen = top.map(([c, v]) => c + ' ' + Math.round(v / total * 100) + '%').join(', ');
  return `<div class="grafico"><small>${moneda === 'USD' ? 'Dólares' : 'Pesos'}</small><div class="dona"><svg viewBox="0 0 120 120" role="img" aria-label="Reparto del mes en ${moneda === 'USD' ? 'dólares' : 'pesos'}: ${esc(resumen)}">${trozos}</svg><ul>${leyenda}</ul></div></div>`;
}

// Referencia: pesos + dólares al promedio del BROU. Solo se muestra; los gastos siguen en su moneda.
function aproximado(l) {
  const c = cambioGuardado();
  const usd = l.filter(g => g.moneda === 'USD').reduce((t, g) => t + Number(g.monto), 0);
  if (!c || !c.valor || !usd) return '';
  const uyu = l.filter(g => g.moneda === 'UYU').reduce((t, g) => t + Number(g.monto), 0);
  return `<p class="sub aprox">≈ <b>${esc(plata(Math.round(uyu + usd * c.valor), 'UYU'))}</b> en total, contando los dólares a $ ${c.valor.toLocaleString('es-UY', { maximumFractionDigits: 2 })} (${c.brou ? 'promedio BROU' : 'BCU'})</p>`;
}
const gastosDelMes = () => D.gastos.filter(g => g.fecha.startsWith(mes) && esDe(g)).sort((a, b) => b.fecha.localeCompare(a.fecha));
const nombreMes = m => MESES[Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4);
// Mes y casa: se eligen arriba y valen para Gastos, Categorías y Gráficos.
const cabecera = () => `<input type="month" id="mes" value="${mes}" aria-label="Mes"><div class="seg filtro">${FILTROS.map(([v, t]) => `<label><input type="radio" name="casa" value="${v}"${casa === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
let consulta = '';
// Busca en todos los meses por categoría, detalle, casa, monto o fecha.
function resultadosBusqueda() {
  const q = consulta.trim().toLowerCase();
  if (!q) return '<p class="vacio">Escribí para buscar en todos los gastos.</p>';
  const l = D.gastos.filter(g => [g.categoria, g.detalle, PROP[g.propiedad], String(g.monto), dia(g.fecha), g.moneda === 'USD' ? 'dólares' : 'pesos'].join(' ').toLowerCase().includes(q)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!l.length) return '<p class="vacio">No encontré gastos así.</p>';
  return `<p class="sub nota">${l.length}${l.length > 60 ? ' (muestro los 60 más nuevos)' : ''} ${l.length === 1 ? 'gasto' : 'gastos'}</p>` +
    l.slice(0, 60).map(g => fila(g.id, g.categoria, [dia(g.fecha), PROP[g.propiedad], g.detalle].filter(Boolean).join(' · '), plata(g.monto, g.moneda))).join('');
}
const VISTAS = {
  gastos() {
    const l = gastosDelMes(), tipos = new Set(l.map(g => g.categoria)).size;
    return cabecera() + totales([[casa === 'personal' ? 'Gastos personales' : casa ? 'Gastado en ' + PROP[casa] : 'Gastado en el mes', sumas(l, 'monto')]]) + aproximado(l) + cajaDebitos() +
      '<label class="foto-factura">📷 Foto de una factura (sacar o elegir)<input id="foto" type="file" accept="image/*" hidden></label>' +
      `<a class="boton-cat" href="#categorias"><b>Categorías</b><span>${tipos ? tipos + (tipos === 1 ? ' tipo de gasto' : ' tipos de gasto') + ' este mes' : 'No hay gastos este mes'}</span></a>` +
      '<div class="atajos"><a class="exportar" href="#buscar">Buscar</a><a class="exportar" href="#graficos">Gráficos</a><a class="exportar" href="#repetidos">Se repiten</a><button id="exportar" class="exportar">Excel</button></div>';
  },
  buscar() {
    return `<input type="search" id="q" value="${esc(consulta)}" placeholder="Buscar gasto: panadería, supermercado, 350…" autocomplete="off" aria-label="Buscar gasto">` +
      `<div id="resultados">${resultadosBusqueda()}</div>`;
  },
  categorias() {
    const l = gastosDelMes(), cat = {}, total = {}, mayor = {};
    for (const g of l) { const k = g.categoria + '|' + g.moneda; cat[k] = (cat[k] || 0) + Number(g.monto); total[g.moneda] = (total[g.moneda] || 0) + Number(g.monto); }
    const orden = Object.entries(cat).sort((a, b) => b[1] - a[1]);
    for (const [k, v] of orden) { const m = k.split('|')[1]; mayor[m] = Math.max(mayor[m] || 0, v); }
    return cabecera() + (orden.length ? orden.map(([k, v]) => {
      const [c, m] = k.split('|');
      return `<button class="fila cat" data-cat="${esc(k)}"><span>${esc(c)}<i class="barra"><b style="width:${Math.max(3, Math.round(v / mayor[m] * 100))}%"></b></i></span><span>${esc(plata(v, m))}</span></button>`;
    }).join('') : '<p class="vacio">No hay gastos este mes.</p>');
  },
  categoria() {
    const [c, m] = catSel.split('|');
    const l = gastosDelMes().filter(g => g.categoria === c && g.moneda === m);
    return totales([[c + ' · ' + nombreMes(mes), `<b>${plata(l.reduce((t, g) => t + Number(g.monto), 0), m)}</b>`]]) +
      (l.length ? l.map(g => fila(g.id, dia(g.fecha), [PROP[g.propiedad], g.detalle].filter(Boolean).join(' · '), plata(g.monto, g.moneda))).join('') : '<p class="vacio">No hay gastos de esta categoría este mes.</p>');
  },  graficos() {
    const l = D.gastos.filter(g => g.fecha.startsWith(mes) && esDe(g));
    const cat = {};
    for (const g of l) { const k = g.categoria + '|' + g.moneda; cat[k] = (cat[k] || 0) + Number(g.monto); }
    const orden = Object.entries(cat).sort((a, b) => b[1] - a[1]);
    const filtro = `<div class="seg filtro">${FILTROS.map(([v, t]) => `<label><input type="radio" name="casa" value="${v}"${casa === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
    const reparto = dona(orden, 'UYU') + dona(orden, 'USD'), meses = graficoMeses('UYU') + graficoMeses('USD');
    return `<input type="month" id="mes" value="${mes}" aria-label="Mes">` + filtro +
      '<h2>Reparto del mes</h2>' + (reparto || '<p class="vacio">No hay gastos este mes.</p>') +
      '<h2>Últimos 6 meses</h2>' + (meses || '<p class="vacio">Todavía no hay gastos.</p>');
  },
  repetidos() {
    return '<p class="sub nota">Se cargan solos como gasto cuando llega el día elegido, la próxima vez que abras el programa.</p>' +
      (D.recurrentes.length ? D.recurrentes.map(r => fila(r.id, r.categoria, ['Día ' + r.dia + ' de cada mes', PROP[r.propiedad], r.detalle].filter(Boolean).join(' · '), plata(r.monto, r.moneda))).join('')
        : '<p class="vacio">No hay gastos que se repitan. Tocá + para agregar uno (alquiler, cuota, suscripción…).</p>');
  },
  inicio() {
    const abiertos = s => D.prestamos.filter(p => p.sentido === s).map(p => ({ ...p, saldo: saldo(p) })).filter(p => p.saldo > 0);
    const av = datosAvisos(), hayAvisos = av.atender.length + av.novedades.length > 0;
    // Sin cifras: cada botón dice si tiene algo pendiente (rojo) o está al día (verde)
    // Una factura pone rojo recién el día que vence (o si ya venció); antes cuenta como al día
    const vencida = D.facturas.some(f => !f.pagada && f.estado !== 'descartada' && f.vence && f.vence <= hoy());
    const atrasado = vencida || av.atender.some(a => a[0] === 'me_deben' || a[0] === 'debo');
    const hora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Montevideo', hour: '2-digit', hour12: false }).format(new Date()));
    const fechaHoy = new Intl.DateTimeFormat('es-UY', { timeZone: 'America/Montevideo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    let i = 0;
    const estado = pendiente => `<span class="estado ${pendiente ? 'rojo' : 'verde'}" role="img" aria-label="${pendiente ? 'pendiente' : 'al día'}"></span>`;
    const tarjeta = (a, nombre, icono, color, pendiente) => `<a class="tarjeta" href="#${a}" style="--t:${color};--i:${i++}"><span class="icono">${ICONOS[icono]}</span><span class="nombre">${nombre}</span>${estado(pendiente)}</a>`;
    return `<section class="hero"><p class="fecha">${esc(fechaHoy)} · <span id="hora-ahora">${HORA_UY.format(new Date())}</span></p><p class="cambio" id="cambio">${cambioTexto()}</p><p class="saludo">${hora < 6 ? 'Buenas noches' : hora < 13 ? 'Buenos días' : hora < 20 ? 'Buenas tardes' : 'Buenas noches'}</p></section><div id="urgentes">${cajaUrgentes()}</div>${cajaDebitos()}<div class="tarjetas">` +
      `<a class="tarjeta ancha" href="#asistente" style="--t:var(--acento);--i:${i++}"><span class="icono">${ICONOS.charla}</span><span class="nombre">Asistente</span><span id="cuantos-mails" class="cuantos" hidden></span></a>` +
      // Mi economía junta Gastos, Me deben, Debo yo, Facturas y Dólar: se pone en rojo si algo de adentro está pendiente
      `<a class="tarjeta ancha" href="#economia" style="--t:var(--c-gastos);--i:${i++}"><span class="icono">${ICONOS.billetera}</span><span class="nombre">Mi economía</span>${estado(vencida || abiertos('me_deben').length > 0 || abiertos('debo').length > 0)}</a>` +
      `<a class="tarjeta ancha" href="#noticias" style="--t:var(--c-noticias);--i:${i++}"><span class="icono">${ICONOS.diario}</span><span class="nombre">Noticias</span></a>` +
      `<a class="tarjeta ancha" href="#avisos" style="--t:${atrasado ? 'var(--alerta)' : 'var(--ok)'};--i:${i++}"><span class="icono">${hayAvisos ? ICONOS.campana : ICONOS.ok}</span><span class="nombre">Avisos</span>${estado(atrasado)}</a>` +
      `<a class="tarjeta ancha" href="#ejercicios" style="--t:var(--c-ej);--i:${i++}"><span class="icono">${ICONOS.pesa}</span><span class="nombre">Ejercicios</span></a>` +
      `<a class="tarjeta ancha" href="#alimentacion" style="--t:var(--c-kcal);--i:${i++}"><span class="icono">${ICONOS.plato}</span><span class="nombre">Alimentación</span>${D.comidas ? estado(kcalDia(hoy()) > limiteKcal()) : ''}</a>` +
      `<a class="tarjeta ancha" href="#clima" style="--t:var(--c-clima);--i:${i++}"><span class="icono">${ICONOS.nube}</span><span class="nombre">Clima</span></a>` +
      `<a class="tarjeta ancha" href="#salud" style="--t:var(--c-salud);--i:${i++}"><span class="icono">${ICONOS.corazon}</span><span class="nombre">Salud</span>${D.ajustes ? estado(ultimosConAviso().length > 0 || itemsSalud('citas').some(x => x.fecha >= hoy() && x.fecha <= sumarDias(hoy(), 1))) : ''}</a>` +
      '</div><div id="avisos-mails" class="avisos-mails"></div>';
  },
  economia() {
    const abiertos = s => D.prestamos.filter(p => p.sentido === s && saldo(p) > 0).length > 0;
    const vencida = D.facturas.some(f => !f.pagada && f.estado !== 'descartada' && f.vence && f.vence <= hoy());
    let i = 0;
    const estado = pendiente => `<span class="estado ${pendiente ? 'rojo' : 'verde'}" role="img" aria-label="${pendiente ? 'pendiente' : 'al día'}"></span>`;
    // Tiras de colores, una abajo de la otra (como el inicio)
    const tira = (a, nombre, icono, color, pendiente) => `<a class="tarjeta ancha" href="#${a}" style="--t:${color};--i:${i++}"><span class="icono">${ICONOS[icono]}</span><span class="nombre">${nombre}</span>${pendiente === null ? '' : estado(pendiente)}</a>`;
    return `<p class="cambio economia-dolar">${cambioTexto()}</p>${faltaPrex() ? `<button class="fila aviso-prex" data-prex><span>💜 Cargar Prex<span class="sub">Falta el resumen de ${faltaPrex()}. Pasale la foto a Claude y pegá acá la lista.</span></span><span>›</span></button>` : ''}<div class="tarjetas">` +
      tira('ingresar', 'Ingresar gasto', 'recibo_mas', 'var(--c-ing)', null) +
      tira('gastos', 'Gastos', 'billetera', 'var(--c-gastos)', false) +
      tira('facturas', 'Facturas', 'factura', 'var(--c-fact)', vencida) +
      tira('me_deben', 'Me deben', 'recibo_plata', 'var(--c-me)', abiertos('me_deben')) +
      tira('debo', 'Debo yo', 'paga_plata', 'var(--c-debo)', abiertos('debo')) +
      tira('dolar', 'Dólar', 'dolar', 'var(--c-dolar)', null) + '</div>';
  },
  // Ingresar gasto: las formas de cargar uno, todas en un lugar (foto, contarle al asistente, mail y a mano).
  ingresar() {
    const pendientes = D.facturas.filter(f => f.estado === 'confirmar' || (!f.pagada && f.estado !== 'descartada')).length;
    return `<label class="forma-gasto" style="--t:var(--c-ing)"><span>📷</span><b>Foto de la factura o ticket</b><small>El asistente lee monto, comercio y fecha</small><input id="foto" type="file" accept="image/*" hidden></label>` +
      `<div class="forma-gasto" style="--t:var(--acento)"><span>💬</span><b>Contáselo al asistente</b><small>Escribilo o tocá 🎤 y decilo</small>` +
      cajaHablar('gasto', 'Ej.: gasté 350 en la panadería', 'Qué gastaste') + '</div>' +
      `<a class="forma-gasto" href="#facturas" style="--t:var(--c-fact)"><span>📧</span><b>Solas por mail</b><small>UTE, Antel, OSE… entran en Facturas; al pagarlas pasan a Gastos${pendientes ? ' · ' + pendientes + ' sin pagar' : ''}</small></a>` +
      `<button class="forma-gasto" id="gasto-mano" style="--t:var(--c-debo)"><span>✍️</span><b>Cargarlo a mano</b><small>Monto, categoría y fecha</small></button>` +
      `<button class="forma-gasto" id="gasto-lista" style="--t:var(--c-me)"><span>📋</span><b>Pegar una lista</b><small>Varios gastos juntos, como el resumen de Prex</small></button>`;
  },  avisos() {
    const { atender, novedades } = datosAvisos();
    localStorage.setItem('avisos_visto', Date.now()); // lo que se ve ahora ya no cuenta como novedad la próxima vez
    return (atender.length ? '<h2>Para atender</h2>' + atender.map(filaLink).join('') : '') + (novedades.length ? '<h2>Novedades</h2>' + novedades.map(filaLink).join('') : '') +
      (atender.length || novedades.length ? '' : '<p class="vacio">Todo al día. No hay avisos.</p>') + cajaUrgentesGuardados();
  },
  dolar: () => vistaDolar(),
  asistente: () => vistaAsistente(),
  agenda: () => vistaAgenda(),
  alimentacion: () => vistaAlimentacion(),
  tabla_kcal: () => vistaTablaKcal(),
  ejercicios: () => vistaEjercicios(),
  salud: () => vistaSalud(),
  salud_controles: () => D.ajustes ? vistaControles() : faltaBase,
  salud_iphone: () => D.ajustes ? vistaIphone() : faltaBase,
  salud_estudios: () => D.ajustes ? vistaEstudios() : faltaBase,
  salud_estudio: () => D.ajustes ? vistaEstudio() : faltaBase,
  salud_medicamentos: () => D.ajustes ? vistaMedicamentos() : faltaBase,
  salud_reservas: () => D.ajustes ? vistaReservas() : faltaBase,
  clima: () => vistaClima(),
  noticias: () => vistaNoticias(),
  clima_campo: () => D.ajustes ? vistaCampo() : faltaBase,
  me_deben: () => vistaPrestamos('me_deben'),
  debo: () => vistaPrestamos('debo'),
  facturas() {
    const orden = (a, b) => String(a.vence || '9').localeCompare(String(b.vence || '9'));
    const mias = D.facturas.filter(f => f.estado !== 'descartada' && f.estado !== 'confirmar');
    const dudosas = D.facturas.filter(f => f.estado === 'confirmar').sort(orden);
    const pend = mias.filter(f => !f.pagada).sort(orden), pagas = mias.filter(f => f.pagada).sort(orden).reverse().slice(0, 20);
    const linea = f => fila(f.id, f.empresa, PROP[f.propiedad] || (f.cuenta ? 'Cuenta ' + f.cuenta : ''), plata(f.monto, f.moneda), f.pagada ? 'pagada' : f.vence ? (f.vence < hoy() ? 'venció ' : 'vence ') + dia(f.vence) : '', f.pagada ? 'pagada' : f.vence && f.vence < hoy() ? 'alerta' : '');
    return totales([['Falta pagar', sumas(pend, 'monto')]]) +
      debitosHechos.map(t => `<p class="sub nota">✅ Marcada como pagada sola · ${esc(t)}</p>`).join('') +
      (dudosas.length ? '<h2>¿Es tuya? Tocá para confirmar</h2>' + dudosas.map(linea).join('') : '') +
      ['casa', 'san_luis', null].map(p => { const l = pend.filter(f => (f.propiedad || null) === p); return l.length ? `<h2>${PROP[p] || 'Otras'}</h2>` + l.map(f => `<div class="fila-factura">${linea(f)}<button class="ya-pague" data-ya-pague="${esc(f.id)}">Ya pagué</button></div>`).join('') : ''; }).join('') +
      (pagas.length ? `<details class="historial" data-abre="facturas-pagadas"${abiertos.has('facturas-pagadas') ? ' open' : ''}><summary>Pagadas <span>${pagas.length === 1 ? '1 factura' : pagas.length === 20 ? 'últimas 20' : pagas.length + ' facturas'}</span></summary>${pagas.map(linea).join('')}</details>` : '') + (D.facturas.length ? '' : '<p class="vacio">No hay facturas.</p>');
  },
};

// "Me deben" / "Debo yo": un renglón por persona. Al tocarlo se abre su cuenta, donde también se edita o se borra.
let verPersona = null;
const histAbierto = () => abiertos.has('historial');
const prestamosDe = (q, sentido) => D.prestamos.filter(p => p.persona_id === q.id && p.sentido === sentido).map(p => ({ ...p, saldo: saldo(p) })).sort((a, b) => a.fecha.localeCompare(b.fecha) || esInteres(a) - esInteres(b));
function cuenta(sentido, q) {
  const l = prestamosDe(q, sentido);
  const abiertos = l.filter(p => p.saldo > 0);
  const otro = D.prestamos.filter(p => p.persona_id === q.id && p.sentido !== sentido && saldo(p) > 0);
  const debo = sentido === 'debo';
  // Resumen: de lo que está abierto, cuánto era, cuánto se pagó y cuánto falta (un cuadro por moneda).
  const resumen = ['UYU', 'USD'].filter(m => abiertos.some(p => p.moneda === m)).map(m => {
    const de = abiertos.filter(p => p.moneda === m), era = de.reduce((t, p) => t + Number(p.monto), 0), falta = de.reduce((t, p) => t + p.saldo, 0);
    const interes = de.filter(esInteres).reduce((t, p) => t + Number(p.monto), 0);
    const arriba = interes ? `<p><span>Capital</span><span>${plata(era - interes, m)}</span></p><p><span>Interés</span><span>${plata(interes, m)}</span></p><p><span>Total</span><span>${plata(era, m)}</span></p>` : `<p><span>${debo ? 'Debías' : 'Debía'}</span><span>${plata(era, m)}</span></p>`;
    return `<div class="resumen">${arriba}<p><span>${debo ? 'Entregaste' : 'Entregó'}</span><span class="pagada">${plata(era - falta, m)}</span></p><p class="falta"><span>Falta</span><b>${plata(falta, m)}</b></p></div>`;
  }).join('');
  const movs = l.flatMap(p => [{ fecha: p.fecha, id: p.id, titulo: esInteres(p) ? p.nota : p.nota ? 'Préstamo · ' + p.nota : 'Préstamo', der: plata(p.monto, p.moneda), clase: '', moneda: p.moneda, suma: Number(p.monto) },
    ...D.pagos.filter(x => x.prestamo_id === p.id).map(x => ({ fecha: x.fecha, id: 'pago:' + x.id, titulo: debo ? 'Entregaste' : 'Entregó', der: '− ' + plata(x.monto, p.moneda), clase: 'pagada', moneda: p.moneda, suma: -Number(x.monto) }))])
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.titulo.startsWith('Interés') - b.titulo.startsWith('Interés'));
  // Cómo va quedando el saldo después de cada movimiento (cada moneda por su lado).
  const va = { UYU: 0, USD: 0 };
  for (const x of movs) { va[x.moneda] = Math.round((va[x.moneda] + x.suma) * 100) / 100; x.queda = plata(va[x.moneda], x.moneda); }
  return fila('volver:', '‹ Volver a la lista', '', '') + `<h2>${esc(q.nombre)}${q.no_prestar ? ' ⛔' : ''}</h2>` +
    (resumen || `<p class="vacio">${debo ? 'No le debés nada.' : 'No te debe nada.'}</p>`) +
    (abiertos.length ? `<div class="pagar"><button class="si" data-pago="todo">${debo ? 'Pagué todo' : 'Pagó todo'}</button><button data-pago="parte">Entrega</button></div><div class="pagar"><button data-pago="interes">Calcular interés</button></div>` : '') +
    (otro.length ? `<p class="sub nota">${debo ? 'Además te debe' : 'Además vos le debés'}: ${otro.map(p => plata(saldo(p), p.moneda)).join(' y ')}</p>` : '') +
    (movs.length ? `<details class="historial" data-abre="historial"${histAbierto() ? ' open' : ''}><summary>Historial <span>${movs.length === 1 ? '1 movimiento' : movs.length + ' movimientos'}</span></summary><p class="sub nota">Tocá uno para borrarlo o corregirlo.</p>` + movs.map(x => fila(x.id, x.titulo, dia(x.fecha) + ' · saldo ' + x.queda, x.der, '', x.clase)).join('') + '</details>' : '') +
    '<h2>Persona</h2>' + fila('editar:' + q.id, 'Editar o borrar', 'Cambiar el nombre o borrar a esta persona', '');
}
// Anota lo que pagó: va cubriendo los préstamos del más viejo al más nuevo.
async function repartir(abiertos, monto, fecha) {
  let resta = Math.round(monto * 100);
  for (const p of abiertos) {
    const va = Math.min(resta, Math.round(p.saldo * 100));
    if (va <= 0) continue;
    await db.ins('pagos', { prestamo_id: p.id, monto: va / 100, fecha });
    resta -= va;
  }
}
// Interés a pedido: solo calcula. Recién se suma a la cuenta si toca "Sumar a la cuenta" (entra como un movimiento más).
const esInteres = p => (p.nota || '').startsWith('Interés');
const calcInteres = (monto, pct, por, desde) => {
  const dias = Math.max(0, Math.round((Date.parse(hoy()) - Date.parse(desde)) / 864e5));
  return { dias, interes: Math.round(monto * pct / 100 * dias / (por === 'anio' ? 365 : 30) * 100) / 100 || 0 };
};
function calcularInteres(q) {
  const todos = prestamosDe(q, tab), abiertos = todos.filter(p => p.saldo > 0);
  const monedas = ['UYU', 'USD'].filter(m => abiertos.some(p => p.moneda === m));
  if (!monedas.length) return;
  // Se propone lo que falta sin contar intereses ya sumados (así no se cobra interés sobre interés),
  // y desde el último interés sumado o, si no hubo, desde el préstamo más viejo sin saldar.
  const base = m => Math.round(abiertos.filter(p => p.moneda === m && !esInteres(p)).reduce((t, p) => t + p.saldo, 0) * 100) / 100;
  const desde = m => todos.filter(p => p.moneda === m && esInteres(p)).map(p => { const h = /hasta (\d\d)\/(\d\d)\/(\d{4})/.exec(p.nota); return h ? `${h[3]}-${h[2]}-${h[1]}` : p.fecha; }).sort().pop() || abiertos.find(p => p.moneda === m).fecha;
  const POR = `<div class="seg"><label><input type="radio" name="por" value="mes" checked><span>Por mes</span></label><label><input type="radio" name="por" value="anio"><span>Por año</span></label></div>`;
  dialogo('Calcular interés · ' + q.nombre,
    (monedas.length > 1 ? MONEDA : '') + MONTO + campo('pct', 'Porcentaje (%)', 'type="number" step="0.01" min="0.01" inputmode="decimal" required') + POR +
    campo('desde', 'Desde', 'type="date" required') + '<div id="interes"></div>',
    [['Sumar a la cuenta', async f => {
      const m = f.moneda || monedas[0], { dias, interes } = calcInteres(Number(f.monto), Number(f.pct), f.por, f.desde);
      if (!(interes > 0)) throw new Error('El interés da cero: revisá el porcentaje y la fecha.');
      if (!confirm(`¿Sumar ${plata(interes, m)} de interés a la cuenta de ${q.nombre}?`)) return false;
      await db.ins('prestamos', { persona_id: q.id, sentido: tab, monto: interes, moneda: m, fecha: hoy(), nota: `Interés ${String(Number(f.pct)).replace('.', ',')} % ${f.por === 'anio' ? 'anual' : 'mensual'} (${dias} días)` });
    }, 'si']]);
  const el = x => dlg.querySelector(`[name="${x}"]`), form = dlg.querySelector('form');
  const moneda = () => form.querySelector('[name="moneda"]:checked')?.value || monedas[0];
  const mostrar = () => {
    const monto = Number(el('monto').value), pct = Number(el('pct').value), f = el('desde').value, m = moneda();
    if (!(monto > 0 && pct > 0 && f)) return void ($('#interes').innerHTML = '');
    const { dias, interes } = calcInteres(monto, pct, form.querySelector('[name="por"]:checked').value, f);
    $('#interes').innerHTML = `<div class="resumen"><p><span>Interés (${dias} días)</span><span>${plata(interes, m)}</span></p><p class="falta"><span>Total</span><b>${plata(monto + interes, m)}</b></p></div>`;
  };
  const poner = () => { el('monto').value = base(moneda()) || ''; el('desde').value = desde(moneda()) || ''; };
  if (monedas.length > 1) form.querySelector(`[name="moneda"][value="${monedas[0]}"]`).checked = true;
  poner();
  form.addEventListener('input', mostrar);
  form.addEventListener('change', e => { if (e.target.name === 'moneda') { if (!monedas.includes(moneda())) form.querySelector(`[name="moneda"][value="${monedas[0]}"]`).checked = true; poner(); } mostrar(); });
}
function anotarPago(que) {
  const q = persona(verPersona), debo = tab === 'debo';
  const abiertos = prestamosDe(q, tab).filter(p => p.saldo > 0);
  const monedas = ['UYU', 'USD'].filter(m => abiertos.some(p => p.moneda === m));
  if (que === 'interes') return calcularInteres(q);
  if (!monedas.length) return;
  const falta = m => Math.round(abiertos.filter(p => p.moneda === m).reduce((t, p) => t + p.saldo, 0) * 100) / 100;
  const cuanto = monedas.map(m => plata(falta(m), m)).join(' y ');
  const FECHA = campo('fecha', 'Fecha', `type="date" value="${hoy()}" required`);
  if (que === 'todo') return dialogo(debo ? 'Le pagaste todo a ' + q.nombre : q.nombre + ' pagó todo', `<p>Se anota un pago de ${cuanto} y queda en cero.</p>` + FECHA,
    [['Sí, anotar', async f => { for (const m of monedas) await repartir(abiertos.filter(p => p.moneda === m), falta(m), f.fecha); }, 'si']]);
  dialogo('Entrega · ' + q.nombre, `<p class="sub">Falta ${cuanto}.</p>` + MONTO + (monedas.length > 1 ? MONEDA : '') + FECHA + '<div id="queda"></div>',
    [['Guardar', async f => {
      const m = f.moneda || monedas[0];
      if (Number(f.monto) > falta(m)) throw new Error('Falta solo ' + plata(falta(m), m) + '.');
      await repartir(abiertos.filter(p => p.moneda === m), Number(f.monto), f.fecha);
    }, 'si']]);
  // Mientras escribe el monto, muestra el saldo que va a quedar.
  const form = dlg.querySelector('form');
  form.addEventListener('input', () => {
    const m = form.querySelector('[name="moneda"]:checked')?.value || monedas[0], monto = Number(form.querySelector('[name="monto"]').value);
    $('#queda').innerHTML = monto > 0 && monto <= falta(m) ? `<div class="resumen"><p class="falta"><span>Queda</span><b>${plata(falta(m) - monto, m)}</b></p></div>` : '';
  });
}
// Todas las entregas, de todas las personas, la más nueva arriba. Una entrega que cubrió varios préstamos se guarda en partes: acá se muestra junta.
function historialEntregas(sentido) {
  const juntas = [];
  for (const x of [...D.pagos].sort((a, b) => String(a.creado || '').localeCompare(String(b.creado || '')))) {
    const p = D.prestamos.find(y => y.id === x.prestamo_id);
    if (!p || p.sentido !== sentido) continue;
    const creado = Date.parse(x.creado) || 0;
    const otra = creado && juntas.find(j => j.persona === p.persona_id && j.moneda === p.moneda && j.fecha === x.fecha && !j.prestamos.includes(p.id) && Math.abs(creado - j.creado) < 5000);
    if (otra) { otra.monto += Number(x.monto); otra.creado = creado; otra.prestamos.push(p.id); }
    else juntas.push({ persona: p.persona_id, moneda: p.moneda, fecha: x.fecha, monto: Number(x.monto), creado, prestamos: [p.id] });
  }
  const k = 'entregas-' + sentido, l = juntas.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
  return `<details class="historial" data-abre="${k}"${abiertos.has(k) ? ' open' : ''}><summary>Historial <span>${!l.length ? 'sin entregas' : l.length === 1 ? '1 entrega' : l.length + ' entregas'}</span></summary>` +
    (l.length ? l.map(j => fila('nombre:' + j.persona, persona(j.persona).nombre, (sentido === 'debo' ? 'Le entregaste' : 'Te entregó') + ' · ' + dia(j.fecha), plata(Math.round(j.monto * 100) / 100, j.moneda), '', 'pagada')).join('') : '<p class="vacio">Todavía no hay entregas anotadas.</p>') + '</details>';
}
function vistaPrestamos(sentido) {
  const abierta = D.personas.find(x => x.id === verPersona);
  if (abierta) return cuenta(sentido, abierta);
  // En "Me deben" no aparece a quien le debe él (salvo que esa persona también le deba); en "Debo yo", solo a quienes se les debió algo.
  const leDebo = (q, l) => { const suyos = D.prestamos.filter(p => p.persona_id === q.id && p.sentido === 'debo'); return !l.some(p => p.saldo > 0) && suyos.length > 0 && (!l.length || suyos.some(p => saldo(p) > 0)); };
  const gente = D.personas.map(q => ({ q, l: prestamosDe(q, sentido) })).filter(x => sentido === 'me_deben' ? !leDebo(x.q, x.l) : x.l.length)
    .map(x => ({ ...x, abiertos: x.l.filter(p => p.saldo > 0) }));
  const linea = ({ q, l: todos, abiertos: deuda }) => {
    const l = todos.filter(p => !esInteres(p)), abiertos = deuda.some(p => !esInteres(p)) ? deuda.filter(p => !esInteres(p)) : deuda;
    const sub = abiertos.length === 1 ? hace(abiertos[0].fecha) + (abiertos[0].nota ? ' · ' + abiertos[0].nota : '') : abiertos.length ? abiertos.length + ' préstamos · el primero ' + hace(abiertos[0].fecha) : !l.length ? 'sin préstamos' : l.length === 1 ? '1 préstamo' : l.length + ' préstamos';
    const debe = ['UYU', 'USD'].map(m => [m, deuda.filter(p => p.moneda === m).reduce((s, p) => s + p.saldo, 0)]).filter(([, t]) => t > 0).map(([m, t]) => plata(t, m)).join(' · ');
    return fila('nombre:' + q.id, q.nombre + (q.no_prestar ? ' ⛔' : ''), sub, debe || 'Nada pendiente');
  };
  const pendientes = gente.filter(x => x.abiertos.length).sort((a, b) => a.abiertos[0].fecha.localeCompare(b.abiertos[0].fecha));
  const alDia = gente.filter(x => !x.abiertos.length).sort((a, b) => a.q.nombre.localeCompare(b.q.nombre, 'es'));
  const no = sentido === 'me_deben' ? D.personas.filter(p => p.no_prestar) : [];
  return totales([[PANTALLAS[sentido], sumas(pendientes.flatMap(x => x.abiertos), 'saldo')]]) +
    (pendientes.length ? '<h2>Pendientes</h2>' + pendientes.map(linea).join('') : '<p class="vacio">No hay nada pendiente.</p>') +
    historialEntregas(sentido) +
    (alDia.length ? '<h2>Saldados</h2>' + alDia.map(linea).join('') : '') +
    (no.length ? '<h2>No prestarles ⛔</h2>' + no.map(p => fila('persona:' + p.id, p.nombre, p.motivo || '', 'Quitar')).join('') : '');
}
function editarNombre(q) {
  const suyos = D.prestamos.filter(p => p.persona_id === q.id), abiertos = suyos.filter(p => saldo(p) > 0).length;
  dialogo('Nombre', campo('nombre', 'Nombre', 'required autocomplete="off"'),
    [['Guardar', async f => {
      const nombre = f.nombre.trim();
      if (!nombre) throw new Error('Escribí el nombre.');
      if (D.personas.some(x => x.id !== q.id && x.nombre.toLowerCase() === nombre.toLowerCase())) throw new Error('Ya hay otra persona con ese nombre.');
      await db.upd('personas', q.id, { nombre });
    }, 'si'],
    ['Borrar', async () => {
      const aviso = suyos.length ? `\n\nTambién se borran sus préstamos y pagos (${suyos.length === 1 ? '1 préstamo' : suyos.length + ' préstamos'}${abiertos ? ', ' + abiertos + ' sin saldar' : ''}).` : '';
      if (!confirm(`¿Borrar a ${q.nombre}?${aviso}\n\nNo se puede deshacer.`)) return false;
      await db.del('personas', q.id);
    }]]);
  dlg.querySelector('[name="nombre"]').value = q.nombre;
}

// Carga como gasto lo que se repite cada mes y ya le tocó (una sola vez por mes, aunque se abra en dos lados a la vez).
let generando = null;
function generarRepetidos() {
  generando ||= (async () => {
    const h = hoy(), mesHoy = h.slice(0, 7);
    let hizo = false;
    for (const r of D.recurrentes) {
      let m = mesSiguiente(r.ultimo || mesAnterior(mesHoy)), vueltas = 0;
      while (m <= mesHoy && vueltas++ < 36) {
        const fecha = m + '-' + String(r.dia).padStart(2, '0');
        if (fecha > h) break;
        await db.upd('recurrentes', r.id, { ultimo: m }); // primero se anota el mes, así no se duplica
        r.ultimo = m;
        await db.ins('gastos', { fecha, monto: r.monto, moneda: r.moneda, categoria: r.categoria, detalle: r.detalle || 'se repite cada mes', propiedad: r.propiedad || null });
        hizo = true; m = mesSiguiente(m);
      }
    }
    return hizo;
  })().finally(() => { generando = null; });
  return generando;
}

// ---------- Avisos de mails nuevos (notificaciones de la app) ----------
// sw.js recibe el aviso aunque la app esté cerrada. En iPhone solo anda con la app agregada a la pantalla de inicio.
const puedeAvisar = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if ('serviceWorker' in navigator && !PRUEBA) navigator.serviceWorker.register('sw.js').catch(() => {});
async function suscripcionActual() {
  if (!puedeAvisar()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
async function pintarAvisosMails() {
  const el = $('#avisos-mails');
  if (!el) return;
  if (PRUEBA) { el.innerHTML = '<button type="button" class="chico" data-avisos="activar">🔔 Avisarme cuando entra un mail</button>'; return; }
  if (!puedeAvisar()) {
    el.innerHTML = esIphone() && !instalada() ? '<p class="sub">🔔 Para que te avise de los mails nuevos: en Safari tocá Compartir → «Agregar a inicio», y abrí la app desde ese ícono.</p>' : '';
    return;
  }
  const activos = (await suscripcionActual().catch(() => null)) && Notification.permission === 'granted';
  el.innerHTML = activos
    ? '<p class="sub">🔔 Te aviso de los mails nuevos · <button type="button" class="enlace" data-avisos="probar">Probar</button> · <button type="button" class="enlace" data-avisos="apagar">Apagar</button></p>'
    : Notification.permission === 'denied'
      ? '<p class="sub">🔕 Los avisos están bloqueados. Activalos en Configuración del teléfono → Notificaciones → Asistente IA.</p>'
      : '<button type="button" class="chico" data-avisos="activar">🔔 Avisarme cuando entra un mail</button>';
}
const bytesDeB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function avisosMails(que, boton) {
  if (PRUEBA) return alert('En el modo de prueba no se activan los avisos.');
  boton.disabled = true;
  try {
    if (que === 'probar') {
      const r = await pedirAsistente({ probar: true }, 'push');
      if (!r.entregados) alert('No pude mandar la prueba. Apagá y volvé a activar los avisos.');
    } else if (que === 'apagar') {
      const s = await suscripcionActual();
      if (s) { await pedirAsistente({ quitar: s.endpoint }, 'push').catch(() => {}); await s.unsubscribe(); }
    } else {
      if (await Notification.requestPermission() !== 'granted') throw new Error('Sin permiso no te puedo avisar. Si te arrepentís, activalo en Configuración del teléfono → Notificaciones → Asistente IA.');
      const reg = await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      const { clave } = await pedirAsistente({}, 'push');
      const s = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeB64(clave) });
      await pedirAsistente({ suscripcion: s.toJSON() }, 'push');
    }
  } catch (x) { alert(x.message || 'No pude activar los avisos.'); }
  await pintarAvisosMails();
}

// Dólar del BROU (promedio entre compra y venta), de datosUruguay (CC BY 4.0). Cambia durante el día: se vuelve a pedir si pasaron 10 minutos.
// El BROU no tiene historia en esa fuente: el gráfico sigue con el BCU (interbancario, cierre del último día hábil).
const FUENTE_BROU = 'https://datosuruguay.com/api/v1/exchange-rates/usd/quote';
const FUENTE_CAMBIO = 'https://datosuruguay.com/api/v1/exchange-rates/usd';
// El último del BROU; si nunca se pudo traer, el del BCU que haya quedado guardado.
function cambioGuardado() {
  for (const clave of ['cambio_brou', 'cambio']) {
    try { const c = JSON.parse(localStorage.getItem(clave)); if (c?.valor) return { ...c, brou: clave === 'cambio_brou' }; } catch { /* sin dato */ }
  }
  return null;
}
function cambioTexto() {
  const c = cambioGuardado();
  if (!c) return '';
  return `Dólar ${c.brou ? 'BROU' : 'BCU'} <b>$ ${c.valor.toLocaleString('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> · ${esc(dia(c.fecha).slice(0, 5))}`;
}
// Devuelve true si quedó al día. Con "a mano" (botón Actualizar) la pide siempre.
async function traerCambio(aMano = false) {
  let bien = true;
  try {
    const c = cambioGuardado();
    if (aMano || !c?.brou || !(Date.now() - c.visto < 600_000)) {
      const r = await fetch(FUENTE_BROU, { cache: 'no-store' });
      if (!r.ok) throw new Error('sin cambio');
      const x = (await r.json()).data, compra = Number(x.buy), venta = Number(x.sell);
      if (!(compra > 0 && venta > 0)) throw new Error('sin cambio');
      const fecha = new Date(x.as_of).toLocaleDateString('sv-SE', { timeZone: 'America/Montevideo' });
      localStorage.setItem('cambio_brou', JSON.stringify({ visto: Date.now(), fecha, compra, venta, valor: (compra + venta) / 2 }));
    }
  } catch { bien = false; /* se queda con el último guardado, o sin nada */ }
  const el = $('#cambio');
  if (el) el.innerHTML = cambioTexto();
  return bien;
}

// ---------- Dólar: el BROU de hoy y cómo se movió el del BCU en la última semana, el último mes o el último año ----------
let rango = 'mes', puntos = [], avisoDolar = '';
const ACTUALIZAR = '<button type="button" id="actualizar-dolar" class="exportar">↻ Actualizar</button>';
const DIAS_RANGO = { semana: 7, mes: 30, anio: 365 };
const pesos = v => '$ ' + v.toLocaleString('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function historiaDolar() {
  try { return JSON.parse(localStorage.getItem('dolar_hist')); } catch { return null; }
}
// Con "a mano" (botón Actualizar) la vuelve a pedir aunque ya la haya traído hoy.
async function traerHistoria(aMano = false) {
  const antes = localStorage.getItem('cambio_brou'), brouBien = await traerCambio(aMano);
  if (!aMano && historiaDolar()?.visto === hoy()) {
    if (tab === 'dolar' && localStorage.getItem('cambio_brou') !== antes) pintar().catch(fallo);
    return;
  }
  try {
    const r = await fetch(FUENTE_CAMBIO + '?limit=400', { cache: 'no-store' }); // unos 400 días hábiles: alcanza para el año
    if (!r.ok) throw new Error('sin historia');
    const datos = (await r.json()).data.map(x => [x.date, Number(x.value)]).filter(x => x[1] > 0).sort((a, b) => a[0].localeCompare(b[0]));
    if (!datos.length) throw new Error('sin historia');
    localStorage.setItem('dolar_hist', JSON.stringify({ visto: hoy(), datos }));
    const [fecha, valor] = datos.at(-1);
    localStorage.setItem('cambio', JSON.stringify({ visto: hoy(), fecha, valor })); // respaldo si no se puede traer el del BROU
    if (aMano) avisoDolar = (brouBien ? 'Actualizado.' : 'No se pudo actualizar el BROU; queda el último guardado.') + ' El último dato del Banco Central es del ' + dia(fecha) + '.';
  } catch {
    if (!aMano) {
      if (!historiaDolar() && $('#dolar-espera')) $('#dolar-espera').textContent = 'No se pudo traer el dólar. Revisá la conexión y tocá Actualizar.';
      return;
    }
    avisoDolar = brouBien ? 'Se actualizó el BROU, pero no el historial del Banco Central.' : 'No se pudo actualizar. Revisá la conexión y probá de nuevo.';
  }
  if (tab === 'dolar') pintar().catch(fallo);
}
// Los días del período elegido, contados desde el último dato.
function tramoDolar(datos) {
  const desde = new Date(Date.parse(datos.at(-1)[0]) - DIAS_RANGO[rango] * 864e5).toISOString().slice(0, 10);
  return datos.filter(x => x[0] >= desde);
}
const fechaCorta = f => rango === 'anio' ? MESES[Number(f.slice(5, 7)) - 1] + ' ' + f.slice(2, 4) : dia(f).slice(0, 5);
function graficoDolar(l) {
  const valores = l.map(x => x[1]), min = Math.min(...valores), max = Math.max(...valores), aire = (max - min) * .1 || .5;
  const W = 340, H = 190, izq = 38, der = 8, arriba = 10, abajo = 22, t0 = Date.parse(l[0][0]), t1 = Date.parse(l.at(-1)[0]);
  const x = f => izq + (t1 === t0 ? .5 : (Date.parse(f) - t0) / (t1 - t0)) * (W - izq - der);
  const y = v => arriba + (max + aire - v) / (max - min + 2 * aire) * (H - arriba - abajo);
  puntos = l.map(([f, v]) => ({ f, v, x: x(f), y: y(v) }));
  const linea = puntos.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('');
  const guias = [max, (max + min) / 2, min].filter((v, i, a) => a.indexOf(v) === i).map(v => `<line class="d-guia" x1="${izq}" x2="${W - der}" y1="${y(v)}" y2="${y(v)}"/><text class="g-mes" x="${izq - 5}" y="${y(v) + 3}" text-anchor="end">${v.toFixed(2).replace('.', ',')}</text>`).join('');
  const marcas = [0, Math.floor((l.length - 1) / 2), l.length - 1].filter((v, i, a) => a.indexOf(v) === i)
    .map((n, i, a) => `<text class="g-mes" x="${puntos[n].x}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === a.length - 1 ? 'end' : 'middle'}">${fechaCorta(l[n][0])}</text>`).join('');
  const fin = puntos.at(-1);
  return `<div class="grafico"><svg id="graf-dolar" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dólar entre ${pesos(min)} y ${pesos(max)}; último ${pesos(fin.v)}">${guias}` +
    `<path class="d-linea" d="${linea}"/><circle class="d-punto" id="d-punto" cx="${fin.x}" cy="${fin.y}" r="4.5"/>${marcas}</svg>` +
    `<p class="sub d-lectura" id="d-lectura">Tocá el gráfico para ver un día.</p></div>`;
}
function verDiaDolar(e) {
  const g = $('#graf-dolar');
  if (!g || !puntos.length) return;
  const caja = g.getBoundingClientRect(), x = (e.clientX - caja.left) / caja.width * g.viewBox.baseVal.width;
  const p = puntos.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a);
  $('#d-punto').setAttribute('cx', p.x); $('#d-punto').setAttribute('cy', p.y);
  $('#d-lectura').innerHTML = `${dia(p.f)}: <b>${pesos(p.v)}</b>`;
}
function vistaDolar() {
  const rangos = `<div class="seg">${[['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']].map(([v, t]) => `<label><input type="radio" name="rango" value="${v}"${rango === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const h = historiaDolar();
  if (!h?.datos?.length) return '<p class="vacio" id="dolar-espera">Trayendo el dólar…</p>' + ACTUALIZAR;
  const l = tramoDolar(h.datos), [fecha, valor] = l.at(-1), cambio = valor - l[0][1], pct = cambio / l[0][1] * 100;
  const signo = cambio > 0.004 ? '▲ subió ' : cambio < -0.004 ? '▼ bajó ' : 'sin cambios ';
  const valores = l.map(x => x[1]), periodo = { semana: 'la última semana', mes: 'el último mes', anio: 'el último año' }[rango];
  const c = cambioGuardado();
  return (c?.brou ? `<div class="resumen dolar-hoy"><p class="falta"><span>Promedio BROU al ${dia(c.fecha)}</span><b>${pesos(c.valor)}</b></p>` +
    `<p><span>Compra</span><span>${pesos(c.compra)}</span></p><p><span>Venta</span><span>${pesos(c.venta)}</span></p></div>` : '') +
    `<div class="resumen"><p><span>Dólar BCU al ${dia(fecha)}</span><b>${pesos(valor)}</b></p>` +
    `<p><span>En ${periodo}</span><span>${signo}${Math.abs(cambio) > 0.004 ? pesos(Math.abs(cambio)) + ' (' + Math.abs(pct).toFixed(1).replace('.', ',') + ' %)' : ''}</span></p></div>` +
    ACTUALIZAR + (avisoDolar ? `<p class="sub d-lectura" role="status">${esc(avisoDolar)}</p>` : '') + rangos + graficoDolar(l) +
    `<div class="resumen"><p><span>Más alto</span><span>${pesos(Math.max(...valores))}</span></p><p><span>Más bajo</span><span>${pesos(Math.min(...valores))}</span></p></div>` +
    '<p class="sub nota">Arriba, el promedio entre compra y venta del BROU. El gráfico y los máximos y mínimos son del Banco Central (interbancario), porque del BROU no hay historial. <a href="https://datosuruguay.com/dolar" target="_blank" rel="noopener">Datos de datosUruguay.com</a></p>';
}

// ---------- Asistente: se le escribe como a una persona; anota y contesta con lo que hay cargado ----------
let charla = [], esperando = false;
// Atajos de la portada: [ícono, texto, lo que se le pregunta]. "escribir" deja la frase empezada para completarla.
const ATAJOS = [
  ['📧', 'Mis mails', '¿Qué mails importantes tengo?'],
  ['📅', 'Mi día', '#agenda', 'ir'], // abre la agenda (la misma pantalla que antes estaba en el inicio)
];
const AVATAR = '<span class="ia-avatar" aria-hidden="true">✦</span>';
function vistaAsistente() {
  const hora = Number(new Intl.DateTimeFormat('es-UY', { timeZone: 'America/Montevideo', hour: 'numeric', hour12: false }).format(new Date()));
  const saludo = hora < 6 ? 'Buenas noches' : hora < 13 ? 'Buenos días' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
  const portada = `<section class="ia-portada">${AVATAR}<h2>${saludo}</h2><p>¿En qué te ayudo? Preguntame o contame algo para anotar.</p></section>` +
    '<div class="ia-atajos">' + ATAJOS.map(([i, t, q, modo]) => modo === 'ir' ? `<a href="${q}"><span>${i}</span>${esc(t)}</a>` : `<button type="button" ${modo ? 'data-escribir' : 'data-ejemplo'}="${esc(q)}"${esperando ? ' disabled' : ''}><span>${i}</span>${esc(t)}</button>`).join('') + '</div>';
  const globo = m => m.role === 'user' ? `<p class="globo mio">${esc(m.content)}</p>`
    : `<div class="ia-fila">${AVATAR}<p class="globo${m.error ? ' alerta' : ''}">${esc(m.content)}</p></div>`;
  const pensando = esperando ? `<div class="ia-fila">${AVATAR}<p class="globo pensando" aria-label="Pensando"><i></i><i></i><i></i></p></div>` : '';
  const chips = charla.length ? `<div class="ia-chips"><button type="button" data-nueva${esperando ? ' disabled' : ''}>＋ Nueva charla</button>` + ATAJOS.slice(0, 2).map(([i, t, q, modo]) => modo === 'ir' ? `<a href="${q}">${i} ${esc(t)}</a>` : `<button type="button" data-ejemplo="${esc(q)}"${esperando ? ' disabled' : ''}>${i} ${esc(t)}</button>`).join('') + '</div>' : '';
  return (charla.length ? '' : portada + `<div id="mails-nuevos">${cajaMails()}</div>`) +
    `<div id="charla" aria-live="polite">${charla.map(globo).join('')}${pensando}</div>` +
    `<div id="pie">${chips}<form id="decir"><input name="mensaje" autocomplete="off" maxlength="2000" placeholder="${grabador ? 'Te escucho… tocá ⏹ al terminar' : 'Escribile a tu asistente…'}" aria-label="Mensaje" required>` +
    `<button type="button" id="mic" class="${grabador ? 'grabando' : ''}" aria-label="${grabador ? 'Terminar de hablar' : 'Hablar'}"${esperando ? ' disabled' : ''}>${grabador ? '⏹' : '🎤'}</button>` +
    `<button id="enviar" aria-label="Enviar"${esperando ? ' disabled' : ''}>➤</button></form></div>`;
}
// ---------- Mails sin leer: aparecen solos en el Asistente; al tildar uno se marca como leído en Gmail ----------
let mailsDatos = null, mailsError = '', mailsPedidos = 0, guardandoMail = Promise.resolve();
const MAILS_PRUEBA = [
  { id: 'a1b2c3d4e5', de: 'Banco Inventado <avisos@banco.com>', asunto: 'Tu resumen de cuenta de diciembre', texto: 'Ya está disponible el resumen de tu tarjeta…', recibido: '' },
  { id: 'b2c3d4e5f6', de: 'Ana <ana@correo.com>', asunto: 'Cumple del sábado', texto: 'Hola! Te confirmo que es a las 20 en casa…', recibido: '' },
  { id: 'd4e5f6a7b8', de: 'Banco Santander <notificaciones@santander.com.uy>', asunto: 'Aviso: uso de tarjeta de débito', texto: 'Aviso de transacción Se realizó una transacción con tu tarjeta VISA terminada en 0000 Importe UYU 1.428,90 Establecimento INTERNET/Proyecto PAS Fecha y hora', recibido: '' },
  { id: 'e5f6a7b8c9', de: 'Banco Santander <notificaciones@santander.com.uy>', asunto: 'Aviso: uso de tarjeta de débito', texto: 'Aviso de transacción Se realizó una transacción con tu tarjeta VISA terminada en 6567 Importe UYU 577,38 Establecimento Durazno/COMERCIO INVENTADO VIS3 Fecha y hora', recibido: '' },
  { id: 'c3d4e5f6a7', de: 'Mutualista Inventada <no-responder@mutual.com>', asunto: 'Recordatorio de consulta', texto: 'Le recordamos su consulta del martes 22 a las 10:30…', recibido: '' },
];
const nombreMail = de => String(de || '').replace(/\s*<[^>]*>\s*$/, '').replace(/^"|"$/g, '') || String(de || '');
const cuandoMail = r => !r ? '' : r.slice(0, 10) === hoy() ? r.slice(11, 16) : dia(r.slice(0, 10)).slice(0, 5);
function cajaMails() {
  if (mailsError) return `<p class="sub nota">📧 ${esc(mailsError)}</p>`;
  if (!mailsDatos) return '<p class="sub nota">📧 Mirando si tenés mails nuevos…</p>';
  if (!mailsDatos.length) return '<p class="sub nota">📧 No tenés mails sin leer.</p>';
  return `<div class="mails-nuevos"><div class="mails-tit"><b>📧 Mails sin leer</b><span>${mailsDatos.length}</span></div>` +
    mailsDatos.map((m, i) => `<label class="mail"><input type="checkbox" data-mail="${i}" aria-label="Marcar como leído"><span><b>${esc(nombreMail(m.de))}</b><em>${esc(m.asunto || '(sin asunto)')}</em>${m.texto ? `<small>${esc(m.texto)}</small>` : ''}</span><i>${esc(cuandoMail(m.recibido))}</i></label>`).join('') +
    '<p class="sub">Tildalo cuando lo leas: se marca como leído en Gmail y sale de acá.</p></div>';
}
// El numerito de mails sin leer en el botón Asistente de Inicio. Sin mails (o si no se pudo mirar) no se muestra.
const pintarCuantos = () => {
  const el = $('#cuantos-mails'), n = mailsError ? 0 : (mailsDatos || []).length;
  if (!el) return;
  el.hidden = !n; el.textContent = !n ? '' : n === 1 ? '1 mail' : (n >= 40 ? '40+' : n) + ' mails'; el.setAttribute('aria-label', n === 1 ? '1 mail sin leer' : n + ' mails sin leer');
};
const pintarMails = () => { pintarCuantos(); const el = $('#mails-nuevos'); if (el && tab === 'asistente') el.innerHTML = cajaMails(); };
async function traerMails(espera = 20000) {
  if (Date.now() - mailsPedidos < espera) return pintarMails();
  mailsPedidos = Date.now();
  try {
    mailsDatos = PRUEBA ? MAILS_PRUEBA.map((m, i) => ({ ...m, recibido: hoy() + ' ' + ['09:12', '11:40', '12:20', '12:45', '13:05'][i] })) : (await pedirAsistente({}, 'mails')).mails || [];
    mailsError = '';
  } catch (x) { mailsError = x.message || 'No pude mirar los mails.'; mailsPedidos = 0; }
  pintarMails();
  if (!mailsError) await pagarConDebitos().catch(() => { /* se vuelve a intentar la próxima vez que mire los mails */ });
}

// ---------- Facturas que se pagan solas: el mail "uso de tarjeta de débito" del Santander ----------
// Al pagar facturas por internet con débito el banco cobra un poco menos (rebaja de IVA: hasta 2 puntos). Ej.: factura de $ 2.411, débito de $ 2.382,64.
let debitosHechos = [], pagandoDebitos = null;
function leerDebito(m) {
  if (!/@santander\.com\.uy>?\s*$/i.test(m.de || '') || !/uso de tarjeta de d[ée]bito/i.test(m.asunto || '')) return null;
  const x = /Importe\s+(UYU|USD)\s+([\d.]+,\d{2})/i.exec(m.texto || '');
  if (!x || !/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(m.recibido || '')) return null;
  return { id: m.id, moneda: x[1].toUpperCase(), monto: Number(x[2].replace(/\./g, '').replace(',', '.')), internet: /INTERNET\//i.test(m.texto), tarjeta: (/terminada en (\d{4})/i.exec(m.texto) || [])[1] || '',
    comercio: ((/Establecimi?ento\s+(.+?)\s*(?:Fecha y hora|$)/i.exec(m.texto) || [])[1] || '').replace(/^[^/]*\//, '').replace(/\s*(VIS3|VIEI)$/, '').trim(), fecha: m.recibido.slice(0, 10), cuando: Date.parse(m.recibido.slice(0, 16).replace(' ', 'T') + ':00-03:00') };
}
const coincide = (d, f) => {
  const monto = Number(f.monto);
  return f.moneda === d.moneda && (Math.abs(monto - d.monto) < 0.01 || (d.internet && d.monto < monto && d.monto >= monto * 0.98));
};
// Los débitos de esta tarjeta que no son de una factura: la app pregunta qué fueron y los agrega a Gastos.
const TARJETA_GASTOS = '6567';
const cajaDebitos = () => {
  const l = leerAjuste('debitos_preguntar', []);
  return !l.length ? '' : `<h2>¿Qué fue este gasto? 💳</h2>` + l.slice().sort((a, b) => b.cuando - a.cuando).map(d =>
    `<button class="fila" data-debito="${esc(d.id)}"><span>${esc(d.comercio || 'Tarjeta de débito')}<span class="sub">${esc(dia(d.fecha))} · tocá para decir qué fue</span></span><span>${esc(plata(d.monto, d.moneda))}</span></button>`).join('');
};
async function preguntaLista(id) {
  D.ajustes = await db.sel('ajustes'); // por si mientras tanto entró otro
  await ponerAjuste('debitos_preguntar', leerAjuste('debitos_preguntar', []).filter(x => x.id !== id));
}
function preguntarDebito(d) {
  // Si ya compró ahí, se propone lo mismo que la otra vez. "Proyecto PAS" es la pasarela de pagos, no dice qué fue.
  const antes = d.comercio && !/proyecto pas/i.test(d.comercio) ? D.gastos.filter(g => (g.detalle || '').toLowerCase().includes(d.comercio.toLowerCase())).sort((a, b) => b.fecha.localeCompare(a.fecha))[0] : null;
  const posibles = D.facturas.filter(f => !f.pagada && f.estado !== 'descartada' && f.estado !== 'confirmar' && coincide(d, f)).slice(0, 3);
  dialogo('¿Qué fue? · ' + plata(d.monto, d.moneda), `<p>${esc([d.comercio, dia(d.fecha), 'tarjeta ' + d.tarjeta].filter(Boolean).join(' · '))}</p>` +
    desplegable('categoria', 'Categoría', D.gastos.map(g => g.categoria), CATEGORIAS) + campo('detalle', 'Detalle') + CASAS_GASTO,
    [['Agregar a Gastos', async f => {
      if (!f.categoria) throw new Error('Elegí qué fue.');
      await db.ins('gastos', { fecha: d.fecha, monto: d.monto, moneda: d.moneda, categoria: elegido(f, 'categoria').toLowerCase(), detalle: f.detalle || null, propiedad: f.propiedad || null });
      await preguntaLista(d.id);
    }, 'si'],
    ...posibles.map(x => ['Es la factura de ' + esc(x.empresa) + ' de ' + plata(x.monto, x.moneda), async () => {
      await db.ins('gastos', { id: x.id, fecha: d.fecha, monto: d.monto, moneda: d.moneda, categoria: x.empresa.toLowerCase(), detalle: `factura de ${plata(x.monto, x.moneda)} pagada con débito`, propiedad: x.propiedad || null });
      await db.upd('facturas', x.id, { pagada: true });
      await preguntaLista(d.id);
    }]),
    ['No es un gasto', () => preguntaLista(d.id)]]);
  const sel = dlg.querySelector('[name="categoria"]');
  sel.insertAdjacentHTML('afterbegin', '<option value="">Elegí…</option>'); sel.value = '';
  if (antes) poner({ categoria: antes.categoria, propiedad: antes.propiedad });
  dlg.querySelector('[name="detalle"]').value = /proyecto pas/i.test(d.comercio) ? '' : d.comercio;
}
main.addEventListener('click', e => { const b = e.target.closest('[data-debito]'); if (b) preguntarDebito(leerAjuste('debitos_preguntar', []).find(x => x.id === b.dataset.debito)); });
function pagarConDebitos() {
  pagandoDebitos ||= (async () => {
    if (!D.ajustes || !D.facturas) return;
    const usados = leerAjuste('debitos_usados', []), nuevos = (mailsDatos || []).map(leerDebito).filter(d => d && !usados.includes(d.id));
    let hizo = false;
    for (const d of nuevos.sort((a, b) => a.cuando - b.cuando)) {
      // Solo facturas suyas que ya estaban cuando se hizo el pago (así un débito viejo no paga la del mes que viene).
      const suyas = D.facturas.filter(f => f.estado !== 'descartada' && f.estado !== 'confirmar' && coincide(d, f) && (!f.creado || Date.parse(f.creado) <= d.cuando));
      const cerca = g => Math.abs(Date.parse(g.fecha) - Date.parse(d.fecha)) <= 3 * 864e5;
      // Si ya marcó a mano una que coincide, ese débito es de ella.
      const yaMarcada = suyas.some(f => f.pagada && D.gastos.some(g => g.id === f.id && cerca(g) && !/pagada con débito/.test(g.detalle || '')));
      const pend = suyas.filter(f => !f.pagada), exactas = pend.filter(f => Math.abs(Number(f.monto) - d.monto) < 0.01);
      const f = exactas.length === 1 ? exactas[0] : pend.length === 1 ? pend[0] : null;
      if (!yaMarcada && !f) { // ninguna o más de una posible: si es de su tarjeta, se le pregunta qué fue
        if (d.tarjeta !== TARJETA_GASTOS) continue;
        // Si ya lo había cargado (a mano, por foto o por Telegram), no hace falta preguntar.
        const estaba = D.gastos.some(g => g.moneda === d.moneda && cerca(g) && Math.abs(Number(g.monto) - d.monto) < 0.01);
        if (!estaba) await ponerAjuste('debitos_preguntar', [...leerAjuste('debitos_preguntar', []).filter(x => x.id !== d.id), d].slice(-100));
        usados.push(d.id);
        await ponerAjuste('debitos_usados', usados.slice(-300));
        D.ajustes = await db.sel('ajustes');
        if (!estaba) hizo = true;
        continue;
      }
      // Primero se anota el débito como usado: si después pone "No está pagada", no se vuelve a marcar sola.
      usados.push(d.id);
      await ponerAjuste('debitos_usados', usados.slice(-300));
      D.ajustes = await db.sel('ajustes');
      if (yaMarcada) continue;
      const cargado = D.gastos.some(g => g.moneda === d.moneda && cerca(g) && (Math.abs(Number(g.monto) - d.monto) < 1 || Math.abs(Number(g.monto) - Number(f.monto)) < 1) && !D.facturas.some(o => o.id === g.id));
      if (!cargado) await db.ins('gastos', { id: f.id, fecha: d.fecha, monto: d.monto, moneda: d.moneda, categoria: f.empresa.toLowerCase(), detalle: `factura de ${plata(f.monto, f.moneda)} pagada con débito`, propiedad: f.propiedad || null });
      await db.upd('facturas', f.id, { pagada: true });
      f.pagada = true; hizo = true;
      debitosHechos.push(`${f.empresa} de ${plata(f.monto, f.moneda)}: débito de ${plata(d.monto, d.moneda)} el ${dia(d.fecha)}`);
    }
    if (hizo && !dlg.open && ['inicio', 'facturas', 'gastos', 'economia'].includes(tab)) await pintar();
  })().finally(() => { pagandoDebitos = null; });
  return pagandoDebitos;
}
// Se marca de a uno, en orden. Si falla, el mail vuelve a la lista.
function marcarMail(i) {
  const m = mailsDatos?.[i]; if (!m) return;
  mailsDatos = mailsDatos.filter(x => x !== m); pintarMails();
  guardandoMail = guardandoMail.then(async () => {
    try { if (!PRUEBA) await pedirAsistente({ leido: m.id }, 'mails'); }
    catch (x) { mailsDatos = [m, ...mailsDatos]; pintarMails(); alert(x.message || 'No se pudo marcar como leído. Probá de nuevo.'); }
  });
}
async function pedirAsistente(cuerpo, que = 'charlar') {
  if (Date.now() > ses.vence) await auth('refresh_token', { refresh_token: ses.refresh });
  const r = await fetch(`${C.url}/functions/v1/bot?${que}=1`, { method: 'POST', headers: { apikey: C.anon, Authorization: 'Bearer ' + ses.token, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'No pude contestar (' + r.status + '). Probá de nuevo.');
  return j;
}
const preguntar = async (mensaje, historial) => PRUEBA ? { texto: 'En el modo de prueba el asistente no contesta.' } : pedirAsistente({ mensaje, historial });

// ---------- Voz: se graba, se pasa a texto y se manda; si preguntó hablando, la respuesta se lee en voz alta ----------
let grabador = null;
const decirEnVoz = texto => {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto.replace(/[•*_#]/g, ''));
  u.lang = 'es-UY';
  speechSynthesis.speak(u);
};
// A WAV de 16 kHz en un solo canal: lo entienden todos, grabe el teléfono como grabe.
async function aWav(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close();
  const n = Math.ceil(audio.duration * 16000), off = new OfflineAudioContext(1, n, 16000), fuente = off.createBufferSource();
  fuente.buffer = audio; fuente.connect(off.destination); fuente.start();
  const s = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + s.length * 2));
  const letras = (p, t) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  letras(0, 'RIFF'); v.setUint32(4, 36 + s.length * 2, true); letras(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); letras(36, 'data'); v.setUint32(40, s.length * 2, true);
  s.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(new Blob([v])); });
}
const avisoCharla = t => { charla.push({ role: 'assistant', content: t, error: true }); };
async function alTerminarDeHablar(blob) {
  esperando = true;
  if (tab === 'asistente') { await pintar(); alFinal(); }
  let dicho = '';
  try {
    if (PRUEBA) throw new Error('En el modo de prueba no se escucha.');
    dicho = (await pedirAsistente({ audio: await aWav(blob) })).escuchado || '';
    if (!dicho) avisoCharla('No se entendió. Probá de nuevo.');
  } catch (x) { avisoCharla(x.message || 'No pude escuchar. Probá de nuevo.'); }
  esperando = false;
  if (dicho) return enviar(dicho, true);
  if (tab === 'asistente') { await pintar(); alFinal(); }
}
async function microfono() {
  if (grabador) return grabador.stop();
  // el iPhone solo deja hablar en voz alta si se "despierta" al tocar el botón
  if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    const g = new MediaRecorder(flujo), partes = [];
    const tope = setTimeout(() => g.state === 'recording' && g.stop(), 60000);
    g.ondataavailable = e => partes.push(e.data);
    g.onstop = () => { clearTimeout(tope); flujo.getTracks().forEach(t => t.stop()); grabador = null; alTerminarDeHablar(new Blob(partes, { type: g.mimeType })).catch(fallo); };
    g.start(); grabador = g;
  } catch { avisoCharla('No pude usar el micrófono. Dale permiso al navegador y probá de nuevo.'); }
  await pintar(); alFinal();
}
const alFinal = () => { if (tab === 'asistente') window.scrollTo(0, document.body.scrollHeight); };
async function enviar(mensaje, conVoz = false) {
  mensaje = mensaje.trim();
  if (!mensaje || esperando) return;
  const historial = charla.filter(m => !m.error).map(({ role, content }) => ({ role, content }));
  charla.push({ role: 'user', content: mensaje });
  const actual = charla;
  esperando = true;
  await pintar(); alFinal();
  try { const t = (await preguntar(mensaje, historial)).texto; actual.push({ role: 'assistant', content: t }); if (conVoz) decirEnVoz(t); }
  catch (x) { actual.push({ role: 'assistant', content: x.message, error: true }); }
  esperando = false;
  agendaPedida = 0; // si el asistente agendó o cambió algo, la Agenda lo trae de nuevo al abrirla
  if (tab === 'asistente') { await pintar(); alFinal(); }
}

// ---------- Agenda: lo de Google Calendar, con una casilla para sacar lo hecho (Google Calendar no cambia); la manda el reloj de Google cada hora ----------
let agendaDatos = null, agendaError = '', agendaPedida = 0, agendaTipo = 'personal';
function vistaAgenda() {
  if (agendaError && !agendaDatos) return `<p class="vacio">${esc(agendaError)}</p>`;
  if (!agendaDatos) return '<p class="vacio">Trayendo la agenda…</p>';
  if (!agendaDatos.actualizada) return '<p class="vacio">La agenda todavía no llegó desde Google Calendar.</p>';
  const h = hoy(), maniana = new Date(Date.parse(h) + 864e5).toISOString().slice(0, 10), dias = {};
  const tipo = e => e.tipo || 'personal', mias = agendaDatos.eventos.filter(e => e.fecha >= h && tipo(e) === agendaTipo);
  const faltan = t => agendaDatos.eventos.filter(e => e.fecha >= h && !e.hecha && tipo(e) === t).length;
  const elegir = `<div class="seg filtro">${[['personal', 'Personal'], ['escritorio', 'Escritorio']].map(([v, t]) => `<label><input type="radio" name="agenda-tipo" value="${v}"${agendaTipo === v ? ' checked' : ''}><span>${t} (${faltan(v)})</span></label>`).join('')}</div>`;
  for (const e of mias) if (!e.hecha) (dias[e.fecha] ||= []).push(e);
  const hechas = mias.filter(e => e.hecha);
  const cita = (e, cuando) => `<label class="cita${e.hecha ? ' hecha' : ''}"><input type="checkbox" data-cita="${agendaDatos.eventos.indexOf(e)}"${e.hecha ? ' checked' : ''}><b>${esc(cuando)}</b><span>${esc(e.titulo)}${e.nota ? `<small>${esc(e.nota)}</small>` : ''}</span></label>`;
  const nombre = f => f === h ? 'Hoy' : f === maniana ? 'Mañana' : new Intl.DateTimeFormat('es-UY', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(f));
  const lista = Object.keys(dias).sort().map(f => `<h2>${esc(nombre(f))}</h2>` + dias[f].map(e => cita(e, e.hora || 'Todo el día')).join('')).join('');
  const cuando = new Intl.DateTimeFormat('es-UY', { timeZone: 'America/Montevideo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(agendaDatos.actualizada));
  return elegir + (lista || `<p class="vacio">${hechas.length ? 'No te queda nada pendiente.' : 'No tenés nada anotado en las próximas dos semanas.'}</p>`) +
    (hechas.length ? `<details class="hechas"><summary>Hechas (${hechas.length})</summary>${hechas.map(e => cita(e, dia(e.fecha).slice(0, 5))).join('')}</details>` : '') + `<p class="sub nota">De Google Calendar, actualizada el ${esc(cuando)}. Con ＋ cargás una cita nueva en Google Calendar; para cambiarla o borrarla, hacelo ahí. Lo que tildes acá no se borra de ahí.</p>`;
}
async function traerAgenda() {
  if (Date.now() - agendaPedida < 60000) return;
  agendaPedida = Date.now();
  try {
    if (PRUEBA) agendaDatos = { actualizada: new Date().toISOString(), eventos: [{ fecha: hoy(), hora: '10:00', titulo: 'Veterinario' }, { fecha: hoy(), hora: '11:00', titulo: 'FRIGORÍFICO INVENTADO', tipo: 'escritorio', nota: 'Cobrar · A-1' }, { fecha: hoy(), hora: '11:00', titulo: 'FRIGORÍFICO INVENTADO', tipo: 'escritorio', nota: 'Cobrar · A-2' }, { fecha: new Date(Date.parse(hoy()) + 864e5).toISOString().slice(0, 10), hora: '', titulo: 'Remate en Durazno' }] };
    else agendaDatos = await pedirAsistente({}, 'agenda');
    agendaError = '';
  } catch (x) { agendaError = x.message || 'No pude traer la agenda.'; agendaPedida = 0; }
  pintarAgenda();
}
const pintarAgenda = () => { if (tab === 'agenda') main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + vistaAgenda(); };
// Se guarda de a una, en orden, para que dos toques seguidos no se pisen. Si falla, la casilla vuelve a como estaba.
let guardandoCita = Promise.resolve();
function marcarCita(e, hecha) {
  e.hecha = hecha; pintarAgenda();
  guardandoCita = guardandoCita.then(async () => {
    try { if (!PRUEBA) await pedirAsistente({ marcar: { clave: e.clave || [e.fecha, e.hora || '', e.titulo].join('|'), hecha } }, 'agenda'); }
    catch { e.hecha = !hecha; pintarAgenda(); alert('No se pudo guardar. Probá de nuevo.'); }
  });
}

// ---------- Alimentación: lo que se come cada día, contra un límite de calorías. El asistente también lo anota ("estoy comiendo…"). ----------
const MOMENTOS = [['desayuno', 'Desayuno'], ['almuerzo', 'Almuerzo'], ['merienda', 'Merienda'], ['cena', 'Cena'], ['otro', 'Otro']];
const kcal = n => Math.round(Number(n) || 0).toLocaleString('es-UY');
const kcalDia = f => (D.comidas || []).filter(c => c.fecha === f).reduce((s, c) => s + Number(c.kcal), 0);
const limiteKcal = () => Number((D.ajustes || []).find(x => x.clave === 'limite_kcal')?.valor) || 2000;
const momentoAhora = () => { const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Montevideo', hour: '2-digit', hour12: false }).format(new Date())); return h < 5 ? 'otro' : h < 11 ? 'desayuno' : h < 16 ? 'almuerzo' : h < 20 ? 'merienda' : 'cena'; };
const faltaBase = '<p class="vacio">Falta crear las tablas de Alimentación en Supabase (archivo supabase/alimentacion.sql).</p>';
let diaKcal = hoy(), consultaKcal = '';
function vistaAlimentacion() {
  if (!D.comidas) return faltaBase;
  const total = kcalDia(diaKcal), lim = limiteKcal(), pct = total / lim;
  const del = D.comidas.filter(c => c.fecha === diaKcal);
  // Cada comida: tocarla la corrige; la ✕ de al lado la borra.
  const renglon = c => `<div class="fila-comida"><button class="fila" data-comida="${esc(c.id)}"><span>${esc(c.comida)}<span class="sub">${esc([c.cantidad, c.estimado ? 'estimado' : ''].filter(Boolean).join(' · '))}</span></span><span>${kcal(c.kcal)}<span class="sub">kcal</span></span></button>` +
    `<button class="borrar-comida" data-borrar-comida="${esc(c.id)}" aria-label="Borrar ${esc(c.comida)}">✕</button></div>`;
  const porMomento = MOMENTOS.map(([m, t]) => { const l = del.filter(c => (c.momento || 'otro') === m); return l.length ? `<h2>${t} · ${kcal(l.reduce((s, c) => s + Number(c.kcal), 0))} kcal</h2>` + l.map(renglon).join('') : ''; }).join('');
  return `<input type="date" id="dia-kcal" value="${diaKcal}" max="${hoy()}" aria-label="Día">` +
    `<div class="kcal-dia${pct > 1 ? ' pasado' : ''}"><small>${diaKcal === hoy() ? 'Hoy llevás' : 'Ese día comiste'}</small><b>${kcal(total)} <span>de ${kcal(lim)} kcal</span></b>` +
    `<i class="barra${pct > 1 ? ' pasado' : pct > .85 ? ' cerca' : ''}"><b style="width:${Math.min(100, Math.max(total ? 2 : 0, Math.round(pct * 100)))}%"></b></i>` +
    `<p>${total > lim ? `Te pasaste ${kcal(total - lim)} kcal` : `${diaKcal === hoy() ? 'Te quedan' : 'Sobraron'} ${kcal(lim - total)} kcal`}</p></div>` +
    `<div class="forma-gasto foto-plato" style="--t:var(--c-kcal)"><span>💬</span><b>¿Qué estás comiendo?</b><small>Escribilo o tocá 🎤 y decilo</small>` +
    cajaHablar('comida', 'Ej.: una milanesa con puré', 'Qué estás comiendo') + '</div>' +
    `<label class="forma-gasto" style="--t:var(--c-kcal)"><span>📷</span><b>Foto del plato</b><small>El asistente calcula las calorías</small><input id="foto-comida" type="file" accept="image/*" hidden></label>` +
    `<label class="forma-gasto" style="--t:var(--c-kcal)"><span>🏷️</span><b>Código de barras</b><small>Foto al código de la bolsa: agrega el alimento a la tabla</small><input class="foto-codigo" type="file" accept="image/*" capture="environment" hidden></label>` +
    (porMomento || '<p class="vacio">No hay nada anotado este día. Contale arriba qué comiste, sacale una foto o tocá +.</p>') +
    `<a class="boton-cat" href="#tabla_kcal"><b>Tabla de calorías</b><span>${(D.alimentos || []).length} alimentos</span></a>` +
    `<div class="atajos"><button class="exportar" id="limite">Límite diario: ${kcal(lim)} kcal</button></div>` +
    historialKcal(lim);
}
// Gráfico de barras por día (los últimos 14, hoy a la derecha). Con lim dibuja la raya del límite y pinta en rojo lo que se pasa.
// Tocar una barra muestra ese día abajo.
const GD = {};
function graficoDias(id, valorDe, { lim = 0, unidad = '', fmt = String, dias = 14 } = {}) {
  const fs = Array.from({ length: dias }, (_, i) => { const d = new Date(hoy() + 'T12:00Z'); d.setUTCDate(d.getUTCDate() - (dias - 1 - i)); return d.toISOString().slice(0, 10); });
  const ps = fs.map(f => ({ f, v: valorDe(f) })), max = Math.max(lim, ...ps.map(p => p.v), 1) * 1.1;
  const con = ps.filter(p => p.v > 0), prom = con.length ? con.reduce((s, p) => s + p.v, 0) / con.length : 0, pasados = lim ? con.filter(p => p.v > lim).length : 0;
  GD[id] = { ps, lim, unidad, fmt };
  const resumen = con.length ? `${con.length} de ${dias} días · promedio ${fmt(Math.round(prom))} ${unidad}${lim ? ` · ${pasados ? `te pasaste ${pasados} ${pasados === 1 ? 'día' : 'días'}` : 'ningún día pasado'}` : ''}` : `Sin nada anotado en los últimos ${dias} días.`;
  return `<div class="graf-dias">` +
    `<div class="gd-barras">${lim ? `<i class="gd-lim" style="bottom:${lim / max * 100}%"><span>límite ${fmt(lim)}</span></i>` : ''}` +
    ps.map((p, i) => `<button type="button" data-gd="${id}" data-i="${i}" class="${lim && p.v > lim ? 'pasado' : ''}${p.f === hoy() ? ' hoy' : ''}" aria-label="${esc(dia(p.f))}: ${fmt(p.v)} ${unidad}"><b style="height:${p.v ? Math.max(2, p.v / max * 100) : 0}%"></b></button>`).join('') + '</div>' +
    `<div class="gd-dias">${ps.map(p => `<span${p.f === hoy() ? ' class="hoy"' : ''}>${Number(p.f.slice(8))}</span>`).join('')}</div>` +
    `<p class="gd-info" id="${id}-info">${resumen}</p></div>`;
}
function verBarra(b) {
  const g = GD[b.dataset.gd], p = g?.ps[b.dataset.i]; if (!p) return;
  b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('elegida', x === b));
  const nd = p.f === hoy() ? 'hoy' : NOMBRE_DIA(p.f);
  $('#' + b.dataset.gd + '-info').innerHTML = `<b>${nd[0].toUpperCase() + nd.slice(1)} ${dia(p.f).slice(0, 5)}: ${g.fmt(p.v)} ${g.unidad}</b>` +
    (g.lim && p.v > g.lim ? ` · <span class="alerta">te pasaste ${g.fmt(p.v - g.lim)}</span>` : g.lim && p.v ? ` · sobraron ${g.fmt(g.lim - p.v)}` : '');
}
// Historial: cada día es un desplegable con sus comidas (desayuno, almuerzo…), que a su vez se despliegan.
// Lo que dejás abierto queda abierto mientras usás el programa.
const abiertos = new Set();
const NOMBRE_DIA = f => new Intl.DateTimeFormat('es-UY', { weekday: 'long', timeZone: 'UTC' }).format(new Date(f + 'T12:00Z'));
function historialKcal(lim) {
  // todos los días con algo anotado, hoy incluido (el más nuevo arriba)
  const dias = [...new Set(D.comidas.map(c => c.fecha))].sort().reverse();
  if (!dias.length) return '';
  return '<h2>Calorías por día</h2>' + graficoDias('gd-kcal', kcalDia, { lim, unidad: 'kcal', fmt: kcal }) +
    '<h2>Mis días · qué comí</h2>' + dias.map(f => {
    const del = D.comidas.filter(c => c.fecha === f), t = del.reduce((s, c) => s + Number(c.kcal), 0), k = 'dia-' + f, nd = f === hoy() ? 'hoy' : NOMBRE_DIA(f);
    const momentos = MOMENTOS.map(([m, nom]) => {
      const l = del.filter(c => (c.momento || 'otro') === m); if (!l.length) return '';
      const km = k + '-' + m, tm = l.reduce((s, c) => s + Number(c.kcal), 0);
      return `<details class="hist-momento" data-abre="${km}"${abiertos.has(km) ? ' open' : ''}><summary><b>${nom}</b><small>${l.map(c => c.comida).join(', ').slice(0, 60)}</small><span>${kcal(tm)} kcal</span></summary>` +
        l.map(c => `<div class="fila-comida"><button class="fila" data-comida="${esc(c.id)}"><span>${esc(c.comida)}<span class="sub">${esc([c.cantidad, c.estimado ? 'estimado' : ''].filter(Boolean).join(' · '))}</span></span><span>${kcal(c.kcal)}<span class="sub">kcal</span></span></button>` +
          `<button class="borrar-comida" data-borrar-comida="${esc(c.id)}" aria-label="Borrar ${esc(c.comida)}">✕</button></div>`).join('') + '</details>';
    }).join('');
    return `<details class="hist-dia" data-abre="${k}"${abiertos.has(k) ? ' open' : ''}><summary><b>${nd[0].toUpperCase() + nd.slice(1)} ${dia(f)}</b><small>${f === hoy() ? 'lo de este día' : hace(f)}</small>` +
      `<span class="${t > lim ? 'alerta' : 'ok-txt'}">${kcal(t)} kcal</span></summary>${momentos}</details>`;
  }).join('');
}
function resultadosKcal() {
  const q = llanoKcal(consultaKcal), l = (D.alimentos || []).filter(a => !q || llanoKcal(a.nombre).includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (!l.length) return '<p class="vacio">No está en la tabla. Tocá + para agregarlo.</p>';
  return l.map(a => `<button class="fila" data-alimento="${esc(a.id)}"><span>${esc(a.nombre)}<span class="sub">${esc(a.porcion)}</span></span><span>${kcal(a.kcal)}<span class="sub">kcal</span></span></button>`).join('');
}
const llanoKcal = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function vistaTablaKcal() {
  if (!D.alimentos) return faltaBase;
  return `<input type="search" id="qk" value="${esc(consultaKcal)}" placeholder="Buscar: milanesa, pan, asado…" autocomplete="off" aria-label="Buscar alimento">` +
    `<label class="boton-cat codigo-k"><b>🏷️ ¿No está? Sacale foto al código de barras</b><input class="foto-codigo" type="file" accept="image/*" capture="environment" hidden></label>` +
    '<p class="sub nota">Calorías por porción. Tocá uno para corregirlo.</p>' + `<div id="res-kcal">${resultadosKcal()}</div>`;
}
const MOMENTO = def => lista('momento', 'Comida', MOMENTOS).replace(`value="${def}"`, `value="${def}" selected`);
// Comida nueva: se elige de la tabla y las calorías se calculan solas por la cantidad (se pueden cambiar a mano).
function nuevaComida() {
  dialogo('¿Qué comiste?', campo('comida', 'Comida', 'required list="tabla-k" autocomplete="off" placeholder="Ej.: milanesa de carne"') +
    `<datalist id="tabla-k">${(D.alimentos || []).map(a => `<option value="${esc(a.nombre)}">${esc(a.porcion)} · ${kcal(a.kcal)} kcal</option>`).join('')}</datalist>` +
    '<p class="sub" id="porcion-k"></p>' + campo('cant', 'Cuántas porciones', 'type="number" step="0.25" min="0.25" value="1" inputmode="decimal" required') +
    campo('kcal', 'Calorías (total)', 'type="number" step="1" min="0" inputmode="numeric" required') + MOMENTO(diaKcal === hoy() ? momentoAhora() : 'almuerzo') + campo('fecha', 'Día', `type="date" value="${diaKcal}" max="${hoy()}" required`),
    [['Guardar', f => {
      const a = (D.alimentos || []).find(x => llanoKcal(x.nombre) === llanoKcal(f.comida)), n = Number(f.cant);
      return db.ins('comidas', { fecha: f.fecha, momento: f.momento, comida: f.comida.trim().slice(0, 120), cantidad: a ? (n === 1 ? a.porcion : String(n).replace('.', ',') + ' × ' + a.porcion) : (n === 1 ? null : String(n).replace('.', ',') + ' porciones'), kcal: Math.round(Number(f.kcal)), estimado: false });
    }, 'si']]);
  dlg.querySelector('form').dataset.calcular = '1';
}
// Foto del plato: el asistente dice qué hay y cuántas calorías; se revisa (tildar, cambiar números) y se guarda cada cosa como comida estimada. La foto no se guarda.
async function comidaDesdeFoto(archivo) {
  dialogo('Mirando el plato…', '<p>Un momento, estoy calculando las calorías.</p>', []);
  let r;
  try {
    if (PRUEBA) r = await new Promise(ok => setTimeout(() => ok({ platos: [{ comida: 'milanesa de carne', cantidad: '1 grande', kcal: 520 }, { comida: 'puré de papa', cantidad: '1 porción', kcal: 210 }, { comida: 'ensalada de tomate', cantidad: '1 porción chica', kcal: 40 }], nota: 'Inventado: en el modo de prueba no se mira la foto.' }), 900));
    else {
      const imagen = await achicarFoto(archivo);
      if (Date.now() > ses.vence) await auth('refresh_token', { refresh_token: ses.refresh });
      const res = await fetch(`${C.url}/functions/v1/bot?leer=comida`, { method: 'POST', headers: { apikey: C.anon, Authorization: 'Bearer ' + ses.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ imagen }) });
      r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'No se pudo mirar la foto (' + res.status + ').');
    }
  } catch (x) {
    dlg.close();
    return dialogo('No se pudo calcular', `<p class="alerta">${esc(x.message || 'Probá de nuevo.')}</p><p>Podés cargarlo a mano con el botón +.</p>`, []);
  }
  dlg.close();
  const filas = r.platos.map((p, i) => `<label class="plato-foto"><input type="checkbox" name="usar${i}" checked><span><b>${esc(p.comida)}</b><small>${esc(p.cantidad)}</small></span><input name="kcal${i}" type="number" min="0" step="1" inputmode="numeric" value="${p.kcal}" aria-label="Calorías de ${esc(p.comida)}"><em>kcal</em></label>`).join('');
  dialogo('Revisá y guardá', `<div id="platos-foto">${filas}</div><p class="kcal-foto">Total: <b id="total-foto">${kcal(r.total)}</b> kcal</p>` + (r.nota ? `<p class="sub">${esc(r.nota)}</p>` : '') +
    MOMENTO(diaKcal === hoy() ? momentoAhora() : 'almuerzo') + campo('fecha', 'Día', `type="date" value="${diaKcal}" max="${hoy()}" required`),
    [['Guardar', async f => {
      const elegidos = r.platos.map((p, i) => ({ ...p, kcal: Math.round(Number(f['kcal' + i]) || 0) })).filter((p, i) => f['usar' + i]);
      if (!elegidos.length) throw new Error('Tildá al menos una cosa.');
      for (const p of elegidos) await db.ins('comidas', { fecha: f.fecha, momento: f.momento, comida: p.comida, cantidad: p.cantidad || null, kcal: p.kcal, estimado: true });
    }, 'si']]);
  dlg.querySelector('form').dataset.fotoComida = '1';
  totalFoto();
}
const totalFoto = () => { let t = 0; dlg.querySelectorAll('.plato-foto').forEach(l => { if (l.querySelector('[type=checkbox]').checked) t += Number(l.querySelector('[type=number]').value) || 0; }); $('#total-foto').textContent = kcal(t); };
function calcularKcal() {
  const q = n => dlg.querySelector(`[name="${n}"]`), a = (D.alimentos || []).find(x => llanoKcal(x.nombre) === llanoKcal(q('comida').value));
  $('#porcion-k').textContent = a ? 'Porción: ' + a.porcion + ' · ' + kcal(a.kcal) + ' kcal' : '';
  if (a) q('kcal').value = Math.round(Number(a.kcal) * (Number(q('cant').value) || 1));
}
function editarComida(c) {
  dialogo('Editar comida', campo('comida', 'Comida', 'required maxlength="120"') + campo('cantidad', 'Cantidad') + campo('kcal', 'Calorías (total)', 'type="number" step="1" min="0" inputmode="numeric" required') + MOMENTO(c.momento || 'otro') + campo('fecha', 'Día', 'type="date" required'),
    [['Guardar cambios', f => db.upd('comidas', c.id, { comida: f.comida.trim(), cantidad: f.cantidad || null, kcal: Math.round(Number(f.kcal)), momento: f.momento, fecha: f.fecha, estimado: !!c.estimado && Math.round(Number(f.kcal)) === Math.round(Number(c.kcal)) }), 'si'], borrar('comidas', c.id)]);
  poner({ comida: c.comida, cantidad: c.cantidad, kcal: Math.round(Number(c.kcal)), fecha: c.fecha });
}
// previo: lo que trajo el código de barras (nombre, porción, calorías y una nota), para revisar antes de guardar
function formAlimento(a, previo) {
  dialogo(a ? 'Corregir alimento' : 'Alimento nuevo', (previo?.nota ? `<p class="sub">${esc(previo.nota)}</p>` : '') + campo('nombre', 'Nombre', 'required maxlength="60"') + campo('porcion', 'Porción', 'required maxlength="40" placeholder="Ej.: 1 unidad (60 g), 100 g, 1 plato"') + campo('kcal', 'Calorías de esa porción', 'type="number" step="1" min="0" inputmode="numeric" required'),
    [['Guardar', f => {
      const nombre = f.nombre.trim().toLowerCase(), otro = (D.alimentos || []).find(x => llanoKcal(x.nombre) === llanoKcal(nombre) && x.id !== a?.id);
      if (otro) throw new Error('Ya está en la tabla: ' + otro.nombre + '.');
      const datos = { nombre, porcion: f.porcion.trim(), kcal: Math.round(Number(f.kcal)) };
      return a ? db.upd('alimentos', a.id, datos) : db.ins('alimentos', datos);
    }, 'si'], ...(a ? [borrar('alimentos', a.id)] : [])]);
  if (a) poner({ nombre: a.nombre, porcion: a.porcion, kcal: Math.round(Number(a.kcal)) });
  else if (previo) poner({ nombre: previo.nombre || '', porcion: previo.porcion || '', kcal: previo.kcal ?? '' });
}
// ---------- Código de barras: foto del código de la bolsa → se busca el producto en Open Food Facts (base pública y gratis) ----------
// Solo viaja el número del código, nada tuyo. Si no está, se abre el formulario para completarlo mirando la tabla del paquete.
async function leerCodigo(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    // Android (Chrome) trae lector propio; en iPhone se usa ZXing, que se baja solo la primera vez
    if ('BarcodeDetector' in window) {
      const img = await createImageBitmap(archivo);
      const r = await new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }).detect(img).catch(() => []);
      if (r[0]?.rawValue) return r[0].rawValue;
    }
    if (!window.ZXing) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector de códigos. Revisá la conexión.')); document.head.append(s); });
    const r = await new ZXing.BrowserMultiFormatReader().decodeFromImageUrl(url).catch(() => null);
    return r?.getText?.() || r?.text || '';
  } finally { URL.revokeObjectURL(url); }
}
async function alimentoDesdeCodigo(archivo) {
  dialogo('Leyendo el código…', '<p>Un momento, estoy buscando el producto.</p>', []);
  let codigo = '', p = null;
  try {
    codigo = await leerCodigo(archivo);
    if (!codigo) { dlg.close(); return dialogo('No pude leer el código', '<p>Probá otra foto: con buena luz, el código derecho, entero y bien de cerca.</p><p>O cargalo a mano con los datos de la tabla del paquete.</p>', [['Cargar a mano', () => { setTimeout(() => formAlimento(null, { porcion: '100 g' })); }, 'si']]); }
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(codigo)}.json?fields=product_name,product_name_es,brands,serving_size,nutriments`);
    const j = await res.json().catch(() => ({}));
    if (j.status === 1) p = j.product;
  } catch (x) {
    dlg.close();
    return dialogo('No se pudo buscar', `<p class="alerta">${esc(x.message || 'Probá de nuevo.')}</p>`, []);
  }
  dlg.close();
  if (!p) return formAlimento(null, { porcion: '100 g', nota: `No encontré el código ${codigo} en la base de productos. Completalo mirando la tabla nutricional del paquete (calorías = «valor energético» en kcal).` });
  const n = p.nutriments || {}, nombre = [p.product_name_es || p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' ').toLowerCase().slice(0, 60);
  const porPorcion = n['energy-kcal_serving'] != null && p.serving_size;
  const kcal100 = n['energy-kcal_100g'] ?? (n['energy_100g'] != null ? n['energy_100g'] / 4.184 : null);
  formAlimento(null, {
    nombre, porcion: porPorcion ? String(p.serving_size).slice(0, 40) : '100 g',
    kcal: porPorcion ? Math.round(n['energy-kcal_serving']) : kcal100 != null ? Math.round(kcal100) : '',
    nota: `Código ${codigo}: lo encontré en la base de productos. Revisá el nombre y las calorías con el paquete antes de guardar.` + (kcal100 == null && !porPorcion ? ' No trae las calorías: ponelas a mano.' : ''),
  });
}
function cambiarLimite() {
  dialogo('Límite diario de calorías', campo('kcal', 'Calorías por día', 'type="number" step="50" min="800" max="6000" inputmode="numeric" required') + '<p class="sub">Si te pasás, el número se pone en rojo.</p>',
    [['Guardar', f => {
      const ya = D.ajustes.find(x => x.clave === 'limite_kcal'), valor = String(Math.round(Number(f.kcal)));
      return ya ? db.upd('ajustes', ya.id, { valor }) : db.ins('ajustes', { clave: 'limite_kcal', valor });
    }, 'si']]);
  poner({ kcal: limiteKcal() });
}

// ---------- Ejercicios: se elige músculo, lugar y tiempo; el asistente arma la rutina y se van tildando los hechos. Queda guardada en el teléfono. ----------
const MUSCULOS = [['piernas', 'Piernas'], ['glúteos', 'Glúteos'], ['espalda', 'Espalda'], ['pecho', 'Pecho'], ['hombros', 'Hombros'], ['brazos', 'Brazos'], ['abdomen', 'Abdomen'], ['cuerpo entero', 'Todo el cuerpo']];
let rutinaPedida = false, rutinaError = '', musculoVisto = null;
const leerLocal = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
let elegidoEj = leerLocal('ejercicio_elegido', { musculo: 'piernas', lugar: 'casa', minutos: 30 }), rutina = leerLocal('rutina', null);
const RUTINA_PRUEBA = { titulo: 'Piernas en casa (inventada)', calentamiento: '5 minutos de marcha en el lugar y círculos de rodilla y tobillo.', consejo: 'Mantené la espalda derecha y pará si sentís dolor en las rodillas.',
  ejercicios: [{ nombre: 'Sentadilla', series: 3, reps: '15', descanso: 60, como: 'Pies al ancho de los hombros, bajá como si te sentaras en una silla, rodillas hacia afuera.' }, { nombre: 'Estocadas', series: 3, reps: '10 por pierna', descanso: 60, como: 'Paso largo adelante, bajá la rodilla de atrás casi hasta el piso y volvé.' }, { nombre: 'Puente de glúteos', series: 3, reps: '15', descanso: 45, como: 'Boca arriba, rodillas dobladas, subí la cadera apretando la cola.' }, { nombre: 'Subir a una silla', series: 3, reps: '10 por pierna', descanso: 60, como: 'Subí con una pierna a una silla firme y bajá despacio.' }, { nombre: 'Pantorrillas', series: 3, reps: '20', descanso: 30, como: 'Parado, subí en puntas de pie y bajá lento, apoyado en la pared.' }] };
function vistaEjercicios() {
  const radios = (nombre, ops) => `<div class="seg filtro">${ops.map(([v, t]) => `<label><input type="radio" name="${nombre}" value="${v}"${String(elegidoEj[nombre]) === String(v) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  // al entrar no hay ningún grupo marcado: los ejercicios aparecen recién al tocar uno
  const musculos = `<div class="musculos">${MUSCULOS.map(([v, t]) => `<label><input type="radio" name="musculo" value="${v}"${musculoVisto === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const hechos = rutina ? rutina.ejercicios.filter(e => e.hecho).length : 0;
  const tarjetaRutina = !rutina ? '' : `<h2>${esc(rutina.titulo)} · ${hechos} de ${rutina.ejercicios.length} hechos</h2>` + (rutina.edad ? `<p class="sub nota">Armada para ${rutina.edad} años.</p>` : '') +
    (rutina.calentamiento ? `<p class="sub nota">🔥 Calentamiento: ${esc(rutina.calentamiento)}</p>` : '') +
    rutina.ejercicios.map((e, i) => `<label class="ejercicio${e.hecho ? ' hecho' : ''}"><input type="checkbox" data-ej="${i}"${e.hecho ? ' checked' : ''}><span><b>${esc(e.nombre)}</b><em>${e.series} × ${esc(e.reps)}${e.descanso ? ' · descanso ' + e.descanso + ' s' : ''}</em>${e.como ? `<small>${esc(e.como)}</small>` : ''}</span></label>`).join('') +
    (rutina.consejo ? `<p class="sub nota">💡 ${esc(rutina.consejo)}</p>` : '') + (hechos && hechos === rutina.ejercicios.length ? '<p class="ej-listo">🎉 ¡Rutina terminada!</p>' : '') +
    botonesCompartir('rutina');
  const e = edadEj();
  return (salud().nacimiento && e ? `<a class="edad-ej" href="#salud"><b>${e} años</b><span>· la rutina se arma para tu edad (sale de Salud)</span></a>`
    : `<h2>Tu edad</h2><label class="edad-ej"><input type="number" id="edad-ej" min="14" max="100" step="1" inputmode="numeric" value="${e || ''}" placeholder="Ej.: 60" aria-label="Tu edad"><span>años · la rutina se arma para tu edad</span></label>`) +
    '<h2>¿Qué querés entrenar?</h2>' + musculos +
    (!musculoVisto ? '<p class="sub nota">Tocá un grupo y aparecen tus ejercicios.</p>' + (rutinaError ? `<p class="alerta">${esc(rutinaError)}</p>` : '') :
      vistaBiblioteca() +
      `<h2>O que el asistente te arme una de ${esc(nombreMusculo(musculoVisto).toLowerCase())}</h2>` + radios('lugar', [['casa', 'En casa'], ['bandas', 'Con bandas'], ['gimnasio', 'Gimnasio']]) +
      radios('minutos', [[20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '1 hora']]) +
      `<button class="armar" id="armar-rutina"${rutinaPedida ? ' disabled' : ''}>${rutinaPedida ? 'Armando tu rutina…' : 'Armar rutina nueva'}</button>` +
      (rutinaError ? `<p class="alerta">${esc(rutinaError)}</p>` : '') +
      `<div id="rutina">${rutina && (rutina.musculo || musculoVisto) === musculoVisto ? tarjetaRutina : ''}</div>`) +
    vistaDiasEjercicio();
}
// ---------- Biblioteca: mis ejercicios por grupo muscular (los de las rutinas quedan solos, y se cargan a mano). Va en ajustes. ----------
const biblioteca = () => leerAjuste('ej_biblioteca', []) || [];
const nombreMusculo = m => (MUSCULOS.find(x => x[0] === m) || [m, m])[1];
function vistaBiblioteca() {
  if (!D.ajustes) return '';
  const m = elegidoEj.musculo, l = biblioteca().filter(x => x.musculo === m).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return `<div class="biblio"><div class="biblio-tit"><b>📚 Mis ejercicios de ${esc(nombreMusculo(m).toLowerCase())}</b><span>${l.length}</span></div>` +
    (l.length ? l.map(x => `<button class="fila" data-biblio="${esc(x.id)}"><span>${esc(x.nombre)}<span class="sub">${esc(x.peso || '')}</span></span><span>${esc([x.series ? x.series + ' ×' : '', x.reps].filter(Boolean).join(' '))}</span></button>`).join('')
      : '<p class="sub">Todavía no tenés ejercicios guardados de este grupo. Agregá los tuyos, o armá una rutina y quedan acá.</p>') +
    `<div class="atajos">${l.length ? `<button class="exportar" id="hacer-biblio">▶ Hacer estos (${l.length})</button>` : ''}<button class="exportar" id="nuevo-biblio">＋ Agregar ejercicio</button></div></div>`;
}
function formBiblio(x) {
  dialogo(x ? 'Editar ejercicio' : 'Ejercicio nuevo', campo('nombre', 'Ejercicio', 'required maxlength="80" placeholder="Ej.: Press de banca"') + lista('musculo', 'Grupo muscular', MUSCULOS) +
    '<div class="presion">' + campo('series', 'Series', 'type="number" min="1" max="10" step="1" inputmode="numeric"') + campo('reps', 'Repeticiones', 'maxlength="30" placeholder="Ej.: 12 o 30 s"') + '</div>' +
    campo('peso', 'Peso / carga (opcional)', 'maxlength="30" placeholder="Ej.: 20 kg"') + campo('como', 'Cómo se hace (opcional)', 'maxlength="200"'),
    [['Guardar', f => {
      const nuevo = { id: x?.id || Date.now().toString(36), nombre: f.nombre.trim(), musculo: f.musculo };
      for (const k of ['series', 'reps', 'peso', 'como']) { const v = String(f[k] || '').trim(); if (v) nuevo[k] = k === 'series' ? Number(v) : v; }
      const resto = biblioteca().filter(y => y.id !== nuevo.id);
      if (resto.some(y => y.musculo === nuevo.musculo && y.nombre.toLowerCase() === nuevo.nombre.toLowerCase())) throw new Error('Ya tenés ese ejercicio en ' + nombreMusculo(nuevo.musculo).toLowerCase() + '.');
      return ponerAjuste('ej_biblioteca', [...resto, nuevo]);
    }, 'si'], ...(x ? [['Borrar', async () => { if (!confirm(`¿Sacar «${x.nombre}» de la biblioteca?`)) return false; await ponerAjuste('ej_biblioteca', biblioteca().filter(y => y.id !== x.id)); }]] : [])]);
  poner(x ? { ...x, peso: x.peso || '', como: x.como || '', reps: x.reps || '', series: x.series || '' } : { musculo: elegidoEj.musculo });
}
// Los ejercicios de una rutina que armó el asistente se suman solos a la biblioteca (sin repetir).
async function guardarRutinaEnBiblioteca(r) {
  if (!D.ajustes || !r?.ejercicios?.length) return;
  const m = MUSCULOS.some(x => x[0] === r.musculo) ? r.musculo : elegidoEj.musculo, l = biblioteca();
  const nuevos = r.ejercicios.filter(e => e.nombre && !l.some(y => y.musculo === m && y.nombre.toLowerCase() === e.nombre.toLowerCase()))
    .map((e, i) => ({ id: Date.now().toString(36) + i, musculo: m, nombre: e.nombre, series: e.series || undefined, reps: e.reps || undefined, como: e.como || undefined }));
  if (nuevos.length) { await ponerAjuste('ej_biblioteca', [...l, ...nuevos]); await pintar(); }
}
// "Hacer estos": arma la rutina del día con los ejercicios guardados, para ir tildándolos.
function hacerBiblioteca() {
  const m = elegidoEj.musculo, l = biblioteca().filter(x => x.musculo === m);
  if (!l.length) return;
  rutina = { titulo: 'Mis ejercicios de ' + nombreMusculo(m).toLowerCase(), musculo: m, ejercicios: l.map(x => ({ nombre: x.nombre + (x.peso ? ' (' + x.peso + ')' : ''), series: x.series || 3, reps: x.reps || '12', como: x.como || '' })) };
  localStorage.setItem('rutina', JSON.stringify(rutina)); pintarEjercicios();
  document.getElementById('rutina')?.scrollIntoView({ behavior: 'smooth' });
}
// ---------- Mis días de ejercicio: al tildar, la rutina queda anotada en ese día con sus minutos (va en ajustes, ej_dias) ----------
const ejDias = () => leerAjuste('ej_dias', []) || [];
const minutosDia = f => ejDias().filter(x => x.fecha === f).reduce((s, x) => s + Number(x.minutos || 0), 0);
let colaEj = Promise.resolve();
function registrarEjercicio() {
  if (!D.ajustes || !rutina) return;
  const r = rutina, f = hoy(), hechos = r.ejercicios.filter(e => e.hecho);
  const reg = { rid: r.rid, fecha: f, titulo: r.titulo, musculo: r.musculo || elegidoEj.musculo, hechos: hechos.length, total: r.ejercicios.length,
    minutos: Math.round((r.minutos || elegidoEj.minutos || 30) * hechos.length / r.ejercicios.length), ejercicios: hechos.map(e => e.nombre) };
  colaEj = colaEj.then(async () => {
    const l = ejDias().filter(x => !(x.rid === reg.rid && x.fecha === f));
    await ponerAjuste('ej_dias', reg.hechos ? [...l, reg] : l);
    D.ajustes = await db.sel('ajustes');
    const y = window.scrollY; pintarEjercicios(); window.scrollTo(0, y);
  }).catch(fallo);
}
async function borrarEjDia(clave) {
  const [rid, f] = clave.split('|'), x = ejDias().find(x => x.rid === rid && x.fecha === f);
  if (!x || !confirm(`¿Borrar «${x.titulo}» del ${dia(f).slice(0, 5)}?`)) return;
  await ponerAjuste('ej_dias', ejDias().filter(y => y !== x));
  D.ajustes = await db.sel('ajustes');
  const y = window.scrollY; pintarEjercicios(); window.scrollTo(0, y);
}
function vistaDiasEjercicio() {
  if (!D.ajustes) return '';
  const l = ejDias(), dias = [...new Set(l.map(x => x.fecha))].sort().reverse();
  return (actividad().length ? '<h2>Pasos por día (iPhone)</h2>' + graficoDias('gd-pasos-ej', f => deActividad(f, 'pasos'), { unidad: 'pasos', fmt: n => Math.round(n).toLocaleString('es-UY') }) : '') +
    '<h2>Minutos de ejercicio por día</h2>' + graficoDias('gd-ej', minutosDia, { unidad: 'min' }) +
    (dias.length ? '<h2>Mis días de ejercicio</h2>' + dias.slice(0, 60).map(f => {
      const del = l.filter(x => x.fecha === f), k = 'ej-' + f, nd = f === hoy() ? 'hoy' : NOMBRE_DIA(f);
      return `<details class="hist-dia" data-abre="${k}"${abiertos.has(k) ? ' open' : ''}><summary><b>${nd[0].toUpperCase() + nd.slice(1)} ${dia(f)}</b><small>${esc(del.map(x => nombreMusculo(x.musculo)).join(', '))}</small><span class="ok-txt">${minutosDia(f)} min</span></summary>` +
        del.map(x => `<div class="fila-comida"><div class="fila"><span>${esc(x.titulo)}<span class="sub">${x.hechos} de ${x.total} hechos · ${esc((x.ejercicios || []).join(', '))}</span></span><span>${x.minutos}<span class="sub">min</span></span></div>` +
          `<button class="borrar-comida" data-borrar-ejdia="${esc(x.rid + '|' + x.fecha)}" aria-label="Borrar ${esc(x.titulo)}">✕</button></div>`).join('') + '</details>';
    }).join('') : '<p class="sub nota">Cuando tildes los ejercicios de una rutina, quedan anotados acá en ese día, con sus minutos.</p>');
}
const pintarEjercicios = () => { if (tab === 'ejercicios') main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + vistaEjercicios(); };
// ---------- Noticias de ganadería y frigoríficos: las trae el bot (Google Noticias por tema + precios de la semana de la ACG). ----------
// Los temas se pueden cambiar (ajustes noticias_temas); sin cambios usa los de fábrica del bot.
const TEMAS_FABRICA = ['Frigoríficos', 'Hacienda y precios', 'INAC y exportación', 'Gremiales y comunicados', 'MGAP y sanidad'];
let noticiasDatos = null, noticiasError = '', noticiasTema = '', resumenNot = null, pidiendoNot = false, noticiasCuando = 0;
const temasPropios = () => leerAjuste('noticias_temas', null);
const NOTICIAS_PRUEBA = () => {
  const h = n => new Date(Date.now() - n * 3600e3).toISOString();
  return { acg: { semana: 'N°51 (del 15/12/2026 - 21/12/2026)', precios: [['Novillo', 5.68], ['Vaca', 5.18], ['Vaquillona', 5.6]] }, temas: temasPropios()?.map(t => t.nombre) || TEMAS_FABRICA, noticias: [
    [2, 'Frigoríficos', 'FOICA anunció paros el 24 y 26 de diciembre en los frigoríficos (inventada)', 'uy press'], [5, 'MGAP y sanidad', 'Capacitación gratuita para productores en el control de la garrapata (inventada)', 'Todo El Campo'],
    [9, 'Frigoríficos', 'Pararán 24 horas el frigorífico de San José por el conflicto nacional (inventada)', 'San José Ahora'], [14, 'INAC y exportación', 'Consumo récord: 104 kilos de carne por habitante en 2026 (inventada)', 'Cadena del Mar'],
    [26, 'Hacienda y precios', 'Ganado gordo: mercado firme y leve mejora de precios (inventada)', 'Todo El Campo'], [30, 'Gremiales y comunicados', 'La Federación Rural pide reglas claras en el conflicto de la carne (inventada)', 'El Observador'],
    [50, 'INAC y exportación', 'El ganado de corral representará el 24% de la faena (inventada)', 'Blasina y Asociados'], [75, 'Frigoríficos', 'Reabrió un frigorífico en Paso de los Toros con 110 trabajadores (inventada)', 'GUB.UY'],
  ].map(([hs, tema, titulo, fuente]) => ({ fecha: h(hs), tema, titulo, fuente, link: 'https://news.google.com/' })) };
};
async function traerNoticiasApp(actualizar = false) {
  if (pidiendoNot || (noticiasDatos && !actualizar)) return;
  pidiendoNot = true; noticiasError = '';
  try { noticiasDatos = PRUEBA ? await new Promise(ok => setTimeout(() => ok(NOTICIAS_PRUEBA()), 500)) : await pedirAsistente({ temas: temasPropios(), actualizar }, 'noticias'); noticiasCuando = Date.now(); }
  catch (e) { noticiasError = e.message || 'No pude traer las noticias.'; }
  pidiendoNot = false;
  avisarUrgentes(); pintarUrgentes(); guardarUrgentes().catch(() => {}); // si falla, se guarda la próxima vez
  if (tab === 'noticias') pintarNoticias();
}
// ---------- Noticias urgentes: FOICA y paros en los frigoríficos (pedido del usuario). Recuadro rojo en Inicio y en Noticias hasta tocar «Ya lo vi». ----------
// Se busca al abrir el programa, al volver y cada media hora mientras está abierto. Con el programa cerrado no avisa: eso lo tendría que mandar el bot.
const llano = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esUrgente = n => {
  const t = llano(n.titulo);
  return /\bfoica\b|federacion obrera de la industria de la carne/.test(t) ||
    (/\b(paros?|paran|pararan|paraliza\w*|huelga|medidas? de (fuerza|lucha)|conflicto|ocupa(n|cion|ron)|detencion de (tareas|actividades))\b/.test(t) && /frigorific|industria de la carne|industria carnica|\bfaena\b/.test(t));
};
const claveUrgente = n => llano(n.titulo).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 90);
const leerLista = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
const guardarLista = (k, l) => { try { localStorage.setItem(k, JSON.stringify(l.slice(-200))); } catch { /* sin lugar: se vuelve a mostrar */ } };
function urgentes() {
  const vistas = new Set(leerLista('urgentes_vistas')), ya = new Set();
  return (noticiasDatos?.noticias || []).filter(n => {
    const k = claveUrgente(n);
    if (!esUrgente(n) || !n.fecha || Date.now() - new Date(n.fecha) > 3 * 864e5 || vistas.has(k) || ya.has(k)) return false;
    ya.add(k); return true;
  }).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}
function cajaUrgentes() {
  const l = urgentes(); if (!l.length) return '';
  return `<div class="alerta-salud urgentes" role="alert"><b>🚨 Urgente: FOICA y paros</b>` + l.slice(0, 3).map(n => filaNoticia(n)).join('') +
    (l.length > 3 ? `<small>Y ${l.length - 3} más en Noticias.</small>` : '') + '<button type="button" id="urgentes-vistas"><span>✓ Ya lo vi (queda guardado en Avisos)</span></button></div>';
}
// Quedan guardadas en Avisos (ajustes noticias_urgentes, en la nube) aunque se toque «Ya lo vi», para volver a verlas después
const urgentesGuardados = () => (leerAjuste('noticias_urgentes', []) || []).filter(n => !n.borrada).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
let guardandoUrgentes = false;
async function guardarUrgentes() {
  if (guardandoUrgentes || !D.ajustes) return;
  const l = leerAjuste('noticias_urgentes', []) || [], ya = new Set(l.map(n => n.k)), nuevas = [];
  for (const n of noticiasDatos?.noticias || []) {
    const k = claveUrgente(n);
    if (esUrgente(n) && n.fecha && !ya.has(k)) { ya.add(k); nuevas.push({ k, titulo: n.titulo, link: n.link, fuente: n.fuente, fecha: n.fecha }); }
  }
  if (!nuevas.length) return;
  guardandoUrgentes = true;
  try {
    await ponerAjuste('noticias_urgentes', [...l, ...nuevas].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).slice(-100));
    D.ajustes = await db.sel('ajustes');
    if (tab === 'avisos') pintarAvisos();
  } finally { guardandoUrgentes = false; }
}
function cajaUrgentesGuardados() {
  const l = urgentesGuardados(), k = 'urgentes-guardados';
  return `<details class="hist-dia guardados" data-abre="${k}"${abiertos.has(k) ? ' open' : ''}><summary><b>🚨 FOICA y paros</b><small>${l.length ? 'Última: ' + dia(DIA_UY(l[0].fecha)) : 'Todavía no hay ninguna guardada'}</small><span>${l.length}</span></summary>` +
    (l.map(n => `<div class="fila-comida">${filaNoticia(n)}<button class="borrar-comida" data-borrar-urgente="${esc(n.k)}" aria-label="Borrar ${esc(n.titulo)}">✕</button></div>`).join('') || '<p class="sub nota">Cuando salga una noticia de la FOICA o de un paro en los frigoríficos, queda guardada acá.</p>') + '</details>';
}
const pintarAvisos = () => { if (tab === 'avisos') { const y = window.scrollY; main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + VISTAS.avisos(); window.scrollTo(0, y); } };
async function borrarUrgente(k) {
  if (!confirm('¿Borrar esta noticia de Avisos?')) return;
  await ponerAjuste('noticias_urgentes', (leerAjuste('noticias_urgentes', []) || []).map(n => n.k === k ? { ...n, borrada: true } : n));
  D.ajustes = await db.sel('ajustes'); pintarAvisos();
}
const pintarUrgentes = () => { const el = $('#urgentes'); if (el) el.innerHTML = cajaUrgentes(); };
// Notificación del teléfono (si los avisos están activados), una sola vez por noticia
async function avisarUrgentes() {
  const avisadas = leerLista('urgentes_avisadas'), l = urgentes().filter(n => !avisadas.includes(claveUrgente(n)));
  if (PRUEBA || !l.length || !('Notification' in window) || Notification.permission !== 'granted') return;
  guardarLista('urgentes_avisadas', [...avisadas, ...l.map(claveUrgente)]);
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.showNotification('🚨 Urgente: FOICA y paros', { body: l[0].titulo + (l.length > 1 ? ` (y ${l.length - 1} más)` : ''), icon: 'icono-192.png', badge: 'icono-192.png', tag: 'urgentes', renotify: true, data: { url: '#noticias' } });
  } catch { /* queda el recuadro rojo */ }
}
const buscarUrgentes = () => { if (Date.now() - noticiasCuando > 1_800_000) traerNoticiasApp(true); else { pintarUrgentes(); guardarUrgentes().catch(() => {}); } };
const pintarNoticias = () => { if (tab === 'noticias') { const y = window.scrollY; main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + vistaNoticias(); window.scrollTo(0, y); } };
const HORA_UY = new Intl.DateTimeFormat('es-UY', { timeZone: 'America/Montevideo', hour: '2-digit', minute: '2-digit', hour12: false });
const DIA_UY = f => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo' }).format(new Date(f));
// El texto del asistente, una noticia por bloque: el título en negrita en su renglón y abajo el resto.
// El título es lo que venga entre ** **, o lo de antes de los dos puntos, o la primera oración.
function notasResumen(texto, respuesta = false) {
  const marca = /^\s*(?:[•●▪*–-]\s+|\d{1,2}[.)]\s+|#+\s+|\*\*)/;
  const lineas = String(texto).replace(/\s+(?=[•●▪]\s)/g, '\n').split('\n').map(x => x.trim()).filter(Boolean);
  const conMarca = lineas.some(x => marca.test(x)), notas = [];
  for (const x of lineas) {
    if (!conMarca || marca.test(x)) notas.push({ x, suelta: !conMarca && respuesta });
    else if (notas.length && !notas.at(-1).suelta) notas.at(-1).x += '\n' + x;
    else notas.push({ x, suelta: true });
  }
  const limpio = t => esc(t.replace(/\*\*/g, '').trim());
  return notas.map(({ x, suelta }) => {
    if (suelta) return `<p>${limpio(x)}</p>`;
    x = x.replace(/^\s*(?:[•●▪*–-]\s+|\d{1,2}[.)]\s+|#+\s+)/, '');
    const m = x.match(/^\*\*(.+?)\*\*[:.]?\s*([\s\S]*)$/) || x.match(/^([^\n]+)\n([\s\S]+)$/) || x.match(/^([^:.]{4,90}):\s+([\s\S]+)$/) || x.match(/^(.+?[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])([\s\S]+)$/);
    const titulo = limpio(m ? m[1] : x).replace(/[:.]$/, ''), resto = m ? limpio(m[2]) : '';
    return `<div class="nota-res"><b class="titulo-not">${titulo}</b>${resto ? `<p>${resto[0].toUpperCase() + resto.slice(1)}</p>` : ''}</div>`;
  }).join('');
}
function vistaNoticias() {
  const d = noticiasDatos;
  const acg = d?.acg ? `<a class="acg" href="https://acg.com.uy/ganado-gordo/" target="_blank" rel="noopener noreferrer"><small>Ganado gordo · ACG · semana ${esc(d.acg.semana)}</small>` +
    `<span class="acg-precios">${d.acg.precios.map(([c, v]) => `<span>${esc(c)}<b>${String(v.toFixed(2)).replace('.', ',')}</b></span>`).join('')}</span><small>US$ por kilo en cuarta balanza · tocá para ver todas las categorías</small></a>` : '';
  const buscador = `<form class="forma-gasto buscar-not" id="buscar-not" style="--t:var(--acento)"><span>✦</span><b>Buscar con IA</b><small>Una palabra, un tema o una pregunta: «precio del ternero», «Las Moras», «¿hay aftosa?»</small>` +
    `<div class="fila-buscar"><input name="q" type="search" maxlength="120" required placeholder="¿Qué querés buscar?" value="${esc(busquedaNot?.pregunta || '')}" autocomplete="off" aria-label="Qué buscar"><button>${busquedaNot?.estado === 'buscando' ? '…' : 'Buscar'}</button></div></form>`;
  if (busquedaNot) return acg + buscador + vistaBusquedaNot();
  if (!d) return noticiasError ?`<p class="alerta">${esc(noticiasError)}</p><div class="atajos"><button class="exportar" id="noticias-actualizar">↻ Probar de nuevo</button></div>` : '<p class="vacio">Buscando las noticias de ganadería y frigoríficos…</p>';
  const temas = d.temas || [], l = d.noticias.filter(n => !noticiasTema || n.tema === noticiasTema);
  const chips = `<div class="chips-not">${[['', 'Todas', d.noticias.length], ...temas.map(t => [t, t, d.noticias.filter(n => n.tema === t).length])].map(([v, t, n]) =>
    `<label><input type="radio" name="tema-not" value="${esc(v)}"${noticiasTema === v ? ' checked' : ''}><span>${esc(t)} <small>${n}</small></span></label>`).join('')}</div>`;
  const resumen = resumenNot === 'pidiendo' ? '<p class="sub nota">✦ Leyendo los títulos para resumirte la semana…</p>'
    : resumenNot ? `<div class="resumen-not"><b>✦ Lo más importante de la semana</b>${notasResumen(resumenNot)}</div>`
    : `<button class="forma-gasto" id="noticias-resumen" style="--t:var(--acento)"><span>✦</span><b>Resumen de la semana</b><small>El asistente te cuenta en 5 renglones lo más importante</small></button>`;
  const h = hoy(), ayer = sumarDias(h, -1);
  let grupo = '';
  const lista = l.map(n => {
    const f = n.fecha ? DIA_UY(n.fecha) : '', g = f === h ? 'Hoy' : f === ayer ? 'Ayer' : 'Antes';
    const cab = g !== grupo ? (grupo = g, `<h2>${g}</h2>`) : '';
    const cuando = !f ? '' : f === h || f === ayer ? HORA_UY.format(new Date(n.fecha)) : dia(f).slice(0, 5);
    return cab + `<a class="fila noticia" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer"><span><b class="titulo-not">${esc(n.titulo)}</b><span class="sub">${esc([n.fuente, cuando, noticiasTema ? '' : n.tema].filter(Boolean).join(' · '))}</span></span></a>`;
  }).join('');
  return cajaUrgentes() + acg + buscador + resumen + chips + (lista || `<p class="vacio">No hay noticias de este tema ${(d.propios || []).includes(noticiasTema) ? 'en el último mes' : 'en la última semana'}.</p>`) +
    (noticiasTema && (d.propios || []).includes(noticiasTema) && lista ? '<p class="sub nota">Tus temas propios muestran el último mes; los de siempre, la última semana.</p>' : '') +
    (noticiasError ? `<p class="alerta">${esc(noticiasError)}</p>` : '') +
    `<div class="atajos"><button class="exportar" id="noticias-actualizar">${pidiendoNot ? 'Actualizando…' : '↻ Actualizar'}</button><button class="exportar" id="noticias-temas">✎ Mis temas</button></div>`;
}
// Resultado del buscador con IA: la respuesta, las notas encontradas y el botón para guardarlo como categoría
let busquedaNot = null;
const filaNoticia = (n, conTema) => {
  const f = n.fecha ? DIA_UY(n.fecha) : '', cuando = !f ? '' : f === hoy() || f === sumarDias(hoy(), -1) ? (f === hoy() ? 'hoy ' : 'ayer ') + HORA_UY.format(new Date(n.fecha)) : dia(f);
  return `<a class="fila noticia" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer"><span><b class="titulo-not">${esc(n.titulo)}</b><span class="sub">${esc([n.fuente, cuando, conTema ? n.tema : ''].filter(Boolean).join(' · '))}</span></span></a>`;
};
function vistaBusquedaNot() {
  const b = busquedaNot, volver = '<div class="atajos"><button class="exportar" id="cerrar-busqueda">‹ Volver a mis noticias</button>';
  if (b.estado === 'buscando') return `<p class="sub nota">✦ Buscando «${esc(b.pregunta)}»…</p>`;
  if (b.error) return `<p class="alerta">${esc(b.error)}</p>` + volver + '</div>';
  const yaEsta = (temasPropios() || []).some(t => t.nombre === b.tema);
  return (b.respuesta ? `<div class="resumen-not"><b>✦ ${esc(b.pregunta)}</b>${notasResumen(b.respuesta, true)}</div>` : '') +
    (b.noticias.length ? `<h2>${b.noticias.length} ${b.noticias.length > 1 ? 'notas' : 'nota'} · últimos ${b.dias} días</h2>` + b.noticias.map(n => filaNoticia(n)).join('') : '') +
    volver + (b.noticias.length ? `<button class="exportar" id="guardar-busqueda"${yaEsta ? ' disabled' : ''}>${yaEsta ? '★ Ya es categoría' : '★ Guardar como categoría'}</button>` : '') + '</div>';
}
async function buscarNoticiasApp(pregunta) {
  busquedaNot = { pregunta, estado: 'buscando' }; pintarNoticias();
  try {
    const r = PRUEBA ? await new Promise(ok => setTimeout(() => ok({ tema: 'Precio del ternero', buscar: 'ternero precio Uruguay', dias: 14, respuesta: '• Los terneros están cada vez más caros mientras el gordo baja un poco (inventado).\n• En los remates de fin de año se vendió casi toda la oferta.',
      noticias: [[3, '¿Negocio ganadero en dos velocidades? Récord exportador y terneros cada vez más caros (inventada)', 'Blasina y Asociados'], [20, 'Pantalla Uruguay vendió el 90% de la consignación (inventada)', 'Todo El Campo'], [60, 'Con 5.700 cabezas, Lanser cerró el año (inventada)', 'El País Rural']].map(([hs, titulo, fuente]) => ({ titulo, fuente, fecha: new Date(Date.now() - hs * 3600e3).toISOString(), link: 'https://news.google.com/', tema: 'Precio del ternero' })) }), 900))
      : await pedirAsistente({ buscar: pregunta }, 'noticias');
    busquedaNot = { ...r, pregunta, estado: 'listo' };
  } catch (e) { busquedaNot = { pregunta, estado: 'listo', error: e.message || 'No pude buscar ahora.' }; }
  pintarNoticias();
}
async function guardarBusquedaNot() {
  const b = busquedaNot, actuales = temasPropios() || TEMAS_FABRICA.map(n => ({ nombre: n, fabrica: true }));
  if (actuales.length >= 10) return alert('Ya tenés 10 temas. Sacá alguno en «Mis temas» para agregar este.');
  await ponerAjuste('noticias_temas', [...actuales, { nombre: b.tema, buscar: b.buscar }]);
  busquedaNot = null; noticiasDatos = null; resumenNot = null; noticiasTema = b.tema;
  await pintar();
}
async function resumirNoticiasApp() {
  resumenNot = 'pidiendo'; pintarNoticias();
  try {
    const l = noticiasDatos.noticias.slice(0, 60).map(({ titulo, fuente, fecha, tema }) => ({ titulo, fuente, fecha, tema }));
    resumenNot = PRUEBA ? await new Promise(ok => setTimeout(() => ok('• FOICA paraliza los frigoríficos el 24 y 26 de diciembre (inventado).\n• El ganado gordo sigue firme: novillo 5,68 en la ACG.\n• Consumo récord de carne en 2026.\n• Más faena de ganado de corral.'), 900)) : (await pedirAsistente({ resumen: true, noticias: l }, 'noticias')).resumen;
  } catch (e) { resumenNot = null; noticiasError = e.message; }
  pintarNoticias();
}
// Mis temas: quitar los que no interesan y agregar otros (un frigorífico, una zona, una raza…)
function formTemasNoticias() {
  const actuales = temasPropios() || TEMAS_FABRICA.map(n => ({ nombre: n, fabrica: true }));
  dialogo('Mis temas de noticias', '<p class="sub">Destildá los que no te interesan. Para agregar uno, escribí qué buscar (ej.: Frigorífico Tacuarembó, Hereford, remates Durazno).</p>' +
    actuales.map((t, i) => `<label class="tema-not"><input type="checkbox" name="t${i}" checked> ${esc(t.nombre)}</label>`).join('') +
    campo('nuevo', 'Agregar un tema', 'maxlength="40" placeholder="Ej.: Frigorífico Tacuarembó"'),
    [['Guardar', f => {
      const quedan = actuales.filter((t, i) => f['t' + i]), nuevo = String(f.nuevo || '').trim();
      if (nuevo) quedan.push({ nombre: nuevo, buscar: `"${nuevo.replace(/"/g, '')}" Uruguay` });
      if (!quedan.length) throw new Error('Dejá al menos un tema.');
      noticiasDatos = null; resumenNot = null; noticiasTema = '';
      // los de fábrica viajan solo con el nombre: el bot sabe qué buscar para cada uno
      return ponerAjuste('noticias_temas', quedan.length === TEMAS_FABRICA.length && quedan.every(t => t.fabrica) ? null : quedan.map(t => t.fabrica ? { nombre: t.nombre, fabrica: true } : t));
    }, 'si'], ['De fábrica', () => { noticiasDatos = null; resumenNot = null; noticiasTema = ''; return ponerAjuste('noticias_temas', null); }]]);
}
main.addEventListener('click', e => {
  if (e.target.closest('#noticias-actualizar')) { resumenNot = null; traerNoticiasApp(true); return pintarNoticias(); }
  const bu = e.target.closest('[data-borrar-urgente]'); if (bu) return borrarUrgente(bu.dataset.borrarUrgente).catch(fallo);
  if (e.target.closest('#urgentes-vistas')) { guardarLista('urgentes_vistas', [...leerLista('urgentes_vistas'), ...urgentes().map(claveUrgente)]); pintarUrgentes(); return pintarNoticias(); }
  if (e.target.closest('#noticias-resumen')) return resumirNoticiasApp();
  if (e.target.closest('#noticias-temas')) return formTemasNoticias();
  if (e.target.closest('#cerrar-busqueda')) { busquedaNot = null; return pintarNoticias(); }
  if (e.target.closest('#guardar-busqueda')) return guardarBusquedaNot().catch(fallo);
});
main.addEventListener('submit', e => { if (e.target.id === 'buscar-not') { e.preventDefault(); const q = e.target.q.value.trim(); if (q && busquedaNot?.estado !== 'buscando') buscarNoticiasApp(q); } });
main.addEventListener('change', e => { if (e.target.name === 'tema-not') { noticiasTema = e.target.value; pintarNoticias(); } });
// ---------- Clima: la lluvia de cada campo. Campos y registros van en ajustes (clima_campos, clima_lluvias), en la nube y privados. ----------
// Van separadas y sin mezclarse: «Medición manual» (lo que carga el usuario) y «Jefatura» (Pluviómetro Departamental, por Durazno Digital). Open-Meteo quedó nada más que para el pronóstico (pedido del usuario).
let periodoClima = 'hoy', mesClima = hoy().slice(0, 7);
const camposClima = () => leerAjuste('clima_campos', []) || [];
const lluvias = () => leerAjuste('clima_lluvias', []) || [];
const mmTxt = v => (Math.round(v * 10) / 10).toLocaleString('es-UY') + ' mm';
// Campos «solo automático» (sin medidor): no muestran mediciones a mano; cada día vale lo de Durazno Digital; si no lo publicó, queda sin dato. Se cambia en «Editar campo»; San Jorge y Las Minas vienen así (pedido del usuario).
const soloAuto = c => !!c && (c.solo_auto ?? /\b(san jorge|las minas|minas)\b/i.test(c.nombre || ''));
const delCampo = id => soloAuto(camposClima().find(c => c.id === id)) ? [] : lluvias().filter(x => x.campo === id && !['auto', 'diario', 'diario_ant'].includes(x.origen)); // lo de la Jefatura va aparte; lo anotado antes desde Open-Meteo ('auto') queda guardado pero no cuenta
const mmEntre = (id, desde, hasta) => delCampo(id).filter(x => x.fecha >= desde && x.fecha <= hasta).reduce((s, x) => s + Number(x.mm || 0), 0);
const ORIGEN = { mano: 'medición manual', foto: 'medición manual (foto)', auto: 'automático (Open-Meteo)', mail: 'por mail', radio: 'lista de la radio', diario: 'Jefatura', inumet: 'Atlántida (Inumet)', diario_ant: 'Durazno Digital (otra localidad)' };
// San Luis no tiene medidor oficial y la Jefatura es de Durazno: ahí va, en lugar de la Jefatura, lo que mide Inumet en Atlántida (a unos 15 km).
// Lo guarda el servidor cada hora en el ajuste clima_inumet ({dias: {fecha: {mm, h}}}, h = horas con dato). Se cambia en «Editar campo».
const cercaAtlantida = c => conUbicacion(c) && Math.hypot((c.lat + 34.78) * 111, (c.lon + 55.753) * 91) < 25;
const conInumet = c => !!c && (c.inumet ?? (cercaAtlantida(c) || (!conUbicacion(c) && /\bsan luis\b/i.test(c.nombre || ''))));
const diasInumet = () => leerAjuste('clima_inumet', null)?.dias || {};
const fuenteAuto = c => conInumet(c) ? ORIGEN.inumet : 'Jefatura';
let inumetPedido = 0;
async function traerInumet() {
  if (PRUEBA || Date.now() - inumetPedido < 1_800_000 || !camposClima().some(conInumet)) return;
  inumetPedido = Date.now();
  try {
    const { cambios } = await pedirAsistente({}, 'lluvia_inumet');
    if (cambios) { D.ajustes = await db.sel('ajustes'); pintarClima(); }
  } catch { inumetPedido = Date.now() - 1_500_000; /* no contestó: se prueba en 5 minutos; queda a la vista lo guardado */ }
}
// Lluvias de Durazno Digital (Pluviómetro Departamental): una vez cada media hora al entrar a Clima. Se guarda aparte: lo medido por el usuario no se toca.
let diarioPedido = 0;
// Partes de la Jefatura publicados por varios medios (Durazno Hoy, Infopráctica, Durazno Digital), en texto o como foto: están en partes-lluvia.json. Fecha = día del parte (corte a las 7:00).
// Solo completan el día que no tenga dato de la Jefatura. El servidor lee solo el texto de Durazno Digital.
let PARTES = [];
function partesDe(c) {
  const limpio = t => llano(t).replace(/[^a-z0-9]+/g, ' ').trim();
  const lug = limpio(c.localidad || c.nombre), esDe = n => { const k = limpio(n); return !!lug && (` ${lug} `.includes(` ${k} `) || (k.startsWith('ciudad durazno') && /^(ciudad (de )?)?durazno( y (sta|santa) bernardina)?$|^santa bernardina$/.test(lug))); };
  return PARTES.flatMap(p => Object.entries(p.mm).filter(([n]) => esDe(n)).map(([n, mm]) => ({ campo: c.id, fecha: p.fecha, mm, nota: [n, p.medio, p.nota].filter(Boolean).join(' · ') })));
}
// Una sola vez: Las Minas no sale en las listas y toma el dato de Carlos Reyles, el pueblo más cercano (pedido del usuario). Después se cambia en «Editar campo».
// Lo que hubiera de Durazno Digital de antes no era de Carlos Reyles: se guarda aparte y no cuenta.
let ubicandoMinas = false;
async function localidadLasMinas() {
  const c = camposClima().find(x => /\blas minas\b/i.test(x.nombre || '') && !x.localidad_inicial);
  if (!c || ubicandoMinas) return;
  ubicandoMinas = true;
  try {
    if (!/^carlos reyles$/i.test(c.localidad || '') && lluvias().some(x => x.campo === c.id && x.origen === 'diario'))
      await ponerAjuste('clima_lluvias', lluvias().map(x => x.campo === c.id && x.origen === 'diario' ? { ...x, origen: 'diario_ant' } : x));
    await ponerAjuste('clima_campos', camposClima().map(x => x.id === c.id ? { ...x, localidad: 'Carlos Reyles', localidad_inicial: true } : x));
    D.ajustes = await db.sel('ajustes'); // lo que sigue tiene que partir de lo recién guardado
    pintarClima();
  } finally { ubicandoMinas = false; }
}
async function traerLluviaDiario() {
  if (PRUEBA || Date.now() - diarioPedido < 1_800_000 || !camposClima().length) return;
  diarioPedido = Date.now();
  try {
    PARTES = await fetch('partes-lluvia.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : PARTES).catch(() => PARTES);
    const { registros: delServidor = [] } = await pedirAsistente({}, 'lluvia_diario').catch(() => ({}));
    const l = [...lluvias()]; let nuevos = 0;
    // el diario a veces publica el parte al día siguiente: el mismo dato con fecha un día después es el mismo parte
    const hay = (a, n) => a.some(x => x.campo === n.campo && (x.fecha === n.fecha || (x.fecha === sumarDias(n.fecha, 1) && Number(x.mm) === n.mm && !PARTES.some(p => p.fecha === x.fecha)))), guardados = l.filter(x => x.origen === 'diario');
    const registros = [...delServidor, ...camposClima().flatMap(partesDe).filter(n => !hay(guardados, n) && !hay(delServidor, n))];
    for (const n of registros) {
      const delDia = l.filter(x => x.campo === n.campo && x.fecha === n.fecha && x.origen === 'diario');
      if (delDia.some(x => Number(x.mm) === Number(n.mm))) continue;
      for (const x of delDia) l.splice(l.indexOf(x), 1);
      l.push({ id: 'ld' + Date.now().toString(36) + nuevos, campo: n.campo, fecha: n.fecha, mm: Number(n.mm), origen: 'diario', nota: String(n.nota || '').slice(0, 80) }); nuevos++;
    }
    if (nuevos) { await ponerAjuste('clima_lluvias', l); D.ajustes = await db.sel('ajustes'); pintarClima(); }
  } catch { /* sin conexión o el diario no contestó: se prueba la próxima vez */ }
}
const finDeMes = m => { const [a, b] = m.split('-').map(Number); return m + '-' + String(new Date(Date.UTC(a, b, 0)).getUTCDate()).padStart(2, '0'); };
const conUbicacion = c => c && c.lat != null && c.lon != null;
// Semana = últimos 7 días; Mes = el mes elegido, día por día; Año = últimos 12 meses
function puntosClima() {
  if (periodoClima === 'hoy') return [{ f: hoy(), desde: hoy(), hasta: hoy(), etiqueta: 'hoy' }];
  if (periodoClima === 'anio') { const ms = []; let m = hoy().slice(0, 7); for (let i = 0; i < 12; i++) { ms.unshift(m); m = mesAnterior(m); } return ms.map(m => ({ f: m, desde: m + '-01', hasta: finDeMes(m), etiqueta: MESES[Number(m.slice(5)) - 1] })); }
  const dias = periodoClima === 'semana' ? Array.from({ length: 7 }, (_, i) => sumarDias(hoy(), i - 6)) : Array.from({ length: Number(finDeMes(mesClima).slice(8)) }, (_, i) => mesClima + '-' + String(i + 1).padStart(2, '0'));
  return dias.map(f => ({ f, desde: f, hasta: f, etiqueta: String(Number(f.slice(8))) }));
}
// Lluvia automática de cada campo: la de la Jefatura (lo que publicó Durazno Digital) o, en San Luis, la de Inumet en Atlántida. Sin ningún dato en el período devuelve null (no es lo mismo que 0 mm).
const diarioDe = id => conInumet(camposClima().find(c => c.id === id)) ? Object.fromEntries(Object.entries(diasInumet()).map(([f, d]) => [f, Number(d.mm) || 0])) : Object.fromEntries(lluvias().filter(x => x.campo === id && x.origen === 'diario').map(x => [x.fecha, Number(x.mm) || 0]));
const autoEntre = (id, desde, hasta) => { const l = Object.entries(diarioDe(id)).filter(([f]) => f >= desde && f <= hasta); return l.length ? l.reduce((t, [, v]) => t + v, 0) : null; };
// Pronóstico de Yr y Open-Meteo. Se vuelve a pedir (al entrar a Clima o al volver al programa) si cambió el día o pasó una hora; mientras tanto queda a la vista lo anterior.
const PRON_VISTO = {}, PRON_PIDE = {};
async function traerPronostico(c) {
  if (!conUbicacion(c)) return;
  const q = `latitude=${c.lat}&longitude=${c.lon}&daily=precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,weather_code&timezone=America%2FMontevideo`, visto = PRON_VISTO[c.id];
  if (PRON_PIDE[c.id] === q || (PRON[c.id] && visto?.dia === hoy() && Date.now() - visto.t < 3_600_000)) return;
  PRON_PIDE[c.id] = q;
  const pedir = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  // van los dos, Yr y Open-Meteo, uno debajo del otro (pedido del usuario)
  const [yr, nuevo] = await Promise.all([pedir(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${Number(c.lat).toFixed(4)}&lon=${Number(c.lon).toFixed(4)}`), pedir(`https://api.open-meteo.com/v1/forecast?${q}&forecast_days=8&models=icon_seamless`)]);
  if (PRON_PIDE[c.id] !== q) return; // mientras tanto se cambió la ubicación: vale el otro pedido
  delete PRON_PIDE[c.id];
  if (nuevo) PRON_VISTO[c.id] = { dia: hoy(), t: Date.now() - (yr ? 0 : 3_300_000) }; // sin Yr se reintenta a los 5 minutos
  const dd = nuevo?.daily;
  let py = null; try { py = yr && pronosticoYr(yr); } catch { /* respuesta rara: queda el otro */ }
  const om = dd ? dd.time.map((f, i) => ({ f, mm: dd.precipitation_sum[i] ?? 0, prob: dd.precipitation_probability_max?.[i], max: dd.temperature_2m_max?.[i], min: dd.temperature_2m_min?.[i], cod: dd.weather_code?.[i] })).filter(p => p.f >= hoy()).slice(0, 7) : null;
  PRON[c.id] = { yr: py?.length ? py : PRON[c.id]?.yr, om: om || PRON[c.id]?.om };
  if ((tab === 'clima_campo' && campoSel === c.id) || tab === 'clima') pintarClima();
}
// ---------- Pronóstico de 7 días por campo (Yr, el servicio del tiempo de Noruega, y Open-Meteo, por la ubicación del campo) ----------
const PRON = {};
const pronDe = (c, de) => (PRON[c.id]?.[de] || []).filter(x => x.f >= hoy()); // sin los días que ya pasaron, si quedó de un pedido viejo
// Yr da la lluvia por hora los primeros días y después cada 6 horas (y en el cambio se pisan): se reparte por hora para sumar bien cada día de Uruguay (UTC-3).
function pronosticoYr(j) {
  const H = 3_600_000, serie = j.properties.timeseries.map(x => ({ t: Date.parse(x.time), d: x.data })), lluvia = new Map(), dias = {};
  const diaDe = t => new Date(t - 3 * H).toISOString().slice(0, 10), del = t => dias[diaDe(t)] ??= { mm: 0, horas: 0, temps: [], cielo: [] };
  for (const { t, d } of serie) if (d.next_1_hours) lluvia.set(t, d.next_1_hours.details?.precipitation_amount || 0);
  for (const { t, d } of serie) {
    if (!d.next_6_hours) continue;
    const hs = Array.from({ length: 6 }, (_, i) => t + i * H), faltan = hs.filter(h => !lluvia.has(h)); if (!faltan.length) continue;
    const resto = Math.max(0, (d.next_6_hours.details?.precipitation_amount || 0) - hs.reduce((a, h) => a + (lluvia.get(h) || 0), 0));
    faltan.forEach(h => lluvia.set(h, resto / faltan.length));
  }
  for (const [t, mm] of lluvia) { const x = del(t); x.mm += mm; x.horas++; }
  for (const { t, d } of serie) {
    const x = del(t), s6 = d.next_6_hours?.details || {}, cod = (d.next_1_hours || d.next_6_hours)?.summary?.symbol_code;
    x.temps.push(d.instant.details.air_temperature);
    if (!d.next_1_hours && diaDe(t) === diaDe(t + 5 * H)) x.temps.push(s6.air_temperature_max, s6.air_temperature_min);
    if (cod) x.cielo.push([new Date(t - 3 * H).getUTCHours(), cod]);
  }
  return Object.entries(dias).filter(([f, x]) => f >= hoy() && (f === hoy() || x.horas >= 20)).sort(([a], [b]) => a.localeCompare(b)).slice(0, 7).map(([f, x]) => {
    const ts = x.temps.filter(v => v != null), mm = Math.round(x.mm * 10) / 10;
    return { f, mm, max: ts.length ? Math.max(...ts) : null, min: ts.length ? Math.min(...ts) : null, cod: cieloYr(x.cielo, mm) };
  });
}
// El dibujo del día: con lluvia manda la lluvia (o la tormenta); si no, el cielo del mediodía. Devuelve los mismos códigos que usa cieloDe.
function cieloYr(cielo, mm) {
  const hay = r => cielo.some(([, c]) => r.test(c));
  if (mm >= 1) return hay(/thunder/) ? 95 : hay(/snow|sleet/) ? 71 : hay(/heavyrain/) ? 65 : hay(/showers/) ? 80 : 61;
  if (!cielo.length) return null;
  const c = cielo.slice().sort((a, b) => Math.abs(a[0] - 13) - Math.abs(b[0] - 13))[0][1];
  return /^clearsky/.test(c) ? 0 : /^(fair|partlycloudy)/.test(c) ? 2 : /^cloudy/.test(c) ? 3 : /^fog/.test(c) ? 45 : 51;
}
const cieloDe = c => c == null ? ['', ''] : c === 0 ? ['☀️', 'despejado'] : c <= 2 ? ['🌤️', 'algo nublado'] : c === 3 ? ['☁️', 'nublado'] : c <= 48 ? ['🌫️', 'niebla'] : c <= 57 ? ['🌦️', 'llovizna'] : c <= 67 ? ['🌧️', 'lluvia'] : c <= 77 ? ['❄️', 'nieve'] : c <= 82 ? ['🌧️', 'chaparrones'] : c <= 86 ? ['❄️', 'nieve'] : ['⛈️', 'tormenta'];
const diaCorto = f => f === hoy() ? 'Hoy' : f === sumarDias(hoy(), 1) ? 'Mañ.' : new Intl.DateTimeFormat('es-UY', { weekday: 'short', timeZone: 'UTC' }).format(new Date(f + 'T12:00Z')).replace('.', '');
// «Lluvia el jueves (15 mm)» o «Sin lluvia los próximos 7 días»: lo que va en la tira del campo
function frasePronostico(p) {
  if (!p.length) return '';
  const lluvia = p.filter(x => x.mm >= 1);
  if (!lluvia.length) return 'Sin lluvia los próximos 7 días';
  const prim = lluvia[0], tot = lluvia.reduce((s, x) => s + x.mm, 0), nd = prim.f === hoy() ? 'hoy' : prim.f === sumarDias(hoy(), 1) ? 'mañana' : 'el ' + NOMBRE_DIA(prim.f);
  return `Lluvia ${nd} (${mmTxt(prim.mm)})${lluvia.length > 1 ? ` · ${mmTxt(tot)} en 7 días` : ''}`;
}
let climaVista = 'lluvia', tiraPeriodo = 'hoy';
// Pestaña Pronóstico: cada campo con su frase y los 7 días
// Una pestaña por lugar (Casa, San Jorge…): se ve uno a la vez
let pronCampo = null;
function vistaPronostico(cs) {
  const c = cs.find(x => x.id === pronCampo) || cs[0];
  // desplegable con los campos (pedido del usuario): se elige uno y se ve solo ese
  const pestañas = cs.length > 1 ? `<label class="elegir-campo">Campo<select name="pron-campo">${cs.map(x => `<option value="${esc(x.id)}"${x.id === c.id ? ' selected' : ''}>${esc(x.nombre)}${conUbicacion(x) ? '' : ' (sin ubicación)'}</option>`).join('')}</select></label>` : `<h2>${esc(c.nombre)}</h2>`;
  if (!conUbicacion(c)) return pestañas + `<button class="forma-gasto" data-ubicar="${esc(c.id)}" style="--t:var(--c-me)"><span>📍</span><b>Poner ubicación</b><small>${esc(c.nombre)} no tiene ubicación. Ponésela y te muestro su pronóstico de 7 días.</small></button>`;
  const bloque = (de, nombre) => `<h2>${nombre}</h2>` + (pronDe(c, de).length ? `<p class="pron-frase">${esc(frasePronostico(pronDe(c, de)))}</p>` : '') + cajaPronostico(c, de);
  return pestañas + bloque('yr', 'Yr') + bloque('om', 'Ventusky') +
    '<p class="sub nota">Tocá un día de Yr para verlo hora por hora en su página, y uno de Ventusky para verlo en su mapa de lluvia. Debajo de las temperaturas: los milímetros de lluvia esperados en el día (en azul); en Ventusky, también la probabilidad de que llueva. Lo de hoy en Yr es desde ahora hasta la medianoche; en Ventusky, el día entero. Los números de Ventusky son los del modelo ICON (servicio meteorológico alemán), el que usa Ventusky para Uruguay, traídos por Open-Meteo: pueden diferir un poco de su página. Pronósticos para la ubicación del lugar, de <a href="https://www.yr.no" target="_blank" rel="noopener">Yr</a> (MET Norway, <a href="https://creativecommons.org/licenses/by/4.0/deed.es" target="_blank" rel="noopener">CC BY 4.0</a>, sumado por día) y <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>.</p>' +
    '<div class="atajos"><a class="exportar" href="https://www.inumet.gub.uy/" target="_blank" rel="noopener">Ver el pronóstico de Inumet</a></div>';
}
function cajaPronostico(c, de) {
  const p = pronDe(c, de);
  if (!p.length) return PRON[c.id] ? '<p class="sub nota alerta">No contestó. Se vuelve a probar solo.</p>' : '<p class="sub nota">Buscando el pronóstico…</p>';
  return `<div class="pron">` + p.map(x => {
    const [ic, txt] = cieloDe(x.cod);
    // tocar un día abre su página en ese día: Yr hora por hora (i = días desde hoy); Ventusky, su mapa de lluvia al mediodía de Uruguay (15:00 UTC)
    const i = Math.round((Date.parse(x.f) - Date.parse(hoy())) / 864e5), t = 'a';
    const enlace = ` href="${de === 'yr' ? `https://www.yr.no/en/forecast/hourly-table/${Number(c.lat).toFixed(4)},${Number(c.lon).toFixed(4)}?i=${i}` : `https://www.ventusky.com/?p=${Number(c.lat).toFixed(3)};${Number(c.lon).toFixed(3)};9&amp;l=rain-3h&amp;t=${x.f.replace(/-/g, '')}/1500`}" target="_blank" rel="noopener noreferrer"`;
    return `<${t} class="pron-dia${x.mm >= 1 ? ' llueve' : ''}"${enlace} title="${esc(txt)}"><small>${esc(diaCorto(x.f))}</small><span class="pron-ic" aria-label="${esc(txt)}">${ic}</span>` +
      `<b>${x.max != null ? Math.round(x.max) + '°' : ''}</b><small>${x.min != null ? Math.round(x.min) + '°' : ''}</small>` +
      `<span class="pron-mm">${x.mm >= 0.5 ? Math.round(x.mm) || '&lt;1' : '—'}</span>${x.prob != null && x.mm >= 0.5 ? `<small>${x.prob}%</small>` : ''}</${t}>`;
  }).join('') + '</div>';
}
const pintarClima = () => { if (tab.startsWith('clima')) { const y = window.scrollY; main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + VISTAS[tab](); window.scrollTo(0, y); } };
const hace12Meses = () => { let m = hoy().slice(0, 7); for (let i = 0; i < 11; i++) m = mesAnterior(m); return m + '-01'; };
const diaLargo = f => f === hoy() ? 'Hoy ' + dia(f).slice(0, 5) : (n => n[0].toUpperCase() + n.slice(1))(NOMBRE_DIA(f)) + ' ' + dia(f).slice(0, 5);
const desplegableDias = (k, cuantos, dentro) => `<details class="hist-dia guardados dia-por-dia" data-abre="${k}"${abiertos.has(k) ? ' open' : ''}><summary><b>Día por día</b><small>${cuantos ? 'Tocá para ver la lluvia de cada día' : 'No hay lluvia anotada en este período'}</small><span>${cuantos || ''}</span></summary><div class="dentro">${dentro || '<p class="vacio">No hay lluvia anotada en este período.</p>'}</div></details>`;
function diasDeTodos(cs, desde, hasta) {
  const dias = {};
  for (const c of cs) {
    for (const x of delCampo(c.id)) if (x.fecha >= desde && x.fecha <= hasta) { const d = (dias[x.fecha] ??= {})[c.id] ??= {}; d.v = (d.v || 0) + Number(x.mm || 0); }
    for (const [f, v] of Object.entries(diarioDe(c.id))) if (f >= desde && f <= hasta && (v || !conInumet(c) || dias[f]?.[c.id])) ((dias[f] ??= {})[c.id] ??= {}).au = v; // Inumet trae todos los días: los de 0 mm no se listan
  }
  const fs = Object.keys(dias).sort().reverse();
  return desplegableDias('clima-dias', fs.length, fs.map(f => `<div class="dia-lluvia"><b>${esc(diaLargo(f))}</b>` + cs.filter(c => dias[f][c.id]).map(c => { const d = dias[f][c.id]; return `<button class="fila" data-campo="${esc(c.id)}"><span>${esc(c.nombre)}</span><span>${[d.v != null ? mmTxt(d.v) : '', d.au != null ? `<small>${conInumet(c) ? 'Atlántida' : 'Jefatura'}</small> ${mmTxt(d.au)}` : ''].filter(Boolean).join(' · ')}</span></button>`; }).join('') + '</div>').join(''));
}
// Dos formas de cargar la foto del pluviómetro: sacarla en el momento (abre la cámara) o elegir una de la galería (la que pasaron por WhatsApp)
const botonesFotoLluvia = () => `<label class="forma-gasto" style="--t:var(--c-ing)"><span>📷</span><b>Sacar foto del medidor</b><small>El asistente lee los milímetros</small><input class="foto-lluvia" type="file" accept="image/*" capture="environment" hidden></label>` +
  `<label class="forma-gasto" style="--t:var(--c-clima)"><span>🖼️</span><b>Elegir una foto que me pasaron</b><small>De la galería: guardala antes desde WhatsApp</small><input class="foto-lluvia" type="file" accept="image/*" hidden></label>`;
function vistaClima() {
  if (!D.ajustes) return faltaBase;
  const cs = camposClima(), conMedidor = cs.some(c => !soloAuto(c)), h = hoy(), semana = sumarDias(h, -6), mesIni = h.slice(0, 7) + '-01';
  const delMes = cs.map(c => [c, soloAuto(c) ? autoEntre(c.id, mesIni, h) : mmEntre(c.id, mesIni, h)]), mayor = Math.max(1, ...delMes.map(x => x[1] || 0));
  const cargar = conMedidor ? botonesFotoLluvia() : '';
  // recuadros: hoy, la medición manual y la Jefatura del período elegido arriba (Semana = últimos 7 días, Mes = este mes)
  const desdeT = tiraPeriodo === 'hoy' ? h : tiraPeriodo === 'mes' ? mesIni : tiraPeriodo === 'anio' ? hace12Meses() : semana;
  const filtro = cs.length ? `<div class="seg seg4 filtro-tiras">${[['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']].map(([v, t]) => `<label><input type="radio" name="tira-periodo" value="${v}"${tiraPeriodo === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>` : '';
  const tiras = cs.map(c => { const au = autoEntre(c.id, desdeT, h); return `<button class="forma-gasto" data-campo="${esc(c.id)}" style="--t:var(--c-clima)"><span>🌧️</span><b>${esc(c.nombre)}</b><i class="tira-mm">${soloAuto(c) ? '' : `<em class="mm-hoy">Medición manual<strong>${mmTxt(mmEntre(c.id, desdeT, h))}</strong></em>`}<em class="mm-auto">${fuenteAuto(c)}<strong>${au == null ? 'sin dato' : mmTxt(au)}</strong></em></i></button>`; }).join('');
  // dos pestañas: Lluvia (lo medido) y Pronóstico (los próximos 7 días de cada campo)
  const pestañas = cs.length ? `<div class="seg pestañas-clima">${[['lluvia', '🌧️ Lluvia'], ['pronostico', '🌤️ Pronóstico']].map(([v, t]) => `<label><input type="radio" name="vista-clima" value="${v}"${climaVista === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>` : '';
  if (cs.length && climaVista === 'pronostico') return pestañas + vistaPronostico(cs);
  const nuevo = `<button class="forma-gasto" id="campo-nuevo" style="--t:var(--c-me)"><span>➕</span><b>Campo nuevo</b><small>Nombre, ubicación y localidad de las listas</small></button>`;
  // primero los campos, debajo la lluvia del mes, y lo de cargar y agregar en un desplegable (pedido del usuario)
  if (!cs.length) return '<p class="vacio">Todavía no tenés campos. Agregá el primero con «Campo nuevo».</p>' + nuevo;
  const k = 'clima-cargar';
  const anotar = conMedidor ? '<button class="forma-gasto" id="lluvia-mano" style="--t:var(--c-debo)"><span>✍️</span><b>Anotar lluvia</b><small>Con foto del medidor o a mano</small></button>' : '';
  return pestañas + anotar + '<h2>Mis campos</h2>' + filtro + diasDeTodos(cs, desdeT, h) + tiras +
    (cs.length > 1 ? `<h2>Lluvia de ${nombreMes(h.slice(0, 7))} por campo</h2>` + delMes.map(([c, v]) => `<button class="fila cat" data-campo="${esc(c.id)}"><span>${esc(c.nombre)}${soloAuto(c) ? ` <small>(${conInumet(c) ? 'Atlántida, Inumet' : 'Jefatura'})</small>` : ' <small>(medición manual)</small>'}<i class="barra"><b style="width:${Math.max(3, Math.round((v || 0) / mayor * 100))}%"></b></i></span><span>${v == null ? 'sin dato' : mmTxt(v)}</span></button>`).join('') : '') +
    `<details class="hist-dia guardados clima-cargar" data-abre="${k}"${abiertos.has(k) ? ' open' : ''}><summary><b>${cargar ? 'Foto del medidor y campos nuevos' : 'Agregar campos'}</b><small>${cargar ? 'Foto del medidor o campo nuevo' : 'Campo nuevo'}</small></summary><div class="dentro">${cargar + nuevo}</div></details>`;
}
// Barras del período: la medición manual (azul) y una raya naranja con lo de la Jefatura. Tocar una barra muestra el detalle abajo.
const GL = {};
function graficoLluvia(c) {
  const ps = puntosClima().map(p => ({ ...p, v: mmEntre(c.id, p.desde, p.hasta), au: autoEntre(c.id, p.desde, p.hasta) }));
  const max = Math.max(1, ...ps.map(p => Math.max(p.v, p.au || 0))) * 1.1, ralo = ps.length > 14, h = hoy();
  const sa = soloAuto(c); GL.ps = ps; GL.sa = sa; GL.fuente = fuenteAuto(c);
  return `<div class="graf-dias graf-lluvia"><div class="gd-barras">` +
    ps.map((p, i) => `<button type="button" data-gl="${i}" class="${p.desde <= h && p.hasta >= h ? 'hoy' : ''}" aria-label="${esc(p.etiqueta)}: ${sa ? GL.fuente + ' ' + (p.au == null ? 'sin dato' : mmTxt(p.au)) : mmTxt(p.v)}"><b style="height:${p.v ? Math.max(2, p.v / max * 100) : 0}%"></b>${p.au ? `<i class="gl-auto" style="bottom:${p.au / max * 100}%"></i>` : ''}</button>`).join('') + '</div>' +
    `<div class="gd-dias">${ps.map((p, i) => `<span>${!ralo || i === 0 || (i + 1) % 5 === 0 ? p.etiqueta : ''}</span>`).join('')}</div>` +
    `<p class="gl-leyenda">${sa ? '' : '<span class="gl-m"></span>medición manual '}<span class="gl-a"></span>${GL.fuente}</p>` +
    `<p class="gd-info" id="gl-info">Tocá una barra para ver ese ${periodoClima === 'anio' ? 'mes' : 'día'}.</p></div>`;
}
function verLluvia(b) {
  const p = GL.ps?.[b.dataset.gl]; if (!p) return;
  b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('elegida', x === b));
  const nd = periodoClima === 'anio' ? nombreMes(p.f) : p.f === hoy() ? 'hoy ' + dia(p.f).slice(0, 5) : NOMBRE_DIA(p.f) + ' ' + dia(p.f).slice(0, 5);
  if (GL.sa) { $('#gl-info').innerHTML = `<b>${esc(nd[0].toUpperCase() + nd.slice(1))}: ${p.au != null ? mmTxt(p.au) : 'sin dato'}</b> · ${GL.fuente}`; return; }
  $('#gl-info').innerHTML = `<b>${esc(nd[0].toUpperCase() + nd.slice(1))}: ${mmTxt(p.v)}</b> medición manual · ${GL.fuente} ${p.au != null ? mmTxt(p.au) : 'sin dato'}`;
}
function vistaCampo() {
  const c = camposClima().find(x => x.id === campoSel); if (!c) return '<p class="vacio">No encontré el campo.</p>';
  const ps = puntosClima(), desde = ps[0].desde, hasta = ps.at(-1).hasta;
  const mios = delCampo(c.id), automaticos = conInumet(c) ? Object.entries(diasInumet()).filter(([f, d]) => d.mm || mios.some(x => x.fecha === f)).map(([f, d]) => ({ id: 'in' + f, fecha: f, mm: d.mm, origen: 'inumet', nota: f === hoy() ? 'hasta ahora' : d.h < 24 ? 'faltan horas' : '' })) : lluvias().filter(x => x.campo === c.id && x.origen === 'diario');
  const regs = [...mios, ...automaticos].filter(x => x.fecha >= desde && x.fecha <= hasta).sort((x, y) => y.fecha.localeCompare(x.fecha) || String(y.id).localeCompare(String(x.id)));
  const mias = regs.filter(x => !['diario', 'inumet'].includes(x.origen)), total = mias.reduce((s, x) => s + Number(x.mm || 0), 0), conLluvia = new Set(mias.filter(x => Number(x.mm) > 0).map(x => x.fecha)).size, autoTot = autoEntre(c.id, desde, hasta);
  const sa = soloAuto(c), diasAuto = Object.entries(diarioDe(c.id)).filter(([f, v]) => f >= desde && f <= hasta && v > 0).length;
  const seg = `<div class="seg seg4">${[['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']].map(([v, t]) => `<label><input type="radio" name="periodo-clima" value="${v}"${periodoClima === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const nota = conInumet(c) ? `<p class="sub nota">${autoTot == null ? 'No hay datos de Atlántida guardados en este período. ' : ''}Atlántida es el medidor oficial más cercano a San Luis (unos 15 km): sirve de referencia, puede haber llovido distinto. Datos de <a href="https://www.inumet.gub.uy/reportes/pages/datos24hv2" target="_blank" rel="noopener">Inumet</a>.</p>` : autoTot == null ? `<p class="sub nota">No hay partes de la Jefatura para ${esc(c.localidad || c.nombre)} en este período. La localidad se cambia en «Editar campo».</p>` : '';
  return seg + (periodoClima === 'mes' ? `<input type="month" id="mes-clima" value="${mesClima}" max="${hoy().slice(0, 7)}" aria-label="Mes">` : '') +
    totales(sa ? [[fuenteAuto(c), `<b>${autoTot != null ? mmTxt(autoTot) : '—'}</b>`], ['Días con lluvia', `<b>${autoTot != null ? diasAuto : '—'}</b>`]] : [['Medición manual', `<b>${mmTxt(total)}</b>`], ['Días con lluvia', `<b>${conLluvia}</b>`], [fuenteAuto(c), `<b>${autoTot != null ? mmTxt(autoTot) : 'sin dato'}</b>`]]) +
    (periodoClima === 'hoy' ? '' : graficoLluvia(c)) + nota +
    desplegableDias('campo-dias', new Set(regs.map(x => x.fecha)).size, regs.map(x => { const t = ['diario', 'inumet'].includes(x.origen) ? 'div' : 'button'; return `<${t} class="fila"${t === 'div' ? '' : ` data-lluvia="${esc(x.id)}"`}><span>${esc(periodoClima === 'anio' ? dia(x.fecha) : diaLargo(x.fecha))}<span class="sub">${esc([ORIGEN[x.origen] || 'a mano', x.nota].filter(Boolean).join(' · '))}</span></span><span>${esc(mmTxt(Number(x.mm)))}</span></${t}>`; }).join('')) +
    '<div class="atajos"><button class="exportar" id="editar-campo">✎ Editar campo</button></div>';
}
// «-34.77, -55.60» o un enlace de Google Maps con las coordenadas (…/@-34.77,-55.60,15z o ?q=-34.77,-55.60)
const leerUbicacion = t => { const m = String(t || '').match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/); return m ? { lat: Number(m[1]), lon: Number(m[2]) } : null; };
function formCampo(c) {
  dialogo(c ? 'Editar campo' : 'Campo nuevo', campo('nombre', 'Nombre', 'required maxlength="60" placeholder="Ej.: San Luis"') +
    campo('ubicacion', 'Ubicación (opcional)', 'placeholder="Enlace de Google Maps o -34.77, -55.60"') +
    '<button type="button" class="exportar" id="ubicacion-aqui">📍 Estoy en el campo: usar mi ubicación</button><p class="sub">Si no estás en el campo: en Google Maps mantené apretado el dedo sobre el campo, tocá «Compartir», copiá el enlace y pegalo arriba (o los dos números, ej.: -34.7712, -55.6034).</p><p class="sub">Con la ubicación traigo el pronóstico de esa zona.</p>' +
    campo('localidad', 'Localidad en las listas de lluvia (opcional)', 'maxlength="60" placeholder="Ej.: San Jorge, Ciudad Durazno"') +
    '<p class="sub">Como aparece en las listas de la radio o de la Jefatura (Durazno Digital): de ahí sale la lluvia. Vacío = el nombre del campo.</p>' +
    `<label class="tema-not"><input type="checkbox" name="solo_auto"${soloAuto(c) ? ' checked' : ''}> No hay medidor: usar solo lo automático (Jefatura o Inumet)</label>` +
    `<label class="tema-not"><input type="checkbox" name="inumet"${conInumet(c) ? ' checked' : ''}> Mostrar la lluvia de Atlántida (Inumet) en lugar de la Jefatura</label>`,
    [['Guardar', async f => {
      const u = String(f.ubicacion || '').trim();
      let pos = u ? leerUbicacion(u) : null;
      // enlace corto de Google Maps (maps.app.goo.gl): lo abre el asistente y trae los números
      if (u && !pos && /goo\.gl|google\.[a-z.]+\/maps/i.test(u)) {
        if (PRUEBA) throw new Error('En el modo de prueba no se abren los enlaces cortos.');
        $('#err').textContent = 'Abriendo el enlace…';
        pos = await pedirAsistente({ enlace: u }, 'ubicacion');
        $('#err').textContent = '';
      }
      if (u && !pos) throw new Error('No entendí la ubicación. Pegá el enlace de Google Maps o los dos números (latitud, longitud).');
      const nuevo = { ...(c || {}), id: c?.id || 'cp' + Date.now().toString(36), nombre: f.nombre.trim(), lat: pos?.lat ?? null, lon: pos?.lon ?? null, localidad: String(f.localidad || '').trim().slice(0, 60) || null, solo_auto: !!f.solo_auto };
      // sin tocar la casilla queda en automático (por la ubicación); si se cambió, vale lo elegido
      if (c ? c.inumet != null || !!f.inumet !== conInumet(c) : f.inumet) nuevo.inumet = !!f.inumet;
      delete PRON[nuevo.id];
      return ponerAjuste('clima_campos', [...camposClima().filter(x => x.id !== nuevo.id), nuevo]);
    }, 'si'], ...(c ? [['Borrar', async () => {
      const n = lluvias().filter(x => x.campo === c.id).length;
      if (!confirm(`¿Borrar ${c.nombre}${n ? ` y sus ${n} registros de lluvia` : ''}? No se puede deshacer.`)) return false;
      await ponerAjuste('clima_lluvias', lluvias().filter(x => x.campo !== c.id));
      await ponerAjuste('clima_campos', camposClima().filter(x => x.id !== c.id));
      campoSel = null; location.hash = 'clima';
    }]] : [])]);
  poner(c ? { nombre: c.nombre, ubicacion: conUbicacion(c) ? `${c.lat}, ${c.lon}` : '', localidad: c.localidad || '' } : {});
}
// previo: lo que leyó la foto del medidor, para revisar antes de guardar
function formLluvia(x, campoId, previo) {
  const cs = camposClima().filter(c => !soloAuto(c));
  if (!cs.length) return formCampo();
  if (!cs.some(c => c.id === campoId)) campoId = null;
  dialogo(x ? 'Editar lluvia' : previo ? 'Revisá y guardá' : 'Cargar lluvia', (previo?.nota ? `<p class="sub">${esc(previo.nota)}</p>` : '') + (x || previo ? '' : botonesFotoLluvia() + '<p class="sub">O cargala a mano:</p>') +
    lista('campo', 'Campo', cs.map(c => [c.id, c.nombre])) + campo('fecha', 'Día', `type="date" max="${hoy()}" required`) +
    campo('mm', 'Milímetros', 'type="number" step="0.1" min="0" max="500" inputmode="decimal" required') + campo('nota', 'Nota (opcional)', 'maxlength="100" placeholder="Ej.: con granizo"'),
    [['Guardar', f => {
      const nuevo = { id: x?.id || 'll' + Date.now().toString(36), campo: f.campo, fecha: f.fecha, mm: Number(f.mm), origen: x && x.origen !== 'auto' ? x.origen : previo?.origen || 'mano' };
      if (f.nota.trim()) nuevo.nota = f.nota.trim();
      // lo medido reemplaza a lo automático de ese día
      return ponerAjuste('clima_lluvias', [...lluvias().filter(y => y.id !== nuevo.id && !(y.origen === 'auto' && y.campo === nuevo.campo && y.fecha === nuevo.fecha)), nuevo]);
    }, 'si'], ...(x ? [['Borrar', async () => { if (!confirm('¿Borrar este registro de lluvia?')) return false; await ponerAjuste('clima_lluvias', lluvias().filter(y => y.id !== x.id)); }]] : [])]);
  poner(x ? { campo: x.campo, fecha: x.fecha, mm: x.mm, nota: x.nota || '' } : { campo: campoId || cs[0].id, fecha: previo?.fecha || hoy(), mm: previo?.mm ?? '', nota: '' });
}
// Foto del pluviómetro: el asistente lee los milímetros (y la fecha si se ve). La foto no se guarda.
// puesto: el campo, el día y la nota que ya estaban elegidos en «Cargar lluvia», para no perderlos
async function lluviaDesdeFoto(archivo, puesto = {}) {
  dialogo('Leyendo el medidor…', '<p>Un momento, estoy mirando la foto.</p>', []);
  let r;
  try {
    if (PRUEBA) r = await new Promise(ok => setTimeout(() => ok({ mm: 23.5, nota: 'Inventado: en el modo de prueba no se mira la foto.' }), 900));
    else {
      const imagen = await achicarFoto(archivo);
      if (Date.now() > ses.vence) await auth('refresh_token', { refresh_token: ses.refresh });
      const res = await fetch(`${C.url}/functions/v1/bot?leer=lluvia`, { method: 'POST', headers: { apikey: C.anon, Authorization: 'Bearer ' + ses.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ imagen }) });
      r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'No se pudo leer la foto (' + res.status + ').');
    }
  } catch (e) {
    dlg.close();
    return dialogo('No se pudo leer', `<p class="alerta">${esc(e.message || 'Probá de nuevo.')}</p><p>Podés cargarla a mano.</p>`, []);
  }
  dlg.close();
  formLluvia(null, puesto.campo || (tab === 'clima_campo' ? campoSel : null), { mm: r.mm, fecha: puesto.fecha && puesto.fecha !== hoy() ? puesto.fecha : r.fecha, origen: 'foto', nota: 'Lo leí de la foto. Revisá el campo, el día y los milímetros antes de guardar.' + (r.nota ? ' ' + r.nota : '') });
  if (puesto.nota) dlg.querySelector('[name=nota]').value = puesto.nota;
}
main.addEventListener('click', e => {
  const cp = e.target.closest('[data-campo]'); if (cp) { campoSel = cp.dataset.campo; location.hash = 'clima_campo'; return; }
  const gl = e.target.closest('[data-gl]'); if (gl) return verLluvia(gl);
  const ll = e.target.closest('[data-lluvia]'); if (ll) return formLluvia(lluvias().find(x => x.id === ll.dataset.lluvia));
  if (e.target.closest('#lluvia-mano')) return formLluvia();
  if (e.target.closest('#campo-nuevo')) return formCampo();
  const ub = e.target.closest('[data-ubicar]'); if (ub) return formCampo(camposClima().find(x => x.id === ub.dataset.ubicar));
  if (e.target.closest('#editar-campo')) return formCampo(camposClima().find(x => x.id === campoSel));
});
main.addEventListener('change', e => {
  if (e.target.name === 'vista-clima') { climaVista = e.target.value; pintarClima(); }
  if (e.target.name === 'tira-periodo') { tiraPeriodo = e.target.value; pintarClima(); }
  if (e.target.name === 'pron-campo') { pronCampo = e.target.value; pintarClima(); }
  if (e.target.name === 'periodo-clima') { periodoClima = e.target.value; pintarClima(); }
  if (e.target.id === 'mes-clima' && e.target.value) { mesClima = e.target.value; pintarClima(); }
});
const alElegirFotoLluvia = e => {
  if (!e.target.classList.contains('foto-lluvia') || !e.target.files[0]) return;
  const f = e.target.files[0], puesto = e.target.form ? Object.fromEntries(new FormData(e.target.form)) : {};
  e.target.value = ''; if (dlg.open) dlg.close();
  lluviaDesdeFoto(f, puesto).catch(fallo);
};
main.addEventListener('change', alElegirFotoLluvia);
dlg.addEventListener('change', alElegirFotoLluvia);
dlg.addEventListener('click', e => {
  const b = e.target.closest('#ubicacion-aqui'); if (!b) return;
  if (!navigator.geolocation) { b.textContent = 'Este teléfono no da la ubicación'; return; }
  b.textContent = 'Buscando dónde estás…';
  navigator.geolocation.getCurrentPosition(p => { dlg.querySelector('[name=ubicacion]').value = p.coords.latitude.toFixed(4) + ', ' + p.coords.longitude.toFixed(4); b.textContent = '📍 Listo, ubicación puesta'; },
    () => { b.textContent = 'No se pudo: permití la ubicación y probá de nuevo'; }, { enableHighAccuracy: true, timeout: 15000 });
});
// ---------- Salud: mis datos (fijos) y los controles de peso y presión. Todo va en la tabla ajustes, en la nube y privado. ----------
const leerAjuste = (clave, def) => { try { return JSON.parse((D.ajustes || []).find(x => x.clave === clave)?.valor) ?? def; } catch { return def; } };
async function ponerAjuste(clave, valor) {
  if (!D.ajustes) throw new Error('Falta la tabla de ajustes en Supabase.');
  const texto = JSON.stringify(valor), ya = D.ajustes.find(x => x.clave === clave);
  return ya ? db.upd('ajustes', ya.id, { valor: texto }) : db.ins('ajustes', { clave, valor: texto });
}
const salud = () => leerAjuste('salud', {}) || {};
const controles = () => (leerAjuste('salud_controles', []) || []).slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.id).localeCompare(String(a.id)));
const DATOS_SALUD = [
  ['nacimiento', 'Fecha de nacimiento', 'type="date"'], ['altura', 'Altura (cm)', 'type="number" min="100" max="230" step="1" inputmode="numeric"'],
  ['sangre', 'Grupo sanguíneo', ''], ['alergias', 'Alergias', ''], ['condiciones', 'Enfermedades o condiciones', ''],
  ['mutualista', 'Mutualista / emergencia móvil', ''], ['medico', 'Médico de cabecera', ''], ['contacto', 'Contacto de emergencia (nombre y teléfono)', ''], ['notas', 'Otras notas', ''],
];
const GRUPOS = ['', 'O+', 'O−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−'];
// «sobrepeso (+5,1 kg)»: los kilos que faltan o sobran para llegar al peso normal (IMC entre 18,5 y 25)
function textoImc(imc, peso, altura) {
  const kg = i => String(Math.ceil(Math.abs(peso - i * (altura / 100) ** 2) * 10) / 10).replace('.', ',');
  return (imc < 18.5 ? 'bajo' : imc < 25 ? 'normal' : imc < 30 ? 'sobrepeso' : 'obesidad') + (imc >= 25 ? ` (+${kg(25)} kg)` : imc < 18.5 ? ` (−${kg(18.5)} kg)` : '');
}
function vistaSalud() {
  if (!D.ajustes) return faltaBase;
  const s = salud(), c = controles(), edad = edadEj();
  const pesoUlt = c.find(x => x.peso), presUlt = c.find(x => x.alta);
  const imc = pesoUlt && s.altura ? pesoUlt.peso / ((s.altura / 100) ** 2) : null;
  const imcTexto = imc ? textoImc(imc, pesoUlt.peso, s.altura) : '';
  const dato = (t, v) => v ? `<p><span>${t}</span><b>${esc(v)}</b></p>` : '';
  const resumen = `<div class="resumen salud-resumen">` +
    dato('Edad', edad ? edad + ' años' : '') + dato('Altura', s.altura ? s.altura + ' cm' : '') + dato('Peso', pesoUlt ? String(pesoUlt.peso).replace('.', ',') + ' kg · ' + dia(pesoUlt.fecha) : '') +
    dato('IMC', imc ? imc.toFixed(1).replace('.', ',') + ' · ' + imcTexto : '') + dato('Presión', presUlt ? presUlt.alta + '/' + presUlt.baja + (presUlt.pulso ? ' · pulso ' + presUlt.pulso : '') + ' · ' + dia(presUlt.fecha) : '') +
    dato('Grupo sanguíneo', s.sangre) + dato('Alergias', s.alergias) + dato('Enfermedades', s.condiciones) +
    dato('Mutualista', s.mutualista) + dato('Médico', s.medico) + dato('Emergencia', s.contacto) + dato('Notas', s.notas) + '</div>';
  const vacio = !Object.values(s).some(Boolean) && !c.length;
  const est = itemsSalud('estudios'), meds = itemsSalud('medicamentos').filter(m => m.estado !== 'no'), prox = itemsSalud('citas').filter(x => x.fecha >= hoy()).reverse();
  const tira = (id, color, icono, titulo, sub, alerta) => `<a class="forma-gasto" href="#${id}" style="--t:var(${color})"><span>${icono}</span><b>${titulo}</b><small${alerta ? ' class="aviso-tira"' : ''}>${esc(sub)}</small></a>`;
  return (vacio ? '<p class="vacio">Todavía no cargaste tus datos. Tocá «Mis datos» para empezar.</p>' : resumen + botonesCompartir('salud')) +
    `<button class="forma-gasto" id="salud-datos" style="--t:var(--c-salud)"><span>📝</span><b>Mis datos</b><small>Nacimiento, altura, alergias, mutualista…</small></button>` +
    tira('salud_controles', '--c-me', '🩺', 'Peso y presión', presUlt || pesoUlt ? 'Último: ' + dia((presUlt && pesoUlt ? (presUlt.fecha > pesoUlt.fecha ? presUlt : pesoUlt) : presUlt || pesoUlt).fecha) : 'Anotá cada control con la fecha') +
    tira('salud_iphone', '--c-gastos', '📱', 'Salud del iPhone y Fitness', leerAjuste('iphone_ultimo', '') ? `Pasos hoy: ${deActividad(hoy(), 'pasos').toLocaleString('es-UY')} · ejercicio ${deActividad(hoy(), 'ejercicio')} min` : 'Pasos, peso, presión, pulso y anillos, solos cada día') +
    tira('salud_estudios', '--c-fact', '🧪', 'Estudios', ultimosConAviso().length ? `⚠ ${ultimosConAviso().length} estudio${ultimosConAviso().length > 1 ? 's' : ''} con valores para mirar` : est.length ? `${est.length} cargado${est.length > 1 ? 's' : ''} · último ${dia(est[0].fecha)}` : 'Análisis, placas, ecografías y sus resultados', ultimosConAviso().length > 0) +
    tira('salud_medicamentos', '--c-ej', '💊', 'Medicamentos', meds.length ? meds.map(m => m.nombre).join(', ') : 'Lo que tomás, la dosis y cuándo') +
    `<button class="forma-gasto" id="cita-nueva" style="--t:var(--c-ing)"><span>➕</span><b>Cita nueva</b><small>Anotá un turno que sacaste (en Camedur, por teléfono…)</small></button>` +
    tira('salud_reservas', '--c-kcal', '📅', 'Reservas', prox.length ? `Próxima: ${dia(prox[0].fecha)}${prox[0].hora ? ' ' + prox[0].hora : ''} · ${prox[0].especialidad}` : 'No tenés turnos reservados', prox.length && prox[0].fecha <= sumarDias(hoy(), 1));
}
// Listas de Salud (como en la app de Camedur): estudios, medicamentos y citas. Cada una va guardada en ajustes.
const LISTAS_SALUD = {
  estudios: { clave: 'salud_estudios', titulo: 'estudio', campos: [
    ['nombre', 'Estudio', 'required placeholder="Ej.: análisis de sangre, ecografía…"'], ['fecha', 'Fecha', 'type="date" required'],
    ['pidio', 'Lo pidió (médico)', ''], ['lugar', 'Dónde se hizo', ''], ['resultado', 'Resultado', 'placeholder="Ej.: colesterol 210, todo normal…"']] },
  medicamentos: { clave: 'salud_medicamentos', titulo: 'medicamento', campos: [
    ['nombre', 'Medicamento', 'required placeholder="Ej.: Losartán"'], ['dosis', 'Dosis', 'placeholder="Ej.: 50 mg"'], ['cuando', 'Cuándo lo tomo', 'placeholder="Ej.: 1 en la mañana"'],
    ['para', 'Para qué', ''], ['receta', 'Receta hasta', 'type="date"'], ['estado', 'Lo tomo', [['si', 'Sí, ahora'], ['no', 'Ya no']]]] },
  citas: { clave: 'salud_citas', titulo: 'cita', campos: [
    ['especialidad', 'Especialidad o médico', 'required placeholder="Ej.: Cardiología – Dr. Pérez"'], ['fecha', 'Día', 'type="date" required'], ['hora', 'Hora', 'type="time"'],
    ['lugar', 'Lugar', 'placeholder="Ej.: Camedur sede central"'], ['nota', 'Nota', 'placeholder="Ej.: ir en ayunas, llevar estudios"']] },
};
const sumarDias = (f, n) => new Date(Date.parse(f) + n * 864e5).toISOString().slice(0, 10);
const itemsSalud = q => (leerAjuste(LISTAS_SALUD[q].clave, []) || []).slice().sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')) || String(b.id).localeCompare(String(a.id)));
// previo: lo que leyó la foto (medicamento), para revisar antes de guardar
function formSalud(q, x, previo) {
  const L = LISTAS_SALUD[q];
  const cuerpo = (previo?.nota ? `<p class="sub">${esc(previo.nota)}</p>` : '') + L.campos.map(([k, t, a]) => Array.isArray(a) ? lista(k, t, a) : campo(k, t, a + ' maxlength="200"')).join('');
  const acciones = [['Guardar', f => {
    // se parte de lo que ya tenía (así un estudio no pierde sus valores ni su informe al corregir el nombre o la fecha)
    const todos = leerAjuste(L.clave, []) || [], nuevo = { ...(x || {}), id: x?.id || Date.now().toString(36) };
    for (const [k] of L.campos) { const v = String(f[k] || '').trim(); if (v) nuevo[k] = v; else delete nuevo[k]; }
    return ponerAjuste(L.clave, [...todos.filter(y => y.id !== nuevo.id), nuevo].slice(-500));
  }, 'si']];
  if (x) acciones.push(['Borrar', async () => {
    if (!confirm(`¿Borrar ${L.titulo === 'cita' ? 'esta cita' : 'este ' + L.titulo}?`)) return false;
    await ponerAjuste(L.clave, (leerAjuste(L.clave, []) || []).filter(y => y.id !== x.id));
    if (tab === 'salud_estudio') location.hash = 'salud_estudios';
  }]);
  dialogo((x ? 'Editar ' : q === 'citas' ? 'Cita nueva' : 'Nuevo ') + (q === 'citas' && !x ? '' : L.titulo), cuerpo, acciones);
  poner(x ? Object.fromEntries(L.campos.map(([k]) => [k, x[k] ?? ''])) : { estado: 'si', ...(previo || {}) });
}
// Medicamento desde una foto de la caja, el blíster o la receta: el asistente lee nombre, dosis y para qué; se revisa y se guarda. La foto no se guarda.
async function medicamentoDesdeFoto(archivo) {
  dialogo('Leyendo la caja…', '<p>Un momento, estoy leyendo el medicamento.</p>', []);
  let r;
  try {
    if (PRUEBA) r = await new Promise(ok => setTimeout(() => ok({ nombre: 'Cozaar (losartán)', dosis: '50 mg', cuando: '', para: 'presión alta', nota: 'Inventado: en el modo de prueba no se mira la foto.' }), 900));
    else {
      const imagen = await achicarFoto(archivo);
      if (Date.now() > ses.vence) await auth('refresh_token', { refresh_token: ses.refresh });
      const res = await fetch(`${C.url}/functions/v1/bot?leer=medicamento`, { method: 'POST', headers: { apikey: C.anon, Authorization: 'Bearer ' + ses.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ imagen }) });
      r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'No se pudo leer la foto (' + res.status + ').');
    }
  } catch (x) {
    dlg.close();
    return dialogo('No se pudo leer', `<p class="alerta">${esc(x.message || 'Probá de nuevo.')}</p><p>Podés cargarlo a mano con el botón +.</p>`, []);
  }
  dlg.close();
  const { nota, ...datos } = r;
  formSalud('medicamentos', null, { ...Object.fromEntries(Object.entries(datos).filter(([, v]) => v)), nota: 'Lo leí de la foto. Revisalo y completá cuándo lo tomás antes de guardar.' + (nota ? ' ' + nota : '') });
}
const filaSalud = (q, x, izq, sub, der, extra = '', clase = '') => `<button class="fila" data-salud="${q}" data-id-salud="${esc(x.id)}"><span>${esc(izq)}<span class="sub">${esc(sub)}</span></span><span class="${clase}">${esc(der)}<span class="sub">${esc(extra)}</span></span></button>`;
// Estudios con valores: [nombre, resultado, unidad, mínimo, máximo]. Fuera de rango = número por debajo del mínimo o arriba del máximo.
const fueraRango = ([, v, , min, max]) => typeof v === 'number' && ((min != null && v < min) || (max != null && v > max));
const rangoEst = ([, , , min, max]) => min === 0 && max != null ? `hasta ${numEst(max)}` : min != null && max != null ? `${numEst(min)} – ${numEst(max)}` : min != null ? `más de ${numEst(min)}` : max != null ? `hasta ${numEst(max)}` : '';
// cada valor alterado lleva al lado el normal, para tenerlo de referencia
const avisosEstudio = e => [...(e.valores || []).filter(fueraRango).map(v => `${v[0]}: ${numEst(v[1])}${v[2] ? ' ' + v[2] : ''} ${v[4] != null && v[1] > v[4] ? '↑ alto' : '↓ bajo'}${rangoEst(v) ? ` · normal ${rangoEst(v)}` : ''}`), ...(e.alertas || [])];
// meses de Estudios que el usuario dejó abiertos (al entrar, solo el más nuevo)
let mesesAbiertos = null;
const numEst = v => typeof v === 'number' ? String(v).replace('.', ',') : v;
// Lo que hay que mirar: los avisos del estudio más nuevo de cada tipo (los viejos ya quedaron atrás).
function ultimosConAviso() {
  // Análisis: solo los de la fecha más nueva (lo de antes ya quedó viejo, aunque ese análisis no se haya repetido).
  // Imágenes (los que traen informe: ecocardiograma, ecodoppler…): el último de cada uno.
  const todos = itemsSalud('estudios'), ultAnalisis = todos.filter(e => !e.informe).reduce((m, e) => e.fecha > m ? e.fecha : m, '');
  const visto = new Set(), r = [];
  for (const e of todos) {
    if (e.informe ? visto.has(e.nombre) : e.fecha !== ultAnalisis) continue;
    visto.add(e.nombre); const a = avisosEstudio(e); if (a.length) r.push([e, a]);
  }
  return r;
}
function vistaEstudios() {
  const l = itemsSalud('estudios'), avisos = ultimosConAviso();
  const mes = f => new Intl.DateTimeFormat('es-UY', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(f + 'T12:00Z'));
  const grupos = []; for (const e of l) { const m = mes(e.fecha); const g = grupos.find(x => x[0] === m); g ? g[1].push(e) : grupos.push([m, [e]]); }
  return (l.length ? botonesCompartir('estudios') : '') + (avisos.length ? `<div class="alerta-salud"><b>⚠ Para mirar con tu médico</b><small>De tus estudios más nuevos, lo que salió fuera de lo normal</small>` +
      // el valor alterado en rojo y, al lado, el normal en negrita para compararlo
      avisos.map(([e, a]) => `<button data-estudio="${esc(e.id)}"><span>${esc(e.nombre)} · ${dia(e.fecha)}</span>${a.map(t => { const [mal, normal] = t.split(' · normal '); return `<i>${esc(mal)}${normal ? `<b class="normal-ref">Normal: ${esc(normal)}</b>` : ''}</i>`; }).join('')}</button>`).join('') + '</div>' : '') +
    (l.length ? grupos.map(([m, es], i) => {
      mesesAbiertos ??= new Set([m]);
      const conAviso = es.filter(e => avisosEstudio(e).length).length;
      return `<details class="mes-est" data-mes="${esc(m)}"${mesesAbiertos.has(m) ? ' open' : ''}><summary><b>${esc(m[0].toUpperCase() + m.slice(1))}</b><small>${es.length} estudio${es.length > 1 ? 's' : ''}${conAviso ? ` · <span class="alerta">⚠ ${conAviso}</span>` : ''}</small></summary>` + es.map(e => {
        const a = avisosEstudio(e), n = (e.valores || []).length;
        return `<button class="fila" data-estudio="${esc(e.id)}"><span>${esc(e.nombre)}<span class="sub">${esc(n ? n + (n > 1 ? ' valores' : ' valor') : (e.resultado || e.lugar || ''))}</span></span>` +
          `<span class="${a.length ? 'alerta' : 'ok-txt'}">${a.length ? '⚠ ' + a.length : '✓ normal'}<span class="sub">${dia(e.fecha)}</span></span></button>`;
      }).join('') + '</details>';
    }).join('') : '<p class="vacio">Todavía no hay estudios. Tocá + para cargar uno.</p>');
}
function vistaEstudio() {
  const e = itemsSalud('estudios').find(x => x.id === estSel);
  if (!e) return '<p class="vacio">No encontré ese estudio.</p>';
  // el anterior del mismo tipo, para comparar cada valor
  const ant = itemsSalud('estudios').find(x => x.nombre === e.nombre && x.fecha < e.fecha);
  const antes = n => { const v = ant?.valores?.find(y => y[0] === n); return v && typeof v[1] === 'number' ? numEst(v[1]) : ''; };
  const rango = rangoEst;
  return `<div class="resumen"><p><span>Fecha</span><b>${dia(e.fecha)} · ${hace(e.fecha)}</b></p>${e.lugar ? `<p><span>Dónde</span><b>${esc(e.lugar)}</b></p>` : ''}${e.pidio ? `<p><span>Lo pidió</span><b>${esc(e.pidio)}</b></p>` : ''}</div>` +
    (e.alertas?.length ? `<div class="alerta-salud"><b>⚠ Lo que marca el informe</b>${e.alertas.map(t => `<i>${esc(t)}</i>`).join('')}</div>` : '') +
    (e.informe ? `<h2>Informe</h2><p class="informe">${esc(e.informe)}</p>` : '') +
    (e.valores?.length ? '<h2>Valores</h2><div class="valores">' + e.valores.map(v => {
      const f = fueraRango(v), a = antes(v[0]);
      return `<div class="valor${f ? ' fuera' : ''}"><span>${esc(v[0])}<small>${rango(v) ? 'Normal: ' + esc(rango(v)) + ' ' + esc(v[2]) : ''}${a ? ` · antes ${esc(a)}` : ''}</small></span>` +
        `<b>${f ? (v[4] != null && v[1] > v[4] ? '↑ ' : '↓ ') : ''}${esc(numEst(v[1]))}<small>${esc(v[2])}</small></b></div>`;
    }).join('') + '</div>' : '') +
    (!e.valores?.length && !e.informe && e.resultado ? `<h2>Resultado</h2><p class="informe">${esc(e.resultado)}</p>` : '') +
    (ant ? `<p class="sub nota">«Antes» es el estudio del ${dia(ant.fecha)}.</p>` : '') +
    '<p class="sub nota">Los rangos son los que pone el laboratorio. Ante cualquier duda, consultá con tu médico.</p>' +
    botonesCompartir('estudio') + `<div class="atajos"><button class="exportar" data-salud="estudios" data-id-salud="${esc(e.id)}">Corregir o borrar</button></div>`;
}
// ---------- Imprimir y mandar por WhatsApp: la rutina, los estudios y el resumen de Salud ----------
// Cada cosa se arma una sola vez como «hoja» (título + bloques de renglones) y de ahí sale el papel y el mensaje.
const botonesCompartir = q => `<div class="compartir"><button data-imprimir="${q}">🖨 Imprimir</button><button class="wsp" data-whatsapp="${q}">WhatsApp</button></div>`;
function hojaRutina() {
  if (!rutina) return null;
  return { titulo: rutina.titulo, sub: [rutina.edad ? `Armada para ${rutina.edad} años` : '', dia(hoy())].filter(Boolean).join(' · '),
    bloques: [
      ...(rutina.calentamiento ? [{ p: 'Calentamiento: ' + rutina.calentamiento }] : []),
      { h: 'Ejercicios', filas: rutina.ejercicios.map((e, i) => ({ t: `${i + 1}. ${e.nombre}`, d: `${e.series} × ${e.reps}${e.descanso ? ' · descanso ' + e.descanso + ' s' : ''}`, nota: e.como })) },
      ...(rutina.consejo ? [{ p: 'Consejo: ' + rutina.consejo }] : [])] };
}
function hojaValores(e) {
  const b = [];
  if (e.alertas?.length) b.push({ h: 'Lo que marca el informe', filas: e.alertas.map(t => ({ t, mal: true })) });
  if (e.informe) b.push({ h: 'Informe', p: e.informe });
  if (e.valores?.length) b.push({ h: 'Valores', filas: e.valores.map(v => { const f = fueraRango(v); return { t: v[0], d: `${f ? (v[4] != null && v[1] > v[4] ? '↑ ' : '↓ ') : ''}${numEst(v[1])} ${v[2]}`.trim(), nota: rangoEst(v) ? `normal ${rangoEst(v)} ${v[2]}`.trim() : '', mal: f }; }) });
  if (!e.valores?.length && !e.informe && e.resultado) b.push({ h: 'Resultado', p: e.resultado });
  return b;
}
function hojaEstudio() {
  const e = itemsSalud('estudios').find(x => x.id === estSel);
  return e && { titulo: e.nombre, sub: [dia(e.fecha), e.lugar, e.pidio ? 'Lo pidió ' + e.pidio : ''].filter(Boolean).join(' · '), bloques: [...hojaValores(e), { p: 'Los rangos son los que pone el laboratorio.' }] };
}
function hojaEstudios() {
  // los más nuevos: el último análisis completo y la última imagen de cada tipo
  const todos = itemsSalud('estudios'); if (!todos.length) return null;
  const ult = todos.filter(e => !e.informe).reduce((m, e) => e.fecha > m ? e.fecha : m, ''), visto = new Set(), elegidos = [];
  for (const e of todos) { if (e.informe ? visto.has(e.nombre) : e.fecha !== ult) continue; visto.add(e.nombre); elegidos.push(e); }
  const avisos = ultimosConAviso();
  return { titulo: 'Mis estudios', sub: (ult ? 'Análisis del ' + dia(ult) : '') + ' · ' + dia(hoy()),
    bloques: [...(avisos.length ? [{ h: '⚠ Fuera de lo normal', filas: avisos.flatMap(([e, a]) => a.map(t => ({ t: `${e.nombre}: ${t}`, mal: true }))) }] : []),
      ...elegidos.flatMap(e => [{ h: `${e.nombre} · ${dia(e.fecha)}` }, ...hojaValores(e).map(x => ({ ...x, h: x.h === 'Valores' ? '' : x.h }))])] };
}
function hojaSalud() {
  const s = salud(), c = controles(), edad = edadEj(), pesoUlt = c.find(x => x.peso), presUlt = c.find(x => x.alta);
  const imc = pesoUlt && s.altura ? pesoUlt.peso / ((s.altura / 100) ** 2) : null;
  const meds = itemsSalud('medicamentos').filter(m => m.estado !== 'no');
  const filas = [['Edad', edad ? edad + ' años' : ''], ['Altura', s.altura ? s.altura + ' cm' : ''], ['Peso', pesoUlt ? numEst(pesoUlt.peso) + ' kg (' + dia(pesoUlt.fecha) + ')' : ''],
    ['IMC', imc ? imc.toFixed(1).replace('.', ',') + ' · ' + textoImc(imc, pesoUlt.peso, s.altura) : ''],
    ['Presión', presUlt ? presUlt.alta + '/' + presUlt.baja + (presUlt.pulso ? ', pulso ' + presUlt.pulso : '') + ' (' + dia(presUlt.fecha) + ')' : ''],
    ['Grupo sanguíneo', s.sangre], ['Alergias', s.alergias], ['Enfermedades', s.condiciones], ['Mutualista', s.mutualista], ['Médico', s.medico], ['Emergencia', s.contacto], ['Notas', s.notas]]
    .filter(([, v]) => v).map(([t, d]) => ({ t, d: String(d) }));
  const avisos = ultimosConAviso();
  return { titulo: 'Resumen de salud', sub: dia(hoy()), bloques: [{ filas },
    ...(meds.length ? [{ h: 'Medicamentos', filas: meds.map(m => ({ t: m.nombre, d: [m.dosis, m.cuando].filter(Boolean).join(' · ') })) }] : []),
    ...(avisos.length ? [{ h: '⚠ Estudios fuera de lo normal', filas: avisos.flatMap(([e, a]) => a.map(t => ({ t: `${e.nombre} (${dia(e.fecha)}): ${t}`, mal: true }))) }] : [])] };
}
const HOJAS = { rutina: hojaRutina, estudio: hojaEstudio, estudios: hojaEstudios, salud: hojaSalud };
// WhatsApp: *negrita* para los títulos, un renglón por dato
function textoHoja(h) {
  return [`*${h.titulo}*`, h.sub, ...h.bloques.flatMap(b => [b.h ? `\n*${b.h}*` : '', b.p || '',
    ...(b.filas || []).map(f => `${f.mal ? '⚠ ' : '• '}${f.t}${f.d ? ': ' + f.d : ''}${f.nota ? ` (${f.nota})` : ''}`)])].filter(Boolean).join('\n');
}
function imprimir(q) {
  const h = HOJAS[q]?.(); if (!h) return;
  let hoja = $('#hoja'); if (!hoja) { hoja = document.createElement('div'); hoja.id = 'hoja'; document.body.append(hoja); }
  hoja.innerHTML = `<h1>${esc(h.titulo)}</h1><p class="sub">${esc(h.sub || '')}</p>` + h.bloques.map(b => (b.h ? `<h2>${esc(b.h)}</h2>` : '') + (b.p ? `<p>${esc(b.p)}</p>` : '') +
    (b.filas?.length ? `<table>${b.filas.map(f => `<tr${f.mal ? ' class="mal"' : ''}><td>${esc(f.t)}${f.nota ? `<small>${esc(f.nota)}</small>` : ''}</td><td>${esc(f.d || '')}</td></tr>`).join('')}</table>` : '')).join('');
  document.body.classList.add('imprimiendo');
  const fin = () => { document.body.classList.remove('imprimiendo'); removeEventListener('afterprint', fin); };
  addEventListener('afterprint', fin); window.print(); setTimeout(fin, 60000);
}
function mandarWhatsapp(q) {
  const h = HOJAS[q]?.(); if (!h) return;
  window.open('https://wa.me/?text=' + encodeURIComponent(textoHoja(h)), '_blank');
}
function vistaMedicamentos() {
  const l = itemsSalud('medicamentos'), ahora = l.filter(m => m.estado !== 'no'), antes = l.filter(m => m.estado === 'no');
  const f = m => filaSalud('medicamentos', m, m.nombre + (m.dosis ? ' ' + m.dosis : ''), [m.cuando, m.para].filter(Boolean).join(' · '),
    m.receta ? (m.receta < hoy() ? 'Receta vencida' : 'Receta hasta') : '', m.receta ? dia(m.receta) : '', m.receta && m.receta < sumarDias(hoy(), 7) && m.estado !== 'no' ? 'alerta' : '');
  return `<label class="forma-gasto" style="--t:var(--c-ej)"><span>📷</span><b>Foto de la caja</b><small>Sacale una foto a la caja o la receta y lo agrega</small><input id="foto-medicamento" type="file" accept="image/*" capture="environment" hidden></label>` +
    (ahora.length ? '<h2>Los que tomo</h2>' + ahora.map(f).join('') : '<p class="vacio">No hay medicamentos cargados. Tocá + para agregar uno.</p>') +
    (antes.length ? '<h2>Ya no los tomo</h2>' + antes.map(f).join('') : '');
}
function vistaReservas() {
  const l = itemsSalud('citas'), prox = l.filter(x => x.fecha >= hoy()).reverse(), pas = l.filter(x => x.fecha < hoy());
  const f = x => filaSalud('citas', x, x.especialidad, [x.lugar, x.nota].filter(Boolean).join(' · '), dia(x.fecha), x.hora || '', x.fecha <= sumarDias(hoy(), 1) && x.fecha >= hoy() ? 'alerta' : '');
  return (prox.length ? '<h2>Próximas</h2>' + prox.map(f).join('') : '<p class="vacio">No tenés turnos reservados. Tocá + para anotar uno.</p>') +
    (pas.length ? '<h2>Anteriores</h2>' + pas.slice(0, 40).map(f).join('') : '');
}
function vistaControles() {
  const c = controles();
  return '<p class="sub nota">Tocá + para anotar el peso o la presión de hoy.</p>' +
    (c.length ? c.slice(0, 100).map(x => `<div class="fila-comida"><div class="fila"><span>${dia(x.fecha)}<span class="sub">${esc(x.nota || '')}</span></span><span>${[x.peso ? String(x.peso).replace('.', ',') + ' kg' : '', x.alta ? x.alta + '/' + x.baja : ''].filter(Boolean).join(' · ')}<span class="sub">${x.pulso ? 'pulso ' + x.pulso : ''}</span></span></div>` +
      `<button class="borrar-comida" data-borrar-control="${esc(x.id)}" aria-label="Borrar control del ${dia(x.fecha)}">✕</button></div>`).join('') : '<p class="vacio">Todavía no anotaste ningún control.</p>');
}
// ---------- Salud del iPhone y Fitness: un atajo de la app Atajos manda cada noche pasos, peso, presión, pulso y los anillos ----------
const actividad = () => leerAjuste('salud_actividad', []) || [];
const deActividad = (f, k) => Number(actividad().find(x => x.fecha === f)?.[k] || 0);
const URL_IPHONE = () => `${C.url || 'https://TU-PROYECTO.supabase.co'}/functions/v1/bot?iphone=1`;
function vistaIphone() {
  const clave = leerAjuste('iphone_clave', ''), ult = leerAjuste('iphone_ultimo', ''), a = actividad(), u = a[a.length - 1];
  const cuando = ult ? new Intl.DateTimeFormat('es-UY', { timeZone: 'America/Montevideo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ult)) : '';
  const estado = ult ? `<p class="ok-txt">✓ Conectado · lo último llegó el ${esc(cuando)}</p>` : '<p class="sub">Todavía no llegó nada del iPhone. Armá el atajo con los pasos de abajo.</p>';
  const dato = (t, v) => v != null ? `<p><span>${t}</span><b>${esc(v)}</b></p>` : '';
  const resumen = u ? `<div class="resumen"><p class="falta"><span>${u.fecha === hoy() ? 'Hoy' : dia(u.fecha)}</span><b></b></p>` + dato('Pasos', u.pasos?.toLocaleString('es-UY')) + dato('Calorías activas (Moverse)', u.activas != null ? u.activas + ' kcal' : null) +
    dato('Ejercicio', u.ejercicio != null ? u.ejercicio + ' min' : null) + dato('De pie', u.depie != null ? u.depie + ' h' : null) + '</div>' : '';
  const copiar = (que, t) => `<button type="button" class="exportar" data-copiar="${que}">${t}</button>`;
  const pasos = [
    'Abrí la app <b>Atajos</b> → abajo <b>Automatización</b> → <b>＋</b> → <b>Hora del día</b>: 22:00, <b>Diariamente</b>, y elegí <b>Ejecutar inmediatamente</b>. Tocá <b>Nuevo atajo en blanco</b>.',
    'Agregá <b>Buscar muestras de salud</b>: tipo <b>Pasos</b>, fecha de inicio <b>es hoy</b>. Después <b>Calcular estadísticas</b> → <b>Suma</b>.',
    'Repetí lo mismo (con Suma) para <b>Energía activa</b>, <b>Minutos de ejercicio</b> y <b>Horas de pie</b>.',
    'Agregá <b>Buscar muestras de salud</b> para <b>Peso</b>, <b>Presión arterial sistólica</b>, <b>Presión arterial diastólica</b> y <b>Frecuencia cardíaca</b>: fecha de inicio <b>es hoy</b>, ordenar por <b>Fecha de inicio</b>, <b>Más reciente primero</b>, límite <b>1</b>.',
    'Agregá <b>Obtener contenido de URL</b>. Pegá la dirección (botón de abajo). Tocá ⌄: método <b>POST</b>, cuerpo <b>JSON</b>, y agregá campos de texto: <b>clave</b> (pegá la clave), <b>pasos</b>, <b>activas</b>, <b>ejercicio</b>, <b>depie</b>, <b>peso</b>, <b>alta</b>, <b>baja</b>, <b>pulso</b>; en cada uno poné el resultado que corresponde (mantené apretado → <b>Seleccionar variable</b>).',
    'Tocá ▶ abajo para probarlo una vez: tiene que contestar «Recibido: …». La primera vez el iPhone te pide permiso para leer Salud: dale <b>Permitir</b>.',
  ];
  return estado + resumen +
    (a.length ? '<h2>Pasos por día</h2>' + graficoDias('gd-pasos', f => deActividad(f, 'pasos'), { unidad: 'pasos', fmt: n => Math.round(n).toLocaleString('es-UY') }) +
      '<h2>Minutos de ejercicio (Fitness)</h2>' + graficoDias('gd-fit', f => deActividad(f, 'ejercicio'), { unidad: 'min' }) : '') +
    `<details class="hist-dia iphone-pasos"${ult ? '' : ' open'}><summary><b>Cómo armar el atajo</b><small>Una sola vez, en el iPhone</small><span></span></summary><div class="iphone-guia">` +
    `<ol>${pasos.map(p => `<li>${p}</li>`).join('')}</ol>` +
    `<div class="atajos">${copiar('url', '📋 Copiar dirección')}${clave ? copiar('clave', '🔑 Copiar clave') : '<button type="button" class="exportar" id="crear-clave">🔑 Crear clave</button>'}</div>` +
    (clave ? '<p class="sub">La clave sirve solo para que el atajo mande estos datos. Si la cambiás, hay que pegarla de nuevo en el atajo. <button type="button" class="enlace" id="crear-clave">Cambiar clave</button></p>' : '') +
    '<p class="sub">Peso, presión y pulso quedan también en «Peso y presión» (con 📱). Si el atajo corre dos veces el mismo día, se reemplaza, no se repite.</p></div></details>';
}
async function crearClaveIphone() {
  if (leerAjuste('iphone_clave', '') && !confirm('¿Cambiar la clave? Vas a tener que pegarla de nuevo en el atajo del iPhone.')) return;
  await ponerAjuste('iphone_clave', crypto.randomUUID().replace(/-/g, ''));
  const y = window.scrollY; await pintar(); window.scrollTo(0, y);
}
async function copiarIphone(que, boton) {
  const t = que === 'url' ? URL_IPHONE() : leerAjuste('iphone_clave', '');
  try { await navigator.clipboard.writeText(t); const antes = boton.textContent; boton.textContent = '✓ Copiada'; setTimeout(() => { boton.textContent = antes; }, 2000); }
  catch { prompt('Copiala desde acá:', t); }
}
function editarSalud() {
  const s = salud();
  dialogo('Mis datos de salud', DATOS_SALUD.map(([k, t, a]) => k === 'sangre' ? lista('sangre', t, GRUPOS.map(g => [g, g || '—'])) : campo(k, t, a + ' maxlength="200"')).join('') + '<p class="sub">Quedan guardados solo para vos. Completá lo que quieras.</p>',
    [['Guardar', f => {
      const nuevo = {};
      for (const [k] of DATOS_SALUD) { const v = String(f[k] || '').trim(); if (v) nuevo[k] = k === 'altura' ? Number(v) : v; }
      if (nuevo.nacimiento && nuevo.nacimiento > hoy()) throw new Error('La fecha de nacimiento no puede ser futura.');
      return ponerAjuste('salud', nuevo);
    }, 'si']]);
  poner(Object.fromEntries(DATOS_SALUD.map(([k]) => [k, s[k] ?? ''])));
}
function anotarControl() {
  dialogo('Anotar peso o presión', campo('peso', 'Peso (kg)', 'type="number" min="20" max="300" step="0.1" inputmode="decimal"') +
    '<div class="presion">' + campo('alta', 'Presión alta', 'type="number" min="60" max="260" step="1" inputmode="numeric" placeholder="Ej.: 130"') + campo('baja', 'Presión baja', 'type="number" min="30" max="160" step="1" inputmode="numeric" placeholder="Ej.: 80"') + '</div>' +
    campo('pulso', 'Pulso (opcional)', 'type="number" min="30" max="220" step="1" inputmode="numeric"') + campo('nota', 'Nota (opcional)', 'maxlength="80" placeholder="Ej.: en ayunas"') + campo('fecha', 'Día', `type="date" value="${hoy()}" max="${hoy()}" required`) +
    '<p class="sub">Presión en milímetros, como la da el aparato: 130 y 80 (no 13 y 8).</p>',
    [['Guardar', f => {
      const x = { id: Date.now().toString(36), fecha: f.fecha };
      if (f.peso) x.peso = Math.round(Number(f.peso) * 10) / 10;
      if (f.alta || f.baja) { if (!f.alta || !f.baja) throw new Error('Poné la presión alta y la baja.'); x.alta = Math.round(Number(f.alta)); x.baja = Math.round(Number(f.baja)); if (x.baja >= x.alta) throw new Error('La baja tiene que ser menor que la alta.'); }
      if (f.pulso) x.pulso = Math.round(Number(f.pulso));
      if (!x.peso && !x.alta && !x.pulso) throw new Error('Poné el peso, la presión o el pulso.');
      if (f.nota?.trim()) x.nota = f.nota.trim();
      return ponerAjuste('salud_controles', [...(leerAjuste('salud_controles', []) || []), x].slice(-500));
    }, 'si']]);
}
async function borrarControl(id) {
  const l = leerAjuste('salud_controles', []) || [], x = l.find(c => c.id === id);
  if (!x || !confirm(`¿Borrar el control del ${dia(x.fecha)}?`)) return;
  await ponerAjuste('salud_controles', l.filter(c => c.id !== id));
  const y = window.scrollY; await pintar(); window.scrollTo(0, y);
}

// La edad sale de la fecha de nacimiento cargada en Salud; si no está, de la que se puso a mano en Ejercicios.
const edadEj = () => {
  const n = salud().nacimiento;
  if (n) { const h = hoy(); let e = Number(h.slice(0, 4)) - Number(n.slice(0, 4)); if (h.slice(5) < n.slice(5)) e--; if (e >= 14 && e <= 110) return e; }
  const v = Number((D.ajustes || []).find(x => x.clave === 'edad')?.valor || localStorage.getItem('edad')); return v >= 14 && v <= 100 ? Math.round(v) : null;
};
async function guardarEdad(v) {
  const n = Math.round(Number(v));
  if (!(n >= 14 && n <= 100)) { rutinaError = 'Poné tu edad en años (entre 14 y 100).'; return pintarEjercicios(); }
  localStorage.setItem('edad', n); rutinaError = '';
  if (D.ajustes) { const ya = D.ajustes.find(x => x.clave === 'edad'); ya ? await db.upd('ajustes', ya.id, { valor: String(n) }) : await db.ins('ajustes', { clave: 'edad', valor: String(n) }); }
  await pintar();
}
async function pedirRutina() {
  if (rutinaPedida) return;
  const edad = edadEj();
  if (!edad) { rutinaError = 'Primero poné tu edad, así la rutina es para vos.'; pintarEjercicios(); return $('#edad-ej')?.focus(); }
  rutinaPedida = true; rutinaError = ''; pintarEjercicios();
  try {
    const r = PRUEBA ? await new Promise(ok => setTimeout(() => ok({ ...structuredClone(RUTINA_PRUEBA), edad }), 800)) : await pedirAsistente({ ...elegidoEj, edad }, 'rutina');
    rutina = { ...r, minutos: elegidoEj.minutos }; localStorage.setItem('rutina', JSON.stringify(rutina));
    guardarRutinaEnBiblioteca({ ...r, musculo: r.musculo || elegidoEj.musculo }).catch(() => { /* si falla, la rutina igual queda */ });
  } catch (x) { rutinaError = x.message || 'No pude armar la rutina. Probá de nuevo.'; }
  rutinaPedida = false; pintarEjercicios();
  if (rutina && !rutinaError) $('#rutina')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Contarle algo al asistente sin salir de la pantalla (Ingresar gasto y Alimentación), escrito o hablado.
// Va como un mensaje suelto (sin la charla del Asistente) y la respuesta se muestra ahí mismo.
const HABLADO = {
  gasto: { pantalla: 'ingresar', esperando: false, respuesta: null, escuchando: false },
  comida: { pantalla: 'alimentacion', esperando: false, respuesta: null, escuchando: false },
};
const pintarHablado = q => { if (tab === HABLADO[q].pantalla) main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + VISTAS[tab](); };
function cajaHablar(q, ejemplo, etiqueta) {
  const h = HABLADO[q], ocupado = h.esperando || h.escuchando;
  return `<form class="decir-aca" data-hablar="${q}"><input name="dicho" autocomplete="off" maxlength="300" placeholder="${esc(ejemplo)}" aria-label="${esc(etiqueta)}" required${ocupado ? ' disabled' : ''}>` +
    `<button type="button" class="mic-aca${h.escuchando ? ' grabando' : ''}" data-mic="${q}" aria-label="${h.escuchando ? 'Terminar de hablar' : 'Hablar'}"${h.esperando ? ' disabled' : ''}>${h.escuchando ? '⏹' : '🎤'}</button>` +
    `<button${ocupado ? ' disabled' : ''}>${h.esperando ? '…' : 'Anotar'}</button></form>` +
    (h.escuchando ? '<p class="sub">Te escucho… tocá ⏹ al terminar.</p>' : '') +
    (h.respuesta ? `<p class="globo${h.respuesta.error ? ' alerta' : ''}">${esc(h.respuesta.texto)}</p>` : '') +
    // recién anotado: un aviso corto con Anular, que se va solo a los pocos segundos (el plato ya queda en la lista)
    (q === 'comida' && h.nuevas?.length ? `<div class="recien"><p><span>✓ Anotado</span><button type="button" data-anular-comida>Anular</button></p></div>` : '');
}
async function anotarHablado(q, texto) {
  const h = HABLADO[q];
  texto = texto.trim();
  if (h.esperando || !texto) return;
  // en Alimentación alcanza con decir el plato: "una milanesa con puré" se entiende como "estoy comiendo…"
  if (q === 'comida' && !/[?¿]|^(com[ií]|estoy|almorc|desayun|cen[eé]|merend|me com|tom[eé]|anot|borr|cambi|cu[aá]nt)/i.test(texto)) texto = 'Estoy comiendo ' + texto;
  const antes = new Set((D.comidas || []).map(c => c.id));
  h.esperando = true; h.respuesta = null; h.nuevas = []; pintarHablado(q);
  try { h.respuesta = { texto: (await preguntar(texto, [])).texto }; agendaPedida = 0; }
  catch (x) { h.respuesta = { texto: x.message || 'No pude anotarlo. Probá de nuevo.', error: true }; }
  h.esperando = false;
  if (tab !== h.pantalla) return;
  await pintar().catch(fallo); // trae lo anotado
  if (q === 'comida' && D.comidas) {
    h.nuevas = D.comidas.filter(c => !antes.has(c.id)).map(c => c.id);
    if (h.nuevas.length) {
      h.respuesta = null; pintarHablado(q); // ya quedó anotado: sin el detalle arriba
      clearTimeout(h.reloj);
      h.reloj = setTimeout(() => { h.nuevas = []; if (!h.esperando && !h.escuchando) pintarHablado(q); }, 8000);
    }
  }
}
// Anular lo recién anotado (todo lo de esa vez)
async function anularComida() {
  const h = HABLADO.comida, ids = h.nuevas || [];
  clearTimeout(h.reloj); h.nuevas = [];
  for (const id of ids) await db.del('comidas', id);
  h.respuesta = ids.length ? { texto: 'Anulado.' } : null;
  const y = window.scrollY; await pintar(); window.scrollTo(0, y);
  h.reloj = setTimeout(() => { h.respuesta = null; if (!h.esperando && !h.escuchando) pintarHablado('comida'); }, 4000);
}
async function borrarComida(id) {
  const c = (D.comidas || []).find(x => x.id === id);
  if (!c || !confirm(`¿Borrar «${c.comida}» (${kcal(c.kcal)} kcal)?`)) return;
  await db.del('comidas', id);
  const h = HABLADO.comida;
  if ((h.nuevas || []).includes(id)) { h.nuevas = h.nuevas.filter(x => x !== id); h.respuesta = { texto: `Listo, borré «${c.comida}». ${h.nuevas.length ? '' : 'Contame de nuevo qué estás comiendo.'}`.trim() }; }
  const y = window.scrollY; await pintar(); window.scrollTo(0, y);
}
// Micrófono de estas pantallas: graba, pasa a texto con el mismo servicio del Asistente y lo anota.
let grabadorAca = null;
async function microfonoAca(q) {
  const h = HABLADO[q];
  if (grabadorAca) return grabadorAca.stop();
  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    const g = new MediaRecorder(flujo), partes = [];
    const tope = setTimeout(() => g.state === 'recording' && g.stop(), 60000);
    g.ondataavailable = e => partes.push(e.data);
    g.onstop = async () => {
      clearTimeout(tope); flujo.getTracks().forEach(t => t.stop()); grabadorAca = null; h.escuchando = false; h.esperando = true; pintarHablado(q);
      let dicho = '';
      try {
        if (PRUEBA) throw new Error('En el modo de prueba no se escucha.');
        dicho = (await pedirAsistente({ audio: await aWav(new Blob(partes, { type: g.mimeType })) })).escuchado || '';
        if (!dicho) throw new Error('No se entendió. Probá de nuevo.');
      } catch (x) { h.respuesta = { texto: x.message || 'No pude escuchar. Probá de nuevo.', error: true }; }
      h.esperando = false;
      if (dicho) return anotarHablado(q, dicho);
      pintarHablado(q);
    };
    g.start(); grabadorAca = g; h.escuchando = true; h.respuesta = null;
  } catch { h.respuesta = { texto: 'No pude usar el micrófono. Dale permiso y probá de nuevo.', error: true }; }
  pintarHablado(q);
}

async function pintar() {
  const tablas = ['personas', 'prestamos', 'pagos', 'gastos', 'facturas', 'recurrentes'];
  // Las de Alimentación no frenan el resto: si todavía no se crearon en Supabase, quedan vacías y la pantalla lo avisa.
  const comida = ['alimentos', 'comidas', 'ajustes'];
  const cargar = async () => {
    const [datos, extra] = await Promise.all([Promise.all(tablas.map(t => db.sel(t))), Promise.all(comida.map(t => db.sel(t).catch(() => null)))]);
    D = Object.fromEntries([...tablas.map((t, i) => [t, datos[i]]), ...comida.map((t, i) => [t, extra[i]])]);
  };
  await cargar();
  if (await generarRepetidos()) await cargar();
  main.innerHTML = (PRUEBA ? '<div class="prueba">MODO DE PRUEBA: datos inventados, no se guardan.</div>' : '') + VISTAS[tab]();
  document.body.classList.toggle('inicio', tab === 'inicio'); document.body.classList.remove('entrada');
  if (tab === 'inicio') { traerCambio(); pintarAvisosMails(); buscarUrgentes(); traerMails(120_000); }
  if (tab === 'avisos') buscarUrgentes();
  if (tab === 'dolar') traerHistoria();
  if (tab === 'agenda') traerAgenda();
  if (tab === 'asistente') traerMails();
  if (tab === 'facturas' || tab === 'gastos') traerMails(60_000);
  const campoVisto = tab === 'clima_campo' && camposClima().find(x => x.id === campoSel);
  if (campoVisto) traerPronostico(campoVisto);
  if (tab === 'clima') camposClima().forEach(traerPronostico);
  if (tab.startsWith('clima') && D.ajustes) localidadLasMinas().catch(() => {}).then(traerLluviaDiario).then(traerInumet);
  if (tab === 'noticias') traerNoticiasApp();
  document.body.dataset.pantalla = tab;
  $('#titulo').textContent = tab === 'categoria' ? catSel.split('|')[0] : campoVisto ? campoVisto.nombre : PANTALLAS[tab];
  $('#volver').hidden = tab === 'inicio';
  $('#irinicio').hidden = tab === 'inicio'; // en Asistente va más arriba, para no tapar el cuadro de escribir (estilo.css)
  // Dentro del Asistente (Mi día, o una charla abierta como la de los mails) el botón vuelve al Asistente, no afuera del todo.
  $('#irinicio').textContent = quedaEnAsistente() ? '‹ Asistente' : '⌂ Inicio';
  $('#volver').textContent = '‹ ' + (ATRAS(tab) === 'inicio' ? 'Inicio' : PANTALLAS[ATRAS(tab)]);
  $('#mas').hidden = tab === 'inicio' || tab === 'salud' || tab === 'salud_estudio' || tab === 'salud_iphone' || tab === 'economia' || tab === 'ingresar' || tab === 'avisos' || tab === 'ejercicios' || tab === 'dolar' || tab === 'asistente' || tab === 'noticias' || ['graficos', 'categorias', 'categoria', 'buscar'].includes(tab) || (['alimentacion', 'tabla_kcal'].includes(tab) && !D.comidas);
  $('#salir').hidden = PRUEBA;
}

function pantallaClave(error = '') {
  guardarSes(null); D = {}; charla = []; agendaDatos = null; agendaPedida = 0; mailsDatos = null; mailsError = ''; mailsPedidos = 0; dlg.close();
  $('#volver').hidden = $('#mas').hidden = $('#salir').hidden = $('#irinicio').hidden = true;
  $('#titulo').textContent = PANTALLAS.inicio; history.replaceState(null, '', location.pathname); tab = 'inicio'; document.body.classList.remove('inicio'); document.body.classList.add('entrada');
  main.innerHTML = `<form class="entrar"><label>Correo<input name="email" type="email" autocomplete="username" required></label>
    <label>Clave<input name="password" type="password" autocomplete="current-password" required></label>
    <button>Entrar</button><p class="alerta">${esc(error)}</p></form>`;
  main.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    try { await auth('password', Object.fromEntries(new FormData(e.target))); marcarUso(); await pintar(); }
    catch (x) { pantallaClave(x.message); }
  };
}

// ---------- Formularios ----------
const campo = (nombre, etiqueta, attrs = '') => `<label>${etiqueta}<input name="${nombre}" ${attrs}></label>`;
const lista = (nombre, etiqueta, op) => `<label>${etiqueta}<select name="${nombre}">${op.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
const MONTO = campo('monto', 'Monto', 'type="number" step="0.01" min="0.01" inputmode="decimal" required');
// Moneda: dos botones, pesos ya viene marcado (no hace falta tocar nada).
const MONEDA = `<div class="seg-t">Moneda</div><div class="seg"><label><input type="radio" name="moneda" value="UYU" checked><span>Pesos</span></label><label><input type="radio" name="moneda" value="USD"><span>Dólares</span></label></div>`;
// Desplegable que va creciendo: las opciones son las ya usadas (primero las más frecuentes) y "Otra…" para agregar una nueva.
function desplegable(nombre, etiqueta, usados, base) {
  const cuenta = {};
  for (const v of usados) if (v) cuenta[v] = (cuenta[v] || 0) + 1;
  const todas = [...new Set([...Object.keys(cuenta).sort((x, y) => cuenta[y] - cuenta[x]), ...base])];
  return `<label>${etiqueta}<select name="${nombre}" data-otra="${nombre}">${todas.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}<option value="__otra">➕ Otra…</option></select></label>` +
    `<label data-para="${nombre}" hidden>Nueva<input name="${nombre}_nueva" autocomplete="off"></label>`;
}
const elegido = (f, nombre) => {
  const v = f[nombre] === '__otra' ? String(f[nombre + '_nueva'] || '').trim() : f[nombre];
  if (!v) throw new Error('Escribí el nombre.');
  return v;
};
const CATEGORIAS = ['panadería', 'supermercado', 'carnicería', 'verdulería', 'farmacia', 'combustible', 'ferretería', 'restaurante', 'ropa', 'salud', 'educación', 'regalos', 'varios'];
const EMPRESAS = ['UTE', 'Antel', 'OSE', 'Contribución', 'Gas', 'Internet', 'Seguro', 'Gastos comunes'];
const CASAS_GASTO = lista('propiedad', 'Propiedad', [['', 'Personal'], ['casa', 'Casa'], ['san_luis', 'San Luis']]);
const CASAS = lista('propiedad', 'Propiedad', [['', '—'], ['casa', 'Casa'], ['san_luis', 'San Luis']]);

// acciones: [[texto, funcion, clase]]. Cada función recibe los datos del formulario.
function dialogo(titulo, cuerpo, acciones) {
  dlg.innerHTML = `<form><b>${esc(titulo)}</b>${cuerpo}<p class="alerta" id="err"></p><div class="botones">${acciones.map((a, i) => `<button value="${i}" class="${a[2] || ''}">${a[0]}</button>`).join('')}<button value="no" formnovalidate>Cerrar</button></div></form>`;
  dlg.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const i = e.submitter.value;
    if (i === 'no') return dlg.close();
    const botones = dlg.querySelectorAll('button');
    botones.forEach(b => b.disabled = true);
    try {
      if (await acciones[i][1](Object.fromEntries(new FormData(e.target))) !== false) { dlg.close(); await pintar(); }
    } catch (x) { $('#err').textContent = x.message; }
    botones.forEach(b => b.disabled = false);
  };
  dlg.showModal();
}

const borrar = (tabla, id) => ['Borrar', async () => { if (!confirm('¿Borrar? No se puede deshacer.')) return false; await db.del(tabla, id); }];

// Gasto nuevo. Si viene de una foto, `pre` trae lo que se leyó y se rellena el formulario para que lo revise y toque Guardar.
function nuevoGasto(pre) {
  dialogo(pre ? 'Revisá y guardá' : 'Nuevo gasto', MONTO + MONEDA + desplegable('categoria', 'Categoría', D.gastos.map(g => g.categoria), CATEGORIAS) + campo('detalle', 'Detalle') + CASAS_GASTO + campo('fecha', 'Fecha', `type="date" value="${hoy()}" required`),
    [['Guardar', f => db.ins('gastos', { fecha: f.fecha, monto: f.monto, moneda: f.moneda, categoria: elegido(f, 'categoria').toLowerCase(), detalle: f.detalle || null, propiedad: f.propiedad || null }), 'si']]);
  if (!pre) return;
  const q = n => dlg.querySelector(`[name="${n}"]`);
  if (pre.monto) q('monto').value = pre.monto;
  dlg.querySelector(`[name="moneda"][value="${pre.moneda === 'USD' ? 'USD' : 'UYU'}"]`).checked = true;
  const cat = String(pre.categoria || '').toLowerCase(), sel = q('categoria');
  if ([...sel.options].some(o => o.value === cat)) sel.value = cat;
  else if (cat) { sel.value = '__otra'; sel.dispatchEvent(new Event('change', { bubbles: true })); q('categoria_nueva').value = cat; }
  q('detalle').value = pre.detalle || '';
  if (pre.fecha) q('fecha').value = pre.fecha;
}

// Foto de una factura o ticket: se achica en el teléfono, la lee el bot (Claude) y devuelve los datos. La foto no se guarda.
const achicarFoto = async archivo => {
  const bmp = await createImageBitmap(archivo), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.82));
  return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(blob); });
};
// En la lista también pueden venir entregas: "pago a" (Debo yo) y "cobro de" (Me deben), con el nombre en el detalle.
const ENTREGAS = { 'pago a': 'debo', 'cobro de': 'me_deben' };
function verEntrega(g) {
  const sentido = ENTREGAS[g.categoria], n = g.detalle.toLowerCase(), iguales = D.personas.filter(q => q.nombre.toLowerCase() === n), parecidas = D.personas.filter(q => q.nombre.toLowerCase().split(/\s+/).includes(n));
  const q = iguales[0] || (parecidas.length === 1 ? parecidas[0] : null);
  if (!q && parecidas.length > 1) return { texto: 'hay más de una persona con ese nombre: anotalo a mano', saltar: true };
  const suyos = q ? prestamosDe(q, sentido).filter(p => p.moneda === g.moneda) : [], pend = suyos.filter(p => p.saldo > 0);
  const falta = Math.round(pend.reduce((t, p) => t + p.saldo, 0) * 100) / 100;
  // La misma entrega ya anotada (aunque haya quedado repartida entre varios préstamos)
  const porDia = {};
  for (const x of D.pagos.filter(x => suyos.some(p => p.id === x.prestamo_id))) porDia[x.fecha] = (porDia[x.fecha] || 0) + Number(x.monto);
  if (Object.entries(porDia).some(([f, t]) => Math.abs(t - g.monto) < 0.01 && Math.abs(Date.parse(f) - Date.parse(g.fecha)) <= 7 * 864e5)) return { texto: 'ya estaba en el historial, no se repite', saltar: true };
  if (pend.length && g.monto > falta) return { texto: `no se carga: el saldo es de solo ${plata(falta, g.moneda)}`, saltar: true };
  if (!pend.length) return { q, sentido, pend, texto: 'sin saldo pendiente: queda en el historial como saldado' };
  return { q, sentido, pend, texto: `saldo ahora ${plata(falta, g.moneda)}, queda ${plata(falta - g.monto, g.moneda)}` };
}
async function cargarEntrega(g) {
  const v = verEntrega(g);
  if (v.saltar) return;
  if (v.pend.length) return repartir(v.pend, g.monto, g.fecha);
  const q = v.q || await db.ins('personas', { nombre: g.detalle });
  const p = await db.ins('prestamos', { persona_id: q.id, sentido: v.sentido, monto: g.monto, moneda: g.moneda, fecha: g.fecha, nota: 'ya saldado' });
  await db.ins('pagos', { prestamo_id: p.id, monto: g.monto, fecha: g.fecha });
}
// Aviso del 1º de cada mes: falta el resumen de Prex del mes que terminó (está completo cuando se cargó con fecha del último día).
function faltaPrex() {
  const m = mesAnterior(hoy().slice(0, 7)), [a, b] = m.split('-').map(Number), ultimo = m + '-' + String(new Date(Date.UTC(a, b, 0)).getUTCDate()).padStart(2, '0');
  if (D.gastos.some(g => /^prex /i.test(g.detalle || '') && g.fecha === ultimo)) return '';
  return new Intl.DateTimeFormat('es-UY', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(a, b - 1, 1)));
}
// Varios gastos juntos, uno por renglón: fecha; categoría; monto; detalle (y USD al final si es en dólares).
function leerListaGastos(texto) {
  return String(texto).split(/\n+/).map(x => x.trim()).filter(Boolean).map((renglon, i) => {
    const [f = '', categoria = '', m = '', detalle = '', mon = ''] = renglon.split(';').map(x => x.trim());
    const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(f), fecha = d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : f;
    const monto = /^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(m) ? Number(m.replace(/\./g, '').replace(',', '.')) : NaN;
    if (!/^\d{4}-\d\d-\d\d$/.test(fecha) || isNaN(Date.parse(fecha)) || !categoria || !(monto > 0)) throw new Error(`No entendí el renglón ${i + 1}: ${renglon.slice(0, 60)}`);
    if (ENTREGAS[categoria.toLowerCase()] && !detalle) throw new Error(`Falta el nombre en el renglón ${i + 1}: ${renglon.slice(0, 60)}`);
    return { fecha, categoria: categoria.toLowerCase(), monto, detalle: detalle || null, moneda: /^usd$/i.test(mon) ? 'USD' : 'UYU' };
  });
}
// Los renglones de Prex son totales del mes: si ese mes ya estaba cargado, se corrige el importe en vez de sumarlo otra vez.
const yaDePrex = g => /^prex /i.test(g.detalle || '') ? D.gastos.find(x => (x.detalle || '').toLowerCase() === g.detalle.toLowerCase() && x.fecha.slice(0, 7) === g.fecha.slice(0, 7) && x.moneda === g.moneda) : null;
// El mismo gasto ya cargado (igual fecha, importe y detalle): si se pega la lista dos veces no se repite.
const yaCargado = g => !yaDePrex(g) && D.gastos.some(x => x.fecha === g.fecha && x.moneda === g.moneda && Math.abs(Number(x.monto) - g.monto) < 0.01 && (x.detalle || '') === (g.detalle || ''));
function pegarLista() {
  dialogo('Pegar una lista de gastos', '<p class="sub">Pegá la lista acá. Antes de guardar te muestro qué se va a cargar.</p><label>Lista<textarea name="lista" rows="7" required></textarea></label>',
    [['Ver', f => { revisarLista(leerListaGastos(f.lista)); return false; }, 'si']]);
}
function revisarLista(l) {
  if (!l.length) throw new Error('La lista está vacía.');
  const entregas = l.filter(g => ENTREGAS[g.categoria]), gastos = l.filter(g => !ENTREGAS[g.categoria]);
  const meses = [...new Set(gastos.map(g => g.fecha.slice(0, 7)))].sort();
  const repetido = g => { if (yaCargado(g)) return ' · ya estaba, no se repite'; const x = !yaDePrex(g) && D.gastos.find(x => x.moneda === g.moneda && x.fecha.slice(0, 7) === g.fecha.slice(0, 7) && Math.abs(Number(x.monto) - g.monto) < 1); return x ? ` · ⚠ ya hay uno igual: ${x.categoria}, ${dia(x.fecha)}` : ''; };
  dialogo('¿Cargo esto?', entregas.map(g => `<div class="resumen"><p><span>${g.categoria === 'pago a' ? 'Pago a' : 'Cobro de'} ${esc(g.detalle)}<span class="sub">${esc(dia(g.fecha) + ' · ' + verEntrega(g).texto)}</span></span><span>${esc(plata(g.monto, g.moneda))}</span></p></div>`).join('') + meses.map(m => {
    const del = gastos.filter(g => g.fecha.startsWith(m)), tot = ['UYU', 'USD'].filter(x => del.some(g => g.moneda === x)).map(x => plata(del.filter(g => g.moneda === x).reduce((t, g) => t + Math.round(g.monto * 100), 0) / 100, x)).join(' · ');
    return `<div class="resumen">` + del.map(g => `<p><span>${esc(g.categoria)}<span class="sub">${esc(g.detalle || dia(g.fecha))}${yaDePrex(g) ? ' · ya estaba, se actualiza' : ''}${esc(repetido(g))}</span></span><span>${esc(plata(g.monto, g.moneda))}</span></p>`).join('') + `<p class="falta"><span>${esc(m.split('-').reverse().join('/'))}</span><b>${esc(tot)}</b></p></div>`;
  }).join(''), [['Guardar', async () => {
    for (const g of entregas) await cargarEntrega(g);
    for (const g of gastos) { if (yaCargado(g)) continue; const ya = yaDePrex(g); ya ? await db.upd('gastos', ya.id, { monto: g.monto, fecha: g.fecha }) : await db.ins('gastos', { ...g, propiedad: null }); }
  }, 'si']]);
}
main.addEventListener('click', e => { if (e.target.closest('#gasto-lista, [data-prex]')) pegarLista(); });
async function gastoDesdeFoto(archivo) {
  if (PRUEBA) return alert('En el modo de prueba no se leen fotos.');
  dialogo('Leyendo la factura…', '<p>Un momento, estoy mirando la foto.</p>', []);
  try {
    const imagen = await achicarFoto(archivo);
    if (Date.now() > ses.vence) await auth('refresh_token', { refresh_token: ses.refresh });
    const r = await fetch(`${C.url}/functions/v1/bot?leer=foto`, { method: 'POST', headers: { apikey: C.anon, Authorization: 'Bearer ' + ses.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ imagen, categorias: [...new Set([...D.gastos.map(g => g.categoria), ...CATEGORIAS])].slice(0, 40) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'No se pudo leer la foto (' + r.status + ').');
    dlg.close();
    nuevoGasto(j);
  } catch (x) {
    dlg.close();
    dialogo('No se pudo leer', `<p class="alerta">${esc(x.message || 'Probá de nuevo.')}</p><p>Podés cargarlo a mano con el botón +.</p>`, []);
  }
}

const NUEVO = {
  gastos: () => nuevoGasto(),
  me_deben: () => nuevoPrestamo('me_deben'),
  debo: () => nuevoPrestamo('debo'),
  // Cita nueva: va directo a Google Calendar (calendario principal) y aparece en la Agenda.
  agenda: () => dialogo('Nueva cita en Google Calendar', campo('titulo', 'Qué es', 'maxlength="100" placeholder="Ej.: Dentista" required') +
    campo('fecha', 'Día', `type="date" value="${hoy()}" min="${hoy()}" required`) + campo('hora', 'Hora (vacío = todo el día)', 'type="time"') +
    lista('minutos', 'Dura', [['60', '1 hora'], ['30', 'Media hora'], ['90', '1 hora y media'], ['120', '2 horas'], ['240', '4 horas']]),
    [['Guardar', async f => {
      if (PRUEBA) { agendaDatos ||= { actualizada: new Date().toISOString(), eventos: [] }; agendaDatos.eventos.push({ fecha: f.fecha, hora: f.hora, titulo: f.titulo, tipo: 'personal', clave: 'p' + Date.now() }); agendaDatos.eventos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora)); }
      else { await pedirAsistente({ nueva: { titulo: f.titulo, fecha: f.fecha, hora: f.hora, minutos: Number(f.minutos) } }, 'agenda'); agendaPedida = 0; }
      agendaTipo = 'personal';
    }, 'si']]),
  repetidos: () => formRepetido(null),
  alimentacion: () => nuevaComida(),
  tabla_kcal: () => formAlimento(null),
  salud_controles: () => anotarControl(),
  salud_estudios: () => formSalud('estudios'),
  salud_medicamentos: () => formSalud('medicamentos'),
  salud_reservas: () => formSalud('citas'),
  clima: () => formLluvia(),
  clima_campo: () => formLluvia(null, campoSel),
  facturas: () => dialogo('Nueva factura', desplegable('empresa', 'Empresa', D.facturas.map(f => f.empresa), EMPRESAS) + CASAS + MONTO + MONEDA + campo('vence', 'Vence', 'type="date"'),
    [['Guardar', f => db.ins('facturas', { empresa: elegido(f, 'empresa'), propiedad: f.propiedad || null, monto: f.monto, moneda: f.moneda, vence: f.vence || null }), 'si']]),};

function nuevoPrestamo(sentido) {
    let avisado = '';
    dialogo(sentido === 'debo' ? 'Me prestaron' : 'Presté', campo('persona', 'Persona', 'required list="gente"') +
      `<datalist id="gente">${D.personas.map(p => `<option value="${esc(p.nombre)}">`).join('')}</datalist>` + MONTO + MONEDA + campo('fecha', 'Fecha', `type="date" value="${hoy()}" required`) + campo('nota', 'Nota') + campo('recordar', 'Avisarme el (opcional)', 'type="date"') +
      campo('pct', 'Interés anual % (opcional)', 'type="number" step="0.01" min="0.01" inputmode="decimal"') + campo('meses', 'Plazo en meses (si lleva interés)', 'type="number" step="1" min="1" max="600" inputmode="numeric"') + '<div id="interes"></div>',
      [['Guardar', async ({ persona: nombre, pct, meses, ...f }) => {
        f.sentido = sentido;
        if (pct && !meses) throw new Error('Poné el plazo en meses para calcular el interés.');
        let q = D.personas.find(p => p.nombre.toLowerCase() === nombre.trim().toLowerCase());
        if (q?.no_prestar && f.sentido === 'me_deben' && avisado !== q.id) {
          avisado = q.id;
          $('#err').textContent = `⛔ ${q.nombre} está marcado como "no prestarle"${q.motivo ? ': ' + q.motivo : ''}. Tocá Guardar otra vez si igual le prestaste.`;
          return false;
        }
        q ||= await db.ins('personas', { nombre: nombre.trim() });
        await db.ins('prestamos', { ...f, persona_id: q.id, recordar: f.recordar || null });
        if (pct) await db.ins('prestamos', { persona_id: q.id, sentido, monto: interesAnual(f.monto, pct, meses), moneda: f.moneda, fecha: f.fecha,
          nota: `Interés ${String(Number(pct)).replace('.', ',')} % anual (${Number(meses)} meses, hasta ${dia(sumarMeses(f.fecha, meses))})` });
      }, 'si']]);
    const form = dlg.querySelector('form'), el = x => form.querySelector(`[name="${x}"]`);
    const mostrar = () => {
      const monto = Number(el('monto').value), pct = Number(el('pct').value), meses = Number(el('meses').value), m = form.querySelector('[name="moneda"]:checked').value;
      if (!(monto > 0 && pct > 0 && meses > 0)) return void ($('#interes').innerHTML = '');
      const i = interesAnual(monto, pct, meses);
      $('#interes').innerHTML = `<div class="resumen"><p><span>Capital</span><span>${plata(monto, m)}</span></p><p><span>Interés</span><span>${plata(i, m)}</span></p><p class="falta"><span>Total</span><b>${plata(monto + i, m)}</b></p></div>`;
    };
    form.addEventListener('input', mostrar);
    form.addEventListener('change', mostrar);
}
const interesAnual = (monto, pct, meses) => Math.round(monto * pct * meses / 12) / 100;
// Suma meses a una fecha AAAA-MM-DD (31/01 + 1 mes = 28/02).
const sumarMeses = (f, meses) => {
  const [a, m, d] = f.split('-').map(Number), ultimo = new Date(Date.UTC(a, m - 1 + Number(meses) + 1, 0));
  ultimo.setUTCDate(Math.min(d, ultimo.getUTCDate()));
  return ultimo.toISOString().slice(0, 10);
};

function detalle(id) {
  if (id.startsWith('nombre:') || id === 'volver:') { verPersona = id.slice(7) || null; window.scrollTo(0, 0); return pintar().catch(fallo); }
  if (id.startsWith('editar:')) return editarNombre(persona(id.slice(7)));
  if (id.startsWith('pago:')) {
    const x = D.pagos.find(x => x.id === id.slice(5)), p = D.prestamos.find(p => p.id === x.prestamo_id);
    return dialogo('Pago de ' + plata(x.monto, p.moneda), `<p>${esc(persona(p.persona_id).nombre)} · ${dia(x.fecha)}</p>` + MONTO + campo('fecha', 'Fecha', 'type="date" required'), [['Guardar cambios', async f => {
      const tope = Math.round((saldo(p) + Number(x.monto)) * 100) / 100;
      if (Number(f.monto) > tope) throw new Error('No puede ser más de ' + plata(tope, p.moneda) + '.');
      await db.upd('pagos', x.id, { monto: Number(f.monto), fecha: f.fecha });
    }, 'si'], borrar('pagos', x.id)]), poner({ monto: x.monto, fecha: x.fecha });
  }
  if (id.startsWith('persona:')) {
    const q = persona(id.slice(8));
    return dialogo(q.nombre, `<p>${esc(q.motivo || 'Sin motivo anotado.')}</p>`, [['Quitar la marca', () => db.upd('personas', q.id, { no_prestar: false, motivo: null }), 'si']]);
  }
  if (tab === 'repetidos') {
    const r = D.recurrentes.find(x => x.id === id);
    return dialogo(r.categoria + ' · ' + plata(r.monto, r.moneda), `<p>${esc(['Día ' + r.dia + ' de cada mes', PROP[r.propiedad], r.detalle].filter(Boolean).join(' · '))}</p><p class="sub">Si lo borrás, no se borran los gastos que ya se cargaron.</p>`,
      [['Editar', () => { formRepetido(r); return false; }, 'si'], borrar('recurrentes', id)]);
  }
  if (tab === 'gastos' || tab === 'categoria' || tab === 'buscar') {
    const g = D.gastos.find(x => x.id === id);
    return dialogo(g.categoria + ' · ' + plata(g.monto, g.moneda), `<p>${esc([dia(g.fecha), PROP[g.propiedad], g.detalle].filter(Boolean).join(' · '))}</p>`, [['Editar', () => { editarGasto(g); return false; }, 'si'], borrar('gastos', id)]);
  }
  if (tab === 'facturas') {
    const f = D.facturas.find(x => x.id === id);
    if (f.estado === 'confirmar') {
      const resolver = async cambios => { for (const x of D.facturas.filter(x => x.id === id || (f.cuenta && x.cuenta === f.cuenta && x.estado === 'confirmar'))) await db.upd('facturas', x.id, cambios); };
      return dialogo(f.empresa + ' · ' + plata(f.monto, f.moneda), `<p>${esc(['Cuenta ' + f.cuenta, f.vence && 'vence ' + dia(f.vence)].filter(Boolean).join(' · '))}</p><p class="sub">Solo van las facturas personales, no las de la empresa. Se pregunta una vez por cuenta.</p>` + CASAS,
        [['Sí, es mía', d => resolver({ estado: 'ok', propiedad: d.propiedad || null }), 'si'], ['No es (empresa u otro)', () => resolver({ estado: 'descartada' })]]);
    }
    return verFactura(f);
  }
  const p = D.prestamos.find(x => x.id === id), q = persona(p.persona_id), s = saldo(p);
  const pagos = D.pagos.filter(x => x.prestamo_id === id).map(x => `<span class="sub">Pagó ${plata(x.monto, p.moneda)} el ${dia(x.fecha)}</span>`).join('');
  dialogo(q.nombre + ' · saldo ' + plata(s, p.moneda),
    `<p>${plata(p.monto, p.moneda)} el ${dia(p.fecha)} (${hace(p.fecha)})${p.nota ? ' · ' + esc(p.nota) : ''}</p>${pagos}` +
    (s > 0 ? campo('pago', 'Anotar un pago', `type="number" step="0.01" min="0.01" max="${s.toFixed(2)}" inputmode="decimal"`) + campo('recordar', 'Avisarme el', `type="date" value="${p.recordar || ''}"`) : '') +
    campo('motivo', 'Motivo (si marcás "no prestarle")', `value="${esc(q.motivo)}"`),
    [...(s > 0 ? [['Guardar', async f => {
      if (f.pago) await db.ins('pagos', { prestamo_id: id, monto: f.pago, fecha: hoy() });
      await db.upd('prestamos', id, { recordar: f.recordar || null });
    }, 'si']] : []),
    ['Editar', () => { editarPrestamo(p, q); return false; }],
    ['No prestarle ⛔', f => db.upd('personas', q.id, { no_prestar: true, motivo: f.motivo || null })],
    ['Borrar', async () => {
      const n = D.pagos.filter(x => x.prestamo_id === id).length;
      if (!confirm(`¿Borrar ${esInteres(p) ? 'este interés' : 'este préstamo'} de ${plata(p.monto, p.moneda)}?${n ? `\n\nTambién se ${n === 1 ? 'borra su pago' : 'borran sus ' + n + ' pagos'}.` : ''}\n\nNo se puede deshacer.`)) return false;
      await db.del('prestamos', id);
    }]]);
}

// ---------- Facturas: al pagarlas se anotan solas en Gastos ----------
// El gasto que sale de una factura lleva el mismo id que ella: así no se carga dos veces y se puede deshacer.
// La marca pagada y anota el gasto. Devuelve false si antes tiene que preguntar algo.
function pagarFactura(f, fecha) {
  const cat = f.empresa.toLowerCase();
  const anotar = async () => {
    await db.ins('gastos', { id: f.id, fecha, monto: f.monto, moneda: f.moneda, categoria: cat, detalle: 'factura pagada' + (f.vence ? ' (vencía ' + dia(f.vence) + ')' : ''), propiedad: f.propiedad || null });
    await db.upd('facturas', f.id, { pagada: true });
  };
  // ¿Ya se había cargado a mano (o por foto, o por Telegram)? Mismo importe, fecha cercana y que no sea de otra factura.
  const ya = D.gastos.find(x => x.moneda === f.moneda && Math.abs(Number(x.monto) - Number(f.monto)) < 1 &&
    Math.abs(Date.parse(x.fecha) - Date.parse(fecha)) <= 45 * 864e5 && !D.facturas.some(o => o.id === x.id));
  if (!ya) return anotar();
  dialogo('¿Ya estaba en Gastos?', `<p>Hay un gasto de ${plata(ya.monto, ya.moneda)} el ${dia(ya.fecha)} en ${esc(ya.categoria)}${ya.detalle ? ' (' + esc(ya.detalle) + ')' : ''}.</p><p>¿Es este mismo pago?</p>`,
    [['Sí, es ese', () => db.upd('facturas', f.id, { pagada: true }), 'si'], ['No, anotar otro', anotar]]);
  return false;
}
// Botón "Ya pagué" de la lista: un toque y queda paga con fecha de hoy.
main.addEventListener('click', async e => {
  const b = e.target.closest('[data-ya-pague]');
  if (!b) return;
  b.disabled = true;
  try { if (await pagarFactura(D.facturas.find(f => f.id === b.dataset.yaPague), hoy()) !== false) return await pintar(); } catch (x) { fallo(x); }
  b.disabled = false;
});
function verFactura(f) {
  const g = D.gastos.find(x => x.id === f.id), cat = f.empresa.toLowerCase();
  const pagar = d => pagarFactura(f, d.pagado);
  const noPagada = async () => { if (g) await db.del('gastos', g.id); await db.upd('facturas', f.id, { pagada: false }); };
  const fechaPago = campo('pagado', 'Fecha de pago', `type="date" value="${hoy()}" required`);
  const nota = !f.pagada ? fechaPago + `<p class="sub">Al marcarla, se anota sola en Gastos, en ${esc(cat)}.</p>`
    : g ? `<p class="sub">Está en Gastos (${esc(g.categoria)}, ${dia(g.fecha)}). Si ponés que no está pagada, se saca de Gastos.</p>`
      : fechaPago;
  dialogo(f.empresa + ' · ' + plata(f.monto, f.moneda), `<p>${esc([PROP[f.propiedad], f.vence && 'vence ' + dia(f.vence)].filter(Boolean).join(' · '))}</p>` + nota,
    [...(!f.pagada ? [['Ya la pagué', pagar, 'si']] : [...(g ? [] : [['Anotar en Gastos', pagar, 'si']]), ['No está pagada', noPagada]]),
      ['Editar', () => { editarFactura(f); return false; }], borrar('facturas', f.id)]);
}

// ---------- Exportar: resumen del mes por casa, en un CSV que abre Excel ----------
function csvResumen(mes) {
  const celda = v => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // que Excel no tome un texto como fórmula
    return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const num = n => String(Math.round(Number(n) * 100) / 100).replace('.', ',');
  const filas = [['Resumen del mes', mes], []];
  for (const [clave, nombre] of [['casa', 'Casa'], ['san_luis', 'San Luis'], ['', 'Personal']]) {
    const g = D.gastos.filter(x => x.fecha.startsWith(mes) && (x.propiedad || '') === clave).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const f = D.facturas.filter(x => x.vence && x.vence.startsWith(mes) && (x.propiedad || '') === clave && x.estado !== 'descartada' && x.estado !== 'confirmar');
    if (!g.length && !f.length) continue;
    filas.push([nombre.toUpperCase()], []);
    if (g.length) {
      const por = {};
      for (const x of g) { const k = x.categoria + '|' + x.moneda; por[k] = (por[k] || 0) + Number(x.monto); }
      const tot = {};
      filas.push(['Gastos por categoría'], ['Categoría', 'Moneda', 'Total']);
      for (const [k, v] of Object.entries(por).sort((a, b) => b[1] - a[1])) { const [c, m] = k.split('|'); filas.push([c, m, num(v)]); tot[m] = (tot[m] || 0) + v; }
      for (const [m, v] of Object.entries(tot)) filas.push(['TOTAL GASTOS', m, num(v)]);
      filas.push([], ['Detalle de gastos'], ['Fecha', 'Categoría', 'Detalle', 'Moneda', 'Monto']);
      for (const x of g) filas.push([dia(x.fecha), x.categoria, x.detalle || '', x.moneda, num(x.monto)]);
      filas.push([]);
    }
    if (f.length) {
      filas.push(['Facturas que vencen este mes'], ['Empresa', 'Vence', 'Moneda', 'Monto', 'Estado']);
      for (const x of f.sort((a, b) => a.vence.localeCompare(b.vence))) filas.push([x.empresa, dia(x.vence), x.moneda, num(x.monto), x.pagada ? 'Pagada' : 'Pendiente']);
      filas.push([]);
    }
  }
  if (filas.length === 2) filas.push(['No hay gastos ni facturas en este mes.']);
  return '﻿' + filas.map(r => r.map(celda).join(';')).join('\r\n');
}
function exportarResumen() {
  const url = URL.createObjectURL(new Blob([csvResumen(mes)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'resumen-' + mes + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- Gastos que se repiten ----------
function formRepetido(r) {
  dialogo(r ? 'Editar gasto que se repite' : 'Gasto que se repite cada mes',
    MONTO + MONEDA + desplegable('categoria', 'Categoría', [...D.gastos, ...D.recurrentes].map(x => x.categoria), CATEGORIAS) + campo('detalle', 'Detalle') + CASAS_GASTO +
    campo('dia', 'Día del mes (1 a 28)', 'type="number" min="1" max="28" step="1" inputmode="numeric" required'),
    [[r ? 'Guardar cambios' : 'Guardar', f => {
      const dia = Number(f.dia), cat = elegido(f, 'categoria').toLowerCase();
      const datos = { categoria: cat, monto: f.monto, moneda: f.moneda, detalle: f.detalle || null, propiedad: f.propiedad || null, dia };
      if (r) return db.upd('recurrentes', r.id, datos);
      // Si el día de este mes ya pasó, arranca el mes que viene (no duplica lo que ya cargaste a mano).
      const mesHoy = hoy().slice(0, 7), pasó = mesHoy + '-' + String(dia).padStart(2, '0') <= hoy();
      return db.ins('recurrentes', { ...datos, ultimo: pasó ? mesHoy : mesAnterior(mesHoy) });
    }, 'si']]);
  if (r) poner({ monto: r.monto, moneda: r.moneda, categoria: r.categoria, detalle: r.detalle, propiedad: r.propiedad, dia: r.dia });
}
// ---------- Editar (mismos formularios, con lo que ya estaba cargado) ----------
function poner(valores) {
  for (const [k, v] of Object.entries(valores)) {
    dlg.querySelectorAll(`[name="${k}"]`).forEach(el => { if (el.type === 'radio') el.checked = el.value === v; else el.value = v ?? ''; });
  }
}
function editarGasto(g) {
  dialogo('Editar gasto', MONTO + MONEDA + desplegable('categoria', 'Categoría', D.gastos.map(x => x.categoria), CATEGORIAS) + campo('detalle', 'Detalle') + CASAS_GASTO + campo('fecha', 'Fecha', 'type="date" required'),
    [['Guardar cambios', f => db.upd('gastos', g.id, { fecha: f.fecha, monto: f.monto, moneda: f.moneda, categoria: elegido(f, 'categoria').toLowerCase(), detalle: f.detalle || null, propiedad: f.propiedad || null }), 'si']]);
  poner({ monto: g.monto, moneda: g.moneda, categoria: g.categoria, detalle: g.detalle, propiedad: g.propiedad, fecha: g.fecha });
}
function editarFactura(f0) {
  dialogo('Editar factura', desplegable('empresa', 'Empresa', D.facturas.map(x => x.empresa), EMPRESAS) + CASAS + MONTO + MONEDA + campo('vence', 'Vence', 'type="date"'),
    [['Guardar cambios', async f => {
      const empresa = elegido(f, 'empresa'), propiedad = f.propiedad || null;
      await db.upd('facturas', f0.id, { empresa, propiedad, monto: f.monto, moneda: f.moneda, vence: f.vence || null });
      // si ya se había pagado, su gasto se corrige igual
      if (D.gastos.some(g => g.id === f0.id)) await db.upd('gastos', f0.id, { monto: f.monto, moneda: f.moneda, propiedad, ...(empresa === f0.empresa ? {} : { categoria: empresa.toLowerCase() }) });
    }, 'si']]);
  poner({ empresa: f0.empresa, propiedad: f0.propiedad, monto: f0.monto, moneda: f0.moneda, vence: f0.vence });
}
function editarPrestamo(p, q) {
  const pagado = Number(p.monto) - saldo(p);
  dialogo('Editar préstamo · ' + q.nombre, MONTO + MONEDA + campo('fecha', 'Fecha', 'type="date" required') + campo('nota', 'Nota') + campo('recordar', 'Avisarme el', 'type="date"'),
    [['Guardar cambios', f => {
      if (Number(f.monto) < pagado) throw new Error('Ya se pagaron ' + plata(pagado, p.moneda) + ': el monto no puede ser menor.');
      return db.upd('prestamos', p.id, { monto: f.monto, moneda: f.moneda, fecha: f.fecha, nota: f.nota || null, recordar: f.recordar || null });
    }, 'si']]);
  poner({ monto: p.monto, moneda: p.moneda, fecha: p.fecha, nota: p.nota, recordar: p.recordar });
}

// ---------- Eventos ----------
// "Otra…" en un desplegable muestra el casillero para escribir la nueva opción.
// Comida nueva: al elegir de la tabla o cambiar la cantidad, las calorías se calculan solas.
dlg.addEventListener('input', e => { if (e.target.form?.dataset.calcular && ['comida', 'cant'].includes(e.target.name)) calcularKcal(); if (e.target.form?.dataset.fotoComida && e.target.closest('.plato-foto')) totalFoto(); });
dlg.addEventListener('change', e => {
  const n = e.target.dataset && e.target.dataset.otra;
  if (!n) return;
  const c = dlg.querySelector('[data-para="' + n + '"]');
  c.hidden = e.target.value !== '__otra';
  if (!c.hidden) c.querySelector('input').focus();
});
// La pantalla va en la dirección, así el gesto o botón de "atrás" también vuelve.
// Al entrar a Clima desde otra pantalla arranca siempre en «Hoy» (pedido del usuario); yendo y viniendo de un campo se respeta lo elegido
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#clima') && !tab.startsWith('clima')) { tiraPeriodo = periodoClima = 'hoy'; climaVista = 'lluvia'; } if (location.hash === '#ejercicios') musculoVisto = null; if (grabador) grabador.stop(); if (grabadorAca) grabadorAca.stop(); if (window.speechSynthesis) speechSynthesis.cancel(); if (!PRUEBA && !ses) return; verPersona = null; avisoDolar = ''; tab = deLaDireccion(); dlg.close(); window.scrollTo(0, 0); pintar().catch(fallo); });
$('#volver').onclick = () => { location.hash = ATRAS(tab); };
$('#mas').onclick = () => NUEVO[tab]();
const quedaEnAsistente = () => tab === 'agenda' || (tab === 'asistente' && charla.length > 0);
$('#irinicio').onclick = () => {
  if (tab === 'agenda') { location.hash = 'asistente'; return; }
  if (tab === 'asistente' && charla.length) { if (grabador) grabador.stop(); if (window.speechSynthesis) speechSynthesis.cancel(); charla = []; window.scrollTo(0, 0); return pintar().catch(fallo); }
  location.hash = 'inicio';
};
$('#salir').onclick = () => pantallaClave();
main.addEventListener('submit', e => { if (e.target.dataset.hablar) { e.preventDefault(); return anotarHablado(e.target.dataset.hablar, e.target.dicho.value); } if (e.target.id === 'decir') { e.preventDefault(); enviar(e.target.mensaje.value).catch(fallo); } });
main.addEventListener('click', e => { const mu = e.target.closest('.musculos label'); if (mu && mu.querySelector('input').value === musculoVisto) { e.preventDefault(); musculoVisto = null; rutinaError = ''; return pintarEjercicios(); }const av = e.target.closest('[data-avisos]'); if (av) return avisosMails(av.dataset.avisos, av); const ej = e.target.closest('[data-ejemplo]'); if (ej) return enviar(ej.dataset.ejemplo).catch(fallo); const es = e.target.closest('[data-escribir]'); if (es) { const i = main.querySelector('[name=mensaje]'); i.value = es.dataset.escribir; i.focus(); return; } if (e.target.closest('[data-nueva]')) { charla = []; return pintar().catch(fallo); } if (e.target.closest('#mic')) return microfono().catch(fallo); if (e.target.closest('#exportar')) return exportarResumen(); const ad = e.target.closest('#actualizar-dolar'); if (ad) { ad.disabled = true; ad.textContent = 'Actualizando…'; return traerHistoria(true); } const cm = e.target.closest('[data-comida]'); if (cm) return editarComida(D.comidas.find(c => c.id === cm.dataset.comida)); const al = e.target.closest('[data-alimento]'); if (al) return formAlimento(D.alimentos.find(a => a.id === al.dataset.alimento)); const dk = e.target.closest('[data-dia-kcal]'); if (dk) { diaKcal = dk.dataset.diaKcal; window.scrollTo(0, 0); return pintar().catch(fallo); } if (e.target.closest('#limite')) return cambiarLimite(); if (e.target.closest('#armar-rutina')) return pedirRutina(); if (e.target.closest('#gasto-mano')) return nuevoGasto(); const mc = e.target.closest('[data-mic]'); if (mc) return microfonoAca(mc.dataset.mic); if (e.target.closest('#nuevo-biblio')) return formBiblio(); if (e.target.closest('#hacer-biblio')) return hacerBiblioteca(); const bb = e.target.closest('[data-biblio]'); if (bb) return formBiblio(biblioteca().find(x => x.id === bb.dataset.biblio)); if (e.target.closest('#salud-datos')) return editarSalud(); if (e.target.closest('#cita-nueva')) return formSalud('citas'); const imp = e.target.closest('[data-imprimir]'); if (imp) return imprimir(imp.dataset.imprimir); const wsp = e.target.closest('[data-whatsapp]'); if (wsp) return mandarWhatsapp(wsp.dataset.whatsapp); const est = e.target.closest('[data-estudio]'); if (est) { estSel = est.dataset.estudio; location.hash = 'salud_estudio'; return; } const fs = e.target.closest('[data-salud]'); if (fs) return formSalud(fs.dataset.salud, itemsSalud(fs.dataset.salud).find(x => x.id === fs.dataset.idSalud)); const bk = e.target.closest('[data-borrar-control]'); if (bk) return borrarControl(bk.dataset.borrarControl).catch(fallo); const bc = e.target.closest('[data-borrar-comida]'); if (bc) return borrarComida(bc.dataset.borrarComida).catch(fallo); if (e.target.closest('[data-anular-comida]')) return anularComida().catch(fallo); const cop = e.target.closest('[data-copiar]'); if (cop) return copiarIphone(cop.dataset.copiar, cop); if (e.target.closest('#crear-clave')) return crearClaveIphone().catch(fallo); const gdb = e.target.closest('[data-gd]'); if (gdb) return verBarra(gdb); const bed = e.target.closest('[data-borrar-ejdia]'); if (bed) return borrarEjDia(bed.dataset.borrarEjdia).catch(fallo); const pg = e.target.closest('[data-pago]'); if (pg) return anotarPago(pg.dataset.pago); const cb = e.target.closest('[data-cat]'); if (cb) { catSel = cb.dataset.cat; location.hash = 'categoria'; return; } const f = e.target.closest('.fila'); if (f?.dataset.id) detalle(f.dataset.id); });
main.addEventListener('change', e => { if (e.target.id === 'foto' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; gastoDesdeFoto(f); } if (e.target.id === 'foto-comida' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; comidaDesdeFoto(f); } if (e.target.id === 'foto-medicamento' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; medicamentoDesdeFoto(f).catch(fallo); } if (e.target.classList.contains('foto-codigo') && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; alimentoDesdeCodigo(f).catch(fallo); } });
main.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.abre) abiertos[d.open ? 'add' : 'delete'](d.dataset.abre); if (d.classList?.contains('mes-est') && mesesAbiertos) mesesAbiertos[d.open ? 'add' : 'delete'](d.dataset.mes); }, true);
for (const tipo of ['pointerdown', 'pointermove']) main.addEventListener(tipo, e => { if (e.target.closest('#graf-dolar')) verDiaDolar(e); });
main.addEventListener('input', e => { if (e.target.id === 'q') { consulta = e.target.value; $('#resultados').innerHTML = resultadosBusqueda(); } if (e.target.id === 'qk') { consultaKcal = e.target.value; $('#res-kcal').innerHTML = resultadosKcal(); } });
main.addEventListener('change', e => {
  if (e.target.dataset.cita) return marcarCita(agendaDatos.eventos[e.target.dataset.cita], e.target.checked);
  if (e.target.dataset.mail && e.target.checked) return marcarMail(Number(e.target.dataset.mail));
  if (e.target.dataset.ej) {
    // la misma rutina otro día empieza de cero (lo tildado ayer ya quedó anotado en ayer)
    if (rutina.dia !== hoy()) { rutina.ejercicios.forEach(x => { x.hecho = false; }); rutina.dia = hoy(); }
    rutina.rid ||= Date.now().toString(36); rutina.minutos ||= elegidoEj.minutos;
    rutina.ejercicios[e.target.dataset.ej].hecho = e.target.checked; localStorage.setItem('rutina', JSON.stringify(rutina));
    const y = window.scrollY; pintarEjercicios(); window.scrollTo(0, y); registrarEjercicio(); return;
  }
  if (tab === 'ejercicios' && ['musculo', 'lugar', 'minutos'].includes(e.target.name)) { elegidoEj[e.target.name] = e.target.name === 'minutos' ? Number(e.target.value) : e.target.value; localStorage.setItem('ejercicio_elegido', JSON.stringify(elegidoEj)); if (e.target.name === 'musculo') { musculoVisto = e.target.value; rutinaError = ''; pintarEjercicios(); } return; }
  if (e.target.id === 'edad-ej') return guardarEdad(e.target.value).catch(fallo);
  if (e.target.id === 'dia-kcal' && e.target.value) { diaKcal = e.target.value; pintar().catch(fallo); }
  if (e.target.id === 'mes' && e.target.value) { mes = e.target.value; pintar().catch(fallo); }
  if (e.target.name === 'casa') { casa = e.target.value; pintar().catch(fallo); }
  if (e.target.name === 'agenda-tipo') { agendaTipo = e.target.value; pintarAgenda(); }
  if (e.target.name === 'rango') { rango = e.target.value; pintar().catch(fallo); }
});
// Con la sesión guardada, un corte de internet no tiene que sacar al usuario: solo si la sesión ya no sirve vuelve a pedir la clave.
const fallo = e => {
  if (PRUEBA || !ses) return alert(e.message);
  if (/sesión venció|\(40[13]\)/.test(e.message)) return pantallaClave(e.message);
  main.innerHTML = `<p class="alerta">${esc(e.message || 'No se pudo cargar.')}</p><p class="vacio">Revisá la conexión.</p><form class="entrar"><button type="button" id="reintentar">Reintentar</button></form>`;
  $('#reintentar').onclick = () => pintar().catch(fallo);
};

// El teléfono puede quedarse con la versión vieja: al abrir o volver a la app se fija si hay otra publicada y se recarga sola.
// Una sola vez por versión, y nunca con algo a medio escribir, cargar o grabar.
const VERSION = document.querySelector('script[src*="app.js"]').src.split('?v=')[1];
async function buscarVersion() {
  try {
    const r = await fetch(location.pathname, { cache: 'reload' });
    const nueva = r.ok && ((await r.text()).match(/app\.js\?v=(\d+)/) || [])[1];
    if (!nueva || nueva === VERSION || sessionStorage.getItem('recargada') === nueva) return;
    if (dlg.open || grabador || grabadorAca || esperando || rutinaPedida || Object.values(HABLADO).some(h => h.esperando) || charla.length || [...main.querySelectorAll('input[name=mensaje], .entrar input')].some(i => i.value)) return;
    sessionStorage.setItem('recargada', nueva);
    location.reload();
  } catch { /* sin internet: sigue con la que tiene */ }
}
buscarVersion();
// La hora de la portada avanza sola, y se pone al día al volver a la app
const ponerHora = () => { const e = document.getElementById('hora-ahora'), t = HORA_UY.format(new Date()); if (e && e.textContent !== t) e.textContent = t; };
setInterval(ponerHora, 1000);
document.addEventListener('visibilitychange', ponerHora);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') buscarVersion(); });
document.addEventListener('pointerdown', () => { if (ses) marcarUso(); });
document.addEventListener('visibilitychange', () => {
  if (PRUEBA || !ses) return;
  if (document.visibilityState === 'hidden') return marcarUso();
  vencida() ? pantallaClave() : pintar().catch(fallo); // al volver, muestra lo que se cargó por Telegram
});
setInterval(() => { if (tab === 'inicio' && D.ajustes && document.visibilityState === 'visible' && !dlg.open && (PRUEBA || (ses && !vencida()))) { buscarUrgentes(); traerMails(300_000); } }, 60_000);
// Con Clima abierto se actualiza solo: Open-Meteo y Yr cada una hora y Durazno Digital cada media (cada función sabe si ya le toca)
setInterval(() => {
  if (!tab.startsWith('clima') || !D.ajustes || document.visibilityState !== 'visible' || dlg.open || (!PRUEBA && (!ses || vencida()))) return;
  camposClima().forEach(traerPronostico);
  traerLluviaDiario();
  traerInumet();
}, 60_000);

if (PRUEBA) pintar();
else if (ses && !vencida()) pintar().catch(fallo);
else pantallaClave();
