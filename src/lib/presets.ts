import type { AccountGroup, Category, Currency } from '@/types/finance';

export interface AccountPreset {
  name: string;
  institution: string;
  group: AccountGroup;
  currency: Currency;
  color: string;
  icon: string;
  logoId?: string;
}

export const ACCOUNT_PRESETS: AccountPreset[] = [
  // Nacionales (23 bancos activos en Venezuela)
  { name: 'Banesco', institution: 'Banesco', group: 'national', currency: 'VES', color: '#007A33', icon: 'Landmark', logoId: 'banesco' },
  { name: 'Banco de Venezuela', institution: 'BDV', group: 'national', currency: 'VES', color: '#CC0033', icon: 'Landmark', logoId: 'bdv' },
  { name: 'Mercantil', institution: 'Mercantil', group: 'national', currency: 'VES', color: '#004B87', icon: 'Landmark', logoId: 'mercantil' },
  { name: 'BBVA Provincial', institution: 'Provincial', group: 'national', currency: 'VES', color: '#004481', icon: 'Landmark', logoId: 'provincial' },
  { name: 'BNC', institution: 'Banco Nacional de Crédito', group: 'national', currency: 'VES', color: '#0B2D6C', icon: 'Landmark', logoId: 'bnc' },
  { name: 'Bancamiga', institution: 'Bancamiga', group: 'national', currency: 'VES', color: '#0077C8', icon: 'Landmark', logoId: 'bancamiga' },
  { name: 'Banco Exterior', institution: 'Exterior', group: 'national', currency: 'VES', color: '#003876', icon: 'Landmark', logoId: 'exterior' },
  { name: 'Venezolano de Crédito', institution: 'BVC', group: 'national', currency: 'VES', color: '#003B71', icon: 'Landmark', logoId: 'bvc' },
  { name: 'Bancaribe', institution: 'Bancaribe', group: 'national', currency: 'VES', color: '#008B8B', icon: 'Landmark', logoId: 'bancaribe' },
  { name: 'Banco Plaza', institution: 'Plaza', group: 'national', currency: 'VES', color: '#006837', icon: 'Landmark', logoId: 'plaza' },
  { name: 'BFC', institution: 'Banco Fondo Común', group: 'national', currency: 'VES', color: '#003DA5', icon: 'Landmark', logoId: 'bfc' },
  { name: 'Banco del Tesoro', institution: 'Tesoro', group: 'national', currency: 'VES', color: '#C8102E', icon: 'Landmark', logoId: 'tesoro' },
  { name: 'Banco Caroní', institution: 'Caroní', group: 'national', currency: 'VES', color: '#00563F', icon: 'Landmark', logoId: 'caroni' },
  { name: 'Banco Sofitasa', institution: 'Sofitasa', group: 'national', currency: 'VES', color: '#003087', icon: 'Landmark', logoId: 'sofitasa' },
  { name: 'Banco Activo', institution: 'Activo', group: 'national', currency: 'VES', color: '#0093D0', icon: 'Landmark', logoId: 'activo' },
  { name: '100% Banco', institution: '100% Banco', group: 'national', currency: 'VES', color: '#00A859', icon: 'Landmark', logoId: '100banco' },
  { name: 'Banplus', institution: 'Banplus', group: 'national', currency: 'VES', color: '#002F6C', icon: 'Landmark', logoId: 'banplus' },
  { name: 'Bancrecer', institution: 'Bancrecer', group: 'national', currency: 'VES', color: '#00704A', icon: 'Landmark', logoId: 'bancrecer' },
  { name: 'Bangente', institution: 'Bangente', group: 'national', currency: 'VES', color: '#FF6600', icon: 'Landmark', logoId: 'bangente' },
  { name: 'R4 (Mi Banco)', institution: 'R4 Banco Microfinanciero', group: 'national', currency: 'VES', color: '#6A1B9A', icon: 'Landmark', logoId: 'mibanco' },
  { name: 'DelSur', institution: 'DelSur', group: 'national', currency: 'VES', color: '#005EB8', icon: 'Landmark', logoId: 'delsur' },
  { name: 'BDT (Bicentenario)', institution: 'BDT', group: 'national', currency: 'VES', color: '#B71C1C', icon: 'Landmark', logoId: 'bdt' },
  { name: 'N58 Banco Digital', institution: 'N58', group: 'national', currency: 'VES', color: '#00A67E', icon: 'Smartphone', logoId: 'n58' },

  // Internacionales, Billeteras y Cripto (24 plataformas)
  { name: 'Zelle', institution: 'Zelle', group: 'international', currency: 'USD', color: '#6D1ED4', icon: 'Globe', logoId: 'zelle' },
  { name: 'Binance', institution: 'Binance', group: 'crypto', currency: 'USDT', color: '#F0B90B', icon: 'Coins', logoId: 'binance' },
  { name: 'Zinli', institution: 'Zinli', group: 'international', currency: 'USD', color: '#5E2CA5', icon: 'CreditCard', logoId: 'zinli' },
  { name: 'Wally', institution: 'Wally Tech', group: 'international', currency: 'USD', color: '#EC4899', icon: 'CreditCard', logoId: 'wally' },
  { name: 'PayPal', institution: 'PayPal', group: 'international', currency: 'USD', color: '#003087', icon: 'Globe', logoId: 'paypal' },
  { name: 'Facebank', institution: 'Facebank', group: 'international', currency: 'USD', color: '#1D4ED8', icon: 'Building2', logoId: 'facebank' },
  { name: 'Banesco Panamá', institution: 'Banesco Panamá', group: 'international', currency: 'USD', color: '#007A33', icon: 'Building2', logoId: 'banescopa' },
  { name: 'Mercantil Panamá', institution: 'Mercantil Panamá', group: 'international', currency: 'USD', color: '#004B87', icon: 'Building2', logoId: 'mercantilpa' },
  { name: 'Mony', institution: 'Mony (Mercantil)', group: 'international', currency: 'USD', color: '#00A0DF', icon: 'CreditCard', logoId: 'mony' },
  { name: 'El Dorado', institution: 'El Dorado', group: 'crypto', currency: 'USDT', color: '#00C896', icon: 'Coins', logoId: 'eldorado' },
  { name: 'Bybit', institution: 'Bybit', group: 'crypto', currency: 'USDT', color: '#17181E', icon: 'Coins', logoId: 'bybit' },
  { name: 'Kontigo', institution: 'Kontigo', group: 'international', currency: 'USD', color: '#0EA5E9', icon: 'Globe', logoId: 'kontigo' },
  { name: 'AirTM', institution: 'AirTM', group: 'crypto', currency: 'USDT', color: '#0070F3', icon: 'Globe', logoId: 'airtm' },
  { name: 'Wise', institution: 'Wise', group: 'international', currency: 'USD', color: '#163300', icon: 'Globe', logoId: 'wise' },
  { name: 'Payoneer', institution: 'Payoneer', group: 'international', currency: 'USD', color: '#FF4800', icon: 'CreditCard', logoId: 'payoneer' },
  { name: 'Bank of America', institution: 'BofA', group: 'international', currency: 'USD', color: '#E31837', icon: 'Building2', logoId: 'bofa' },
  { name: 'Wells Fargo', institution: 'Wells Fargo', group: 'international', currency: 'USD', color: '#D71E28', icon: 'Building2', logoId: 'wellsfargo' },
  { name: 'Chase', institution: 'Chase', group: 'international', currency: 'USD', color: '#117ACA', icon: 'Building2', logoId: 'chase' },
  { name: 'Banesco USA', institution: 'Banesco USA', group: 'international', currency: 'USD', color: '#007A33', icon: 'Building2', logoId: 'banescousa' },
  { name: 'Uphold', institution: 'Uphold', group: 'crypto', currency: 'USDT', color: '#49CC68', icon: 'Coins', logoId: 'uphold' },
  { name: 'Meru', institution: 'Meru', group: 'international', currency: 'USD', color: '#111827', icon: 'Wallet', logoId: 'meru' },
  { name: 'Revolut', institution: 'Revolut', group: 'international', currency: 'EUR', color: '#0075EB', icon: 'CreditCard', logoId: 'revolut' },
  { name: 'OKX', institution: 'OKX', group: 'crypto', currency: 'USDT', color: '#111111', icon: 'Coins', logoId: 'okx' },
  { name: 'Trust Wallet', institution: 'Trust Wallet', group: 'crypto', currency: 'USDT', color: '#3375BB', icon: 'Wallet', logoId: 'trustwallet' },
];

export const ACCOUNT_GROUP_LABELS: Record<AccountGroup, string> = {
  national: 'Bancos Nacionales',
  international: 'Cuentas Internacionales',
  crypto: 'Cripto & Wallets',
  cash: 'Efectivo',
};

export const CURRENCY_META: Record<
  Currency,
  { label: string; symbol: string; badgeClass: string; textClass: string }
> = {
  VES: {
    label: 'Bolívares',
    symbol: 'Bs.',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/20',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  USD: {
    label: 'Dólares',
    symbol: '$',
    badgeClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  USDT: {
    label: 'USDT',
    symbol: 'USDT',
    badgeClass: 'bg-teal-500/12 text-teal-600 dark:text-teal-400 border-teal-500/20',
    textClass: 'text-teal-600 dark:text-teal-400',
  },
  EUR: {
    label: 'Euros',
    symbol: '€',
    badgeClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/20',
    textClass: 'text-violet-600 dark:text-violet-400',
  },
};

export const ACCOUNT_COLORS = [
  '#10B981',
  '#007A33',
  '#004B87',
  '#6D1ED4',
  '#F59E0B',
  '#0D9488',
  '#B91C1C',
  '#0284C7',
  '#EC4899',
  '#7C3AED',
];

export function getDefaultCategories(nowIso: string): Category[] {
  return [
    // ================= EGRESOS (Padres + Subcategorías) =================
    // Alimentación
    { id: 'cat-exp-grp-alimentacion', name: 'Alimentación', type: 'expense', emoji: 'Utensils', color: '#F97316', createdAt: nowIso },
    { id: 'cat-exp-mercado', name: 'Mercado', type: 'expense', emoji: 'ShoppingCart', color: '#F97316', parentId: 'cat-exp-grp-alimentacion', createdAt: nowIso },
    { id: 'cat-exp-delivery', name: 'Delivery', type: 'expense', emoji: 'Bike', color: '#F97316', parentId: 'cat-exp-grp-alimentacion', createdAt: nowIso },
    { id: 'cat-exp-comer-fuera', name: 'Comer fuera', type: 'expense', emoji: 'Utensils', color: '#F97316', parentId: 'cat-exp-grp-alimentacion', createdAt: nowIso },
    { id: 'cat-exp-cafe', name: 'Café y Bebidas', type: 'expense', emoji: 'Coffee', color: '#F97316', parentId: 'cat-exp-grp-alimentacion', createdAt: nowIso },
    { id: 'cat-exp-snacks', name: 'Snacks', type: 'expense', emoji: 'Cookie', color: '#F97316', parentId: 'cat-exp-grp-alimentacion', createdAt: nowIso },

    // Transporte
    { id: 'cat-exp-grp-transporte', name: 'Transporte', type: 'expense', emoji: 'Car', color: '#8B5CF6', createdAt: nowIso },
    { id: 'cat-exp-transporte', name: 'Gasolina', type: 'expense', emoji: 'Fuel', color: '#8B5CF6', parentId: 'cat-exp-grp-transporte', createdAt: nowIso },
    { id: 'cat-exp-estacionamiento', name: 'Estacionamiento', type: 'expense', emoji: 'SquareParking', color: '#8B5CF6', parentId: 'cat-exp-grp-transporte', createdAt: nowIso },
    { id: 'cat-exp-transporte-publico', name: 'Transporte público', type: 'expense', emoji: 'Bus', color: '#8B5CF6', parentId: 'cat-exp-grp-transporte', createdAt: nowIso },
    { id: 'cat-exp-mantenimiento', name: 'Mantenimiento vehículo', type: 'expense', emoji: 'Wrench', color: '#8B5CF6', parentId: 'cat-exp-grp-transporte', createdAt: nowIso },
    { id: 'cat-exp-taxis', name: 'Taxis', type: 'expense', emoji: 'Car', color: '#8B5CF6', parentId: 'cat-exp-grp-transporte', createdAt: nowIso },

    // Vivienda y Servicios
    { id: 'cat-exp-grp-vivienda', name: 'Vivienda y Servicios', type: 'expense', emoji: 'Home', color: '#06B6D4', createdAt: nowIso },
    { id: 'cat-exp-vivienda', name: 'Alquiler / Condominio', type: 'expense', emoji: 'Building2', color: '#06B6D4', parentId: 'cat-exp-grp-vivienda', createdAt: nowIso },
    { id: 'cat-exp-servicios', name: 'Internet y Telefonía', type: 'expense', emoji: 'Wifi', color: '#06B6D4', parentId: 'cat-exp-grp-vivienda', createdAt: nowIso },
    { id: 'cat-exp-electricidad', name: 'Electricidad y Agua', type: 'expense', emoji: 'Lightbulb', color: '#06B6D4', parentId: 'cat-exp-grp-vivienda', createdAt: nowIso },
    { id: 'cat-exp-gas', name: 'Gas', type: 'expense', emoji: 'Flame', color: '#06B6D4', parentId: 'cat-exp-grp-vivienda', createdAt: nowIso },

    // Salud y Bienestar
    { id: 'cat-exp-grp-salud', name: 'Salud y Bienestar', type: 'expense', emoji: 'Heart', color: '#EF4444', createdAt: nowIso },
    { id: 'cat-exp-salud', name: 'Farmacia', type: 'expense', emoji: 'Pill', color: '#EF4444', parentId: 'cat-exp-grp-salud', createdAt: nowIso },
    { id: 'cat-exp-consultas', name: 'Consultas médicas', type: 'expense', emoji: 'Stethoscope', color: '#EF4444', parentId: 'cat-exp-grp-salud', createdAt: nowIso },
    { id: 'cat-exp-gimnasio', name: 'Gimnasio / Deporte', type: 'expense', emoji: 'Dumbbell', color: '#EF4444', parentId: 'cat-exp-grp-salud', createdAt: nowIso },
    { id: 'cat-exp-cuidado', name: 'Cuidado personal', type: 'expense', emoji: 'Sparkles', color: '#EF4444', parentId: 'cat-exp-grp-salud', createdAt: nowIso },

    // Compras y Estilo
    { id: 'cat-exp-grp-compras', name: 'Compras y Estilo', type: 'expense', emoji: 'ShoppingBag', color: '#EC4899', createdAt: nowIso },
    { id: 'cat-exp-compras', name: 'Ropa y Calzado', type: 'expense', emoji: 'Shirt', color: '#EC4899', parentId: 'cat-exp-grp-compras', createdAt: nowIso },
    { id: 'cat-exp-tecnologia', name: 'Tecnología', type: 'expense', emoji: 'Smartphone', color: '#EC4899', parentId: 'cat-exp-grp-compras', createdAt: nowIso },
    { id: 'cat-exp-hogar', name: 'Hogar', type: 'expense', emoji: 'Sofa', color: '#EC4899', parentId: 'cat-exp-grp-compras', createdAt: nowIso },
    { id: 'cat-exp-regalos', name: 'Regalos', type: 'expense', emoji: 'Gift', color: '#EC4899', parentId: 'cat-exp-grp-compras', createdAt: nowIso },

    // Entretenimiento y Educación
    { id: 'cat-exp-grp-ocio', name: 'Entretenimiento y Educación', type: 'expense', emoji: 'Film', color: '#F59E0B', createdAt: nowIso },
    { id: 'cat-exp-ocio', name: 'Salidas y Cine', type: 'expense', emoji: 'Ticket', color: '#F59E0B', parentId: 'cat-exp-grp-ocio', createdAt: nowIso },
    { id: 'cat-exp-suscripciones', name: 'Suscripciones', type: 'expense', emoji: 'Tv', color: '#F59E0B', parentId: 'cat-exp-grp-ocio', createdAt: nowIso },
    { id: 'cat-exp-educacion', name: 'Educación', type: 'expense', emoji: 'BookOpen', color: '#F59E0B', parentId: 'cat-exp-grp-ocio', createdAt: nowIso },
    { id: 'cat-exp-viajes', name: 'Viajes', type: 'expense', emoji: 'Plane', color: '#F59E0B', parentId: 'cat-exp-grp-ocio', createdAt: nowIso },

    // Otros Gastos
    { id: 'cat-exp-otros', name: 'Otros Gastos', type: 'expense', emoji: 'Receipt', color: '#64748B', createdAt: nowIso },
    { id: 'cat-exp-comisiones', name: 'Comisiones', type: 'expense', emoji: 'Landmark', color: '#64748B', parentId: 'cat-exp-otros', createdAt: nowIso },
    { id: 'cat-exp-imprevistos', name: 'Imprevistos', type: 'expense', emoji: 'Zap', color: '#64748B', parentId: 'cat-exp-otros', createdAt: nowIso },

    // ================= INGRESOS (Padres + Subcategorías) =================
    // Trabajo
    { id: 'cat-inc-grp-trabajo', name: 'Trabajo', type: 'income', emoji: 'Briefcase', color: '#10B981', createdAt: nowIso },
    { id: 'cat-inc-salario', name: 'Salario', type: 'income', emoji: 'Banknote', color: '#10B981', parentId: 'cat-inc-grp-trabajo', createdAt: nowIso },
    { id: 'cat-inc-bonos', name: 'Bonos', type: 'income', emoji: 'Award', color: '#10B981', parentId: 'cat-inc-grp-trabajo', createdAt: nowIso },
    { id: 'cat-inc-comisiones', name: 'Comisiones', type: 'income', emoji: 'BarChart3', color: '#10B981', parentId: 'cat-inc-grp-trabajo', createdAt: nowIso },

    // Independiente
    { id: 'cat-inc-grp-independiente', name: 'Independiente', type: 'income', emoji: 'Rocket', color: '#6366F1', createdAt: nowIso },
    { id: 'cat-inc-ventas', name: 'Freelance', type: 'income', emoji: 'Laptop', color: '#6366F1', parentId: 'cat-inc-grp-independiente', createdAt: nowIso },
    { id: 'cat-inc-ventas-comercio', name: 'Ventas', type: 'income', emoji: 'ShoppingBag', color: '#6366F1', parentId: 'cat-inc-grp-independiente', createdAt: nowIso },
    { id: 'cat-inc-negocio', name: 'Negocio propio', type: 'income', emoji: 'Store', color: '#6366F1', parentId: 'cat-inc-grp-independiente', createdAt: nowIso },

    // Otros Ingresos
    { id: 'cat-inc-otros', name: 'Otros Ingresos', type: 'income', emoji: 'Sparkles', color: '#14B8A6', createdAt: nowIso },
    { id: 'cat-inc-remesas', name: 'Remesas', type: 'income', emoji: 'Send', color: '#14B8A6', parentId: 'cat-inc-otros', createdAt: nowIso },
    { id: 'cat-inc-inversiones', name: 'Inversiones', type: 'income', emoji: 'TrendingUp', color: '#14B8A6', parentId: 'cat-inc-otros', createdAt: nowIso },
    { id: 'cat-inc-reembolsos', name: 'Reembolsos', type: 'income', emoji: 'RotateCcw', color: '#14B8A6', parentId: 'cat-inc-otros', createdAt: nowIso },
    { id: 'cat-inc-regalos', name: 'Regalos', type: 'income', emoji: 'Gift', color: '#14B8A6', parentId: 'cat-inc-otros', createdAt: nowIso },
  ];
}
