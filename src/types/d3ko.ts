export type RolMiembro = 'INVITADO' | 'MIEMBRO';
export type RolStaff = 'PUERTA' | 'BARRA' | 'MESERO' | 'DJ' | 'CAJA' | 'ADMIN';
export type EstadoAcceso = 'PENDIENTE' | 'DENTRO' | 'SALIO';
export type EstadoOrden = 'PENDIENTE' | 'PREPARANDO' | 'LISTA' | 'ENTREGADA' | 'CANCELADA';
export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TERMINAL';

export interface EventoConfig {
  id: string;
  codigo: string;
  nombre: string;
  sede: string;
  fecha: string;
  aforoMaximo: number;
  maxInvitacionesPorMiembro: number;
  asistenciasParaMiembro: number;
  pedidosEnBarraActivos: boolean;
  metodosPagoValidados: MetodoPago[];
}

export interface Miembro {
  id: string;
  instagram: string;
  nombre: string;
  rol: RolMiembro;
  invitadoPor: string | null;
  asistenciasReales: number;
}

export interface Boleto {
  id: string;
  folio: string;
  qrToken: string;
  miembro: Miembro;
  estadoPago: 'PENDIENTE' | 'PAGADO' | 'CORTESIA';
  precioPagado: number;
  metodoPago: MetodoPago;
  estadoAcceso: EstadoAcceso;
  ultimaHora?: string;
}

export interface InsumoBarra {
  id: string;
  nombre: string;
  unidad: 'ml' | 'pz' | 'gr';
  stockActual: number;
  stockMinimo: number;
}

export interface RecetaItem {
  insumoId: string;
  nombre: string;
  cantidad: number;
  unidad: 'ml' | 'pz' | 'gr';
}

export interface ProductoMenu {
  id: string;
  nombre: string;
  categoria: string;
  precio: number;
  receta: RecetaItem[];
}

export interface Orden {
  id: string;
  tipoEntrega: 'MESA' | 'BARRA';
  mesaCodigo?: string;
  codigoRetiro?: string;
  expiraEnMin?: number;
  estado: EstadoOrden;
  items: { nombre: string; cantidad: number; precio: number }[];
  total: number;
  metodoPago: MetodoPago;
  cobradoPor: string;
  hora: string;
}

export interface PremioRuleta {
  id: string;
  titulo: string;
  tipo: 'DESCUENTO' | 'SHOT_GRATIS' | 'TRAGO_GRATIS' | 'OTRO';
  stock: number;
}
