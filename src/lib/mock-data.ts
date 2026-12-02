import type {
  Boleto,
  EventoConfig,
  InsumoBarra,
  Orden,
  PremioRuleta,
  ProductoMenu,
} from '@/types/d3ko';

export const EVENTO_ACTUAL: EventoConfig = {
  id: 'ev-0-absoluto',
  codigo: '0-ABSOLUTO',
  nombre: '0 ABSOLUTO // EDICIÓN PRIVADA',
  sede: 'Bravos Drinks · Tizayuca',
  fecha: '11 DIC 2026 · 21:00',
  aforoMaximo: 100,
  maxInvitacionesPorMiembro: 3,
  asistenciasParaMiembro: 2,
  pedidosEnBarraActivos: true,
  metodosPagoValidados: ['EFECTIVO', 'TRANSFERENCIA', 'TERMINAL'],
};

export const BOLETOS_DEMO: Boleto[] = [
  {
    id: 'b1',
    folio: 'D3KO-001',
    qrToken: 'QR-D3KO-001-OSKR',
    miembro: {
      id: 'm1',
      instagram: '@kokonegritoboi',
      nombre: 'Oscar Contreras',
      rol: 'MIEMBRO',
      invitadoPor: null,
      asistenciasReales: 5,
    },
    estadoPago: 'PAGADO',
    precioPagado: 150,
    metodoPago: 'TRANSFERENCIA',
    estadoAcceso: 'DENTRO',
    ultimaHora: '21:18',
  },
  {
    id: 'b2',
    folio: 'D3KO-014',
    qrToken: 'QR-D3KO-014-SHAR',
    miembro: {
      id: 'm2',
      instagram: '@sharon.fr',
      nombre: 'Sharon Franco',
      rol: 'MIEMBRO',
      invitadoPor: '@kokonegritoboi',
      asistenciasReales: 4,
    },
    estadoPago: 'PAGADO',
    precioPagado: 150,
    metodoPago: 'EFECTIVO',
    estadoAcceso: 'DENTRO',
    ultimaHora: '21:32',
  },
  {
    id: 'b3',
    folio: 'D3KO-027',
    qrToken: 'QR-D3KO-027-ALEX',
    miembro: {
      id: 'm3',
      instagram: '@alex.mora',
      nombre: 'Alex Mora',
      rol: 'INVITADO',
      invitadoPor: '@sharon.fr',
      asistenciasReales: 1,
    },
    estadoPago: 'PENDIENTE',
    precioPagado: 150,
    metodoPago: 'EFECTIVO',
    estadoAcceso: 'PENDIENTE',
  },
];

export const INSUMOS_DEMO: InsumoBarra[] = [
  { id: 'i1', nombre: 'Ron Blanco', unidad: 'ml', stockActual: 3200, stockMinimo: 1000 },
  { id: 'i2', nombre: 'Refresco de Cola', unidad: 'ml', stockActual: 4500, stockMinimo: 1500 },
  { id: 'i3', nombre: 'Limón', unidad: 'pz', stockActual: 28, stockMinimo: 15 },
  { id: 'i4', nombre: 'Vodka', unidad: 'ml', stockActual: 1800, stockMinimo: 900 },
  { id: 'i5', nombre: 'Jugo de Arándano', unidad: 'ml', stockActual: 950, stockMinimo: 1000 },
  { id: 'i6', nombre: 'Tequila Reposado', unidad: 'ml', stockActual: 2100, stockMinimo: 750 },
];

export const MENU_DEMO: ProductoMenu[] = [
  {
    id: 'p1',
    nombre: 'Cuba Libre D3KO',
    categoria: 'DRINKS',
    precio: 110,
    receta: [
      { insumoId: 'i1', nombre: 'Ron Blanco', cantidad: 60, unidad: 'ml' },
      { insumoId: 'i2', nombre: 'Refresco de Cola', cantidad: 180, unidad: 'ml' },
      { insumoId: 'i3', nombre: 'Limón', cantidad: 1, unidad: 'pz' },
    ],
  },
  {
    id: 'p2',
    nombre: 'Cosmo Nocturno',
    categoria: 'DRINKS',
    precio: 120,
    receta: [
      { insumoId: 'i4', nombre: 'Vodka', cantidad: 60, unidad: 'ml' },
      { insumoId: 'i5', nombre: 'Jugo de Arándano', cantidad: 150, unidad: 'ml' },
      { insumoId: 'i3', nombre: 'Limón', cantidad: 1, unidad: 'pz' },
    ],
  },
  {
    id: 'p3',
    nombre: 'Shot Tequila',
    categoria: 'SHOTS',
    precio: 75,
    receta: [
      { insumoId: 'i6', nombre: 'Tequila Reposado', cantidad: 45, unidad: 'ml' },
      { insumoId: 'i3', nombre: 'Limón', cantidad: 1, unidad: 'pz' },
    ],
  },
];

export const ORDENES_DEMO: Orden[] = [
  {
    id: 'ord-101',
    tipoEntrega: 'MESA',
    mesaCodigo: 'M-04',
    estado: 'PREPARANDO',
    items: [{ nombre: 'Cuba Libre D3KO', cantidad: 2, precio: 110 }],
    total: 220,
    metodoPago: 'EFECTIVO',
    cobradoPor: 'Uriel (Mesero)',
    hora: '22:05',
  },
  {
    id: 'ord-102',
    tipoEntrega: 'BARRA',
    codigoRetiro: 'BAR-8492',
    expiraEnMin: 12,
    estado: 'LISTA',
    items: [{ nombre: 'Cosmo Nocturno', cantidad: 1, precio: 120 }],
    total: 120,
    metodoPago: 'TRANSFERENCIA',
    cobradoPor: 'Axel (Barra)',
    hora: '22:11',
  },
];

export const PREMIOS_RULETA_DEMO: PremioRuleta[] = [
  { id: 'pr1', titulo: 'Shot Gratis en Barra', tipo: 'SHOT_GRATIS', stock: 15 },
  { id: 'pr2', titulo: '20% OFF en tu próximo trago', tipo: 'DESCUENTO', stock: 20 },
  { id: 'pr3', titulo: 'Cuba Libre Cortesía', tipo: 'TRAGO_GRATIS', stock: 5 },
  { id: 'pr4', titulo: '2x1 en Shots hasta las 00:00', tipo: 'DESCUENTO', stock: 10 },
];

export const REPARTO_STAFF_DEMO = [
  { nombre: 'Oscar (Dirección)', cobrado: 1250, porcentaje: 20 },
  { nombre: 'Sharon (Puerta)', cobrado: 2400, porcentaje: 20 },
  { nombre: 'Uriel (Mesas)', cobrado: 1840, porcentaje: 20 },
  { nombre: 'Axel (Barra)', cobrado: 2160, porcentaje: 20 },
  { nombre: 'Ochoa (Sede/DJ)', cobrado: 950, porcentaje: 20 },
];
