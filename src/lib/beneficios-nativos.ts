export type TipoBeneficioNativo =
  | 'SIN_FILA'
  | 'DESCUENTO'
  | 'TRAGO_GRATIS'
  | 'SHOT_GRATIS'
  | 'TICKET_EXTRA'
  | 'OTRO';

export interface BenefitMeta {
  tipo: TipoBeneficioNativo;
  shortLabel: string;
  badge: string;
  icon: string;
  accent: string;
  sliceBg: [string, string];
  appliesToOrder: boolean;
  actionLabel: string;
  description: string;
}

export const BANCO_BENEFICIOS_NATIVOS: Record<TipoBeneficioNativo, BenefitMeta> = {
  SIN_FILA: {
    tipo: 'SIN_FILA',
    shortLabel: 'SIN FILA',
    badge: '⚡ SIN FILA · VIP',
    icon: '⚡',
    accent: '#C9F72D',
    sliceBg: ['#1B3B0A', '#0D2106'],
    appliesToOrder: true,
    actionLabel: 'Pedir sin fila ahora',
    description: 'Tu pedido salta al #1 de la fila en barra automáticamente.',
  },
  DESCUENTO: {
    tipo: 'DESCUENTO',
    shortLabel: 'DESCUENTO',
    badge: '% DESCUENTO',
    icon: '%',
    accent: '#6ABD45',
    sliceBg: ['#0B2E17', '#05190C'],
    appliesToOrder: true,
    actionLabel: 'Usar descuento en Pedir',
    description: 'Se descuenta automáticamente del total al enviar tu pedido.',
  },
  TRAGO_GRATIS: {
    tipo: 'TRAGO_GRATIS',
    shortLabel: 'TRAGO GRATIS',
    badge: '🍸 TRAGO GRATIS',
    icon: '🍸',
    accent: '#BD9945',
    sliceBg: ['#2E240B', '#171205'],
    appliesToOrder: true,
    actionLabel: 'Canjear trago en Pedir',
    description: 'Descuenta 1 bebida completa automáticamente en tu pedido.',
  },
  SHOT_GRATIS: {
    tipo: 'SHOT_GRATIS',
    shortLabel: 'SHOT GRATIS',
    badge: '🥃 SHOT GRATIS',
    icon: '🥃',
    accent: '#38BDF8',
    sliceBg: ['#0A2536', '#05141F'],
    appliesToOrder: true,
    actionLabel: 'Canjear shot en Pedir',
    description: 'Descuenta 1 shot o bebida de menor precio en tu pedido.',
  },
  TICKET_EXTRA: {
    tipo: 'TICKET_EXTRA',
    shortLabel: '+1 TICKET',
    badge: '🎟️ +1 TICKET',
    icon: '🎟️',
    accent: '#F472B6',
    sliceBg: ['#2E0D22', '#170611'],
    appliesToOrder: false,
    actionLabel: 'Giro extra acreditado',
    description: 'Suma un giro adicional en tu cuenta EKO.',
  },
  OTRO: {
    tipo: 'OTRO',
    shortLabel: 'BENEFICIO',
    badge: '🎁 BENEFICIO LOCAL',
    icon: '🎁',
    accent: '#A78BFA',
    sliceBg: ['#1D1233', '#0F091C'],
    appliesToOrder: false,
    actionLabel: 'Mostrar código en barra',
    description: 'Beneficio especial del local canjeable con tu código.',
  },
};

export function inferBenefitType(tipo?: string | null, titulo?: string | null): TipoBeneficioNativo {
  const t = (tipo || '').toUpperCase();
  const title = (titulo || '').toLowerCase();
  if (t === 'SIN_FILA' || title.includes('sin fila') || title.includes('acceso rápido')) {
    return 'SIN_FILA';
  }
  if (t === 'DESCUENTO' || title.includes('%') || title.includes('off') || title.includes('descuento')) {
    return 'DESCUENTO';
  }
  if (t === 'TRAGO_GRATIS' || title.includes('drink') || title.includes('trago') || title.includes('bebida gratis')) {
    return 'TRAGO_GRATIS';
  }
  if (t === 'SHOT_GRATIS' || title.includes('shot')) {
    return 'SHOT_GRATIS';
  }
  if (t === 'TICKET_EXTRA' || title.includes('ticket')) {
    return 'TICKET_EXTRA';
  }
  return 'OTRO';
}

export function getBenefitMeta(tipo?: string | null, titulo?: string | null): BenefitMeta {
  return BANCO_BENEFICIOS_NATIVOS[inferBenefitType(tipo, titulo)];
}

export function extractDiscountPct(titulo?: string | null, valorBeneficio?: number | null): number {
  if (typeof valorBeneficio === 'number' && valorBeneficio > 0) {
    return Math.min(100, Math.round(valorBeneficio));
  }
  const m = (titulo || '').match(/(\d+)\s*%/);
  if (m) return Math.min(100, parseInt(m[1], 10));
  return 15;
}
