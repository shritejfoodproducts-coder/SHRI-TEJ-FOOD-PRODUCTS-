import {
  INITIAL_BAG_STOCK,
  INITIAL_CUSTOMERS,
  INITIAL_EXPENSES,
  INITIAL_ORDERS,
  INITIAL_PRODUCTION,
  INITIAL_PRODUCTS,
  INITIAL_RAW_STOCK,
  INITIAL_SETTINGS,
  INITIAL_STAFF,
} from '../src/data/initialData.ts';
import type {
  BagSize,
  BagStockItem,
  CompanySettings,
  Customer,
  ExpenseRecord,
  Order,
  ProductionBatch,
  ProductMaster,
  RawMaterialStock,
  UserProfile,
} from '../src/types/erp.ts';
import type { SyncableErpState } from './erpSyncTypes.ts';

const CURRENT_ERP_VERSION = '2.6.0';
const BAG_SIZES: BagSize[] = [5, 10, 25, 50];

function pickDefined<T extends object>(defaults: T, incoming?: Partial<T> | null): T {
  const result = { ...defaults };
  if (!incoming || typeof incoming !== 'object') return result;
  for (const key of Object.keys(incoming) as Array<keyof T>) {
    const val = incoming[key];
    if (val !== undefined && val !== null) {
      result[key] = val as T[keyof T];
    }
  }
  return result;
}

export function buildDefaultErpState(): SyncableErpState {
  return {
    version: CURRENT_ERP_VERSION,
    timestamp: new Date().toISOString(),
    settings: { ...INITIAL_SETTINGS },
    products: INITIAL_PRODUCTS.map((p) => ({
      ...p,
      rates: { ...p.rates },
      costRates: { ...p.costRates },
    })),
    rawStock: {
      ...INITIAL_RAW_STOCK,
      emptyBags: { ...INITIAL_RAW_STOCK.emptyBags },
    },
    bagStock: INITIAL_BAG_STOCK.map((b) => ({ ...b })),
    customers: INITIAL_CUSTOMERS.map((c) => ({ ...c })),
    orders: INITIAL_ORDERS.map((o) => ({ ...o, items: o.items.map((i) => ({ ...i })) })),
    production: INITIAL_PRODUCTION.map((p) => ({
      ...p,
      packedBags: { ...p.packedBags },
    })),
    expenses: INITIAL_EXPENSES.map((e) => ({ ...e })),
    staff: INITIAL_STAFF.map((s) => ({ ...s })),
  };
}

export function migrateSettings(raw?: Partial<CompanySettings> | null): CompanySettings {
  return pickDefined(INITIAL_SETTINGS, raw);
}

export function migrateRawStock(raw?: Partial<RawMaterialStock> | null): RawMaterialStock {
  const merged = pickDefined(INITIAL_RAW_STOCK, raw);
  return {
    ...merged,
    emptyBags: pickDefined(INITIAL_RAW_STOCK.emptyBags, raw?.emptyBags),
  };
}

export function migrateProducts(rawProducts?: ProductMaster[] | null): ProductMaster[] {
  if (!Array.isArray(rawProducts) || rawProducts.length === 0) {
    return INITIAL_PRODUCTS.map((p) => ({
      ...p,
      rates: { ...p.rates },
      costRates: { ...p.costRates },
    }));
  }

  return rawProducts.map((p) => {
    const r5 = Number(p.rates?.[5]) || 0;
    const r10 = Number(p.rates?.[10]) || 0;
    const r25 = Number(p.rates?.[25]) || 0;
    const r50 = Number(p.rates?.[50]) || 0;
    return {
      id: p.id,
      nameHindi: p.nameHindi || p.nameEn || 'आटा आइटम',
      nameEn: p.nameEn || p.nameHindi || 'Atta Item',
      brand: p.brand || 'Tejstha',
      hsnCode: p.hsnCode || '1101',
      description: p.description || '',
      rates: {
        5: r5,
        10: r10,
        25: r25,
        50: r50,
      },
      costRates: {
        5: Number(p.costRates?.[5]) || Math.round(r5 * 0.8),
        10: Number(p.costRates?.[10]) || Math.round(r10 * 0.8),
        25: Number(p.costRates?.[25]) || Math.round(r25 * 0.8),
        50: Number(p.costRates?.[50]) || Math.round(r50 * 0.8),
      },
    };
  });
}

export function ensureBagStockForProducts(
  products: ProductMaster[],
  rawBagStock?: BagStockItem[] | null
): BagStockItem[] {
  const existing = Array.isArray(rawBagStock) ? rawBagStock.map((b) => ({ ...b })) : [];
  const next = [...existing];
  for (const prod of products) {
    for (const size of BAG_SIZES) {
      if (!next.some((b) => b.productId === prod.id && Number(b.bagSize) === size)) {
        const defaultItem = INITIAL_BAG_STOCK.find(
          (d) => d.productId === prod.id && d.bagSize === size
        );
        next.push(
          defaultItem
            ? { ...defaultItem }
            : {
                productId: prod.id,
                bagSize: size,
                packedCount: 0,
                reservedCount: 0,
                minThreshold: 10,
              }
        );
      }
    }
  }
  return next;
}

export function migrateErpState(raw?: Partial<SyncableErpState> | null): SyncableErpState {
  if (!raw || typeof raw !== 'object') {
    return buildDefaultErpState();
  }

  const products = migrateProducts(raw.products);
  const bagStock = ensureBagStockForProducts(
    products,
    Array.isArray(raw.bagStock) && raw.bagStock.length > 0 ? raw.bagStock : INITIAL_BAG_STOCK
  );

  return {
    version: CURRENT_ERP_VERSION,
    timestamp: raw.timestamp || new Date().toISOString(),
    settings: migrateSettings(raw.settings),
    products,
    rawStock: migrateRawStock(raw.rawStock),
    bagStock,
    customers: Array.isArray(raw.customers) ? raw.customers : INITIAL_CUSTOMERS,
    orders: Array.isArray(raw.orders) ? raw.orders : INITIAL_ORDERS,
    production: Array.isArray(raw.production) ? raw.production : INITIAL_PRODUCTION,
    expenses: Array.isArray(raw.expenses) ? raw.expenses : INITIAL_EXPENSES,
    staff: Array.isArray(raw.staff) && raw.staff.length > 0 ? raw.staff : INITIAL_STAFF,
  };
}

/**
 * Returns true ONLY if `state` still looks identical to the untouched initial factory demo seed.
 * Any customer/order/product/staff/settings/stock change makes this return false so updates NEVER
 * overwrite user data with defaults.
 */
export function isUntouchedDefaultState(state?: Partial<SyncableErpState> | null): boolean {
  if (!state || typeof state !== 'object') return true;

  const s = state.settings;
  if (s) {
    if (
      s.companyName !== INITIAL_SETTINGS.companyName ||
      s.brandName !== INITIAL_SETTINGS.brandName ||
      s.proprietor !== INITIAL_SETTINGS.proprietor ||
      s.address !== INITIAL_SETTINGS.address ||
      s.phone !== INITIAL_SETTINGS.phone ||
      s.email !== INITIAL_SETTINGS.email ||
      s.gstin !== INITIAL_SETTINGS.gstin ||
      s.fssaiNumber !== INITIAL_SETTINGS.fssaiNumber ||
      s.bankName !== INITIAL_SETTINGS.bankName ||
      s.accountNumber !== INITIAL_SETTINGS.accountNumber ||
      s.ifscCode !== INITIAL_SETTINGS.ifscCode ||
      s.upiId !== INITIAL_SETTINGS.upiId ||
      Boolean(s.qrCodeBase64) ||
      (typeof s.defaultGstRate === 'number' && s.defaultGstRate !== INITIAL_SETTINGS.defaultGstRate)
    ) {
      return false;
    }
  }

  if (state.rawStock) {
    if (
      state.rawStock.wheatQuintals !== INITIAL_RAW_STOCK.wheatQuintals ||
      state.rawStock.avgPurchaseRateQuintal !== INITIAL_RAW_STOCK.avgPurchaseRateQuintal ||
      state.rawStock.stitchingThreadKg !== INITIAL_RAW_STOCK.stitchingThreadKg
    ) {
      return false;
    }
  }

  if (Array.isArray(state.products)) {
    if (state.products.length !== INITIAL_PRODUCTS.length) return false;
    for (let i = 0; i < INITIAL_PRODUCTS.length; i++) {
      const a = state.products[i];
      const b = INITIAL_PRODUCTS[i];
      if (
        !a ||
        a.id !== b.id ||
        a.nameHindi !== b.nameHindi ||
        a.rates?.[5] !== b.rates[5] ||
        a.rates?.[10] !== b.rates[10] ||
        a.rates?.[25] !== b.rates[25] ||
        a.rates?.[50] !== b.rates[50]
      ) {
        return false;
      }
    }
  }

  if (Array.isArray(state.customers)) {
    if (state.customers.length !== INITIAL_CUSTOMERS.length) return false;
    const defaultIds = new Set(INITIAL_CUSTOMERS.map((c) => c.id));
    if (state.customers.some((c) => !defaultIds.has(c.id))) return false;
    for (const def of INITIAL_CUSTOMERS) {
      const cur = state.customers.find((c) => c.id === def.id);
      if (
        !cur ||
        cur.name !== def.name ||
        cur.firmName !== def.firmName ||
        cur.phone !== def.phone ||
        cur.currentDue !== def.currentDue ||
        cur.totalOrders !== def.totalOrders
      ) {
        return false;
      }
    }
  }

  if (Array.isArray(state.orders)) {
    if (state.orders.length !== INITIAL_ORDERS.length) return false;
    const defaultIds = new Set(INITIAL_ORDERS.map((o) => o.id));
    if (state.orders.some((o) => !defaultIds.has(o.id))) return false;
    for (const def of INITIAL_ORDERS) {
      const cur = state.orders.find((o) => o.id === def.id);
      if (
        !cur ||
        cur.status !== def.status ||
        cur.totalAmount !== def.totalAmount ||
        cur.paidAmount !== def.paidAmount
      ) {
        return false;
      }
    }
  }

  if (Array.isArray(state.production) && state.production.length !== INITIAL_PRODUCTION.length) {
    return false;
  }

  if (Array.isArray(state.expenses) && state.expenses.length !== INITIAL_EXPENSES.length) {
    return false;
  }

  if (Array.isArray(state.staff)) {
    if (state.staff.length !== INITIAL_STAFF.length) return false;
    for (const def of INITIAL_STAFF) {
      const cur = state.staff.find((st) => st.id === def.id);
      if (
        !cur ||
        cur.name !== def.name ||
        cur.phone !== def.phone ||
        cur.password !== def.password ||
        cur.email !== def.email ||
        cur.commissionRate !== def.commissionRate ||
        cur.commissionType !== def.commissionType ||
        cur.baseSalary !== def.baseSalary
      ) {
        return false;
      }
    }
  }

  return true;
}

function mergeByIdWithTimestamp<T extends { id: string; updatedAt?: string }>(
  primary: T[],
  secondary: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    map.set(item.id, item);
  }
  for (const item of primary) {
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      const prevTs = prev.updatedAt ? Date.parse(prev.updatedAt) : 0;
      const curTs = item.updatedAt ? Date.parse(item.updatedAt) : 0;
      map.set(item.id, prevTs > curTs ? prev : item);
    }
  }
  return Array.from(map.values());
}

/**
 * Additively combines two real user states (never drops items from either side),
 * while preferring untouched-default suppression whenever one side is just factory defaults.
 */
export function mergeErpStatesAdditive(
  primaryRaw: SyncableErpState,
  secondaryRaw: SyncableErpState
): SyncableErpState {
  const primary = migrateErpState(primaryRaw);
  const secondary = migrateErpState(secondaryRaw);

  const primaryIsDefault = isUntouchedDefaultState(primary);
  const secondaryIsDefault = isUntouchedDefaultState(secondary);

  if (primaryIsDefault && !secondaryIsDefault) return secondary;
  if (secondaryIsDefault && !primaryIsDefault) return primary;
  if (primaryIsDefault && secondaryIsDefault) return primary;

  const primaryTs = Date.parse(primary.timestamp || '') || 0;
  const secondaryTs = Date.parse(secondary.timestamp || '') || 0;
  const newer = secondaryTs > primaryTs ? secondary : primary;
  const older = secondaryTs > primaryTs ? primary : secondary;

  const mergedProducts = mergeByIdWithTimestamp(
    newer.products as Array<ProductMaster & { updatedAt?: string }>,
    older.products as Array<ProductMaster & { updatedAt?: string }>
  );

  const mergedCustomers = mergeByIdWithTimestamp(
    newer.customers as Array<Customer & { updatedAt?: string }>,
    older.customers as Array<Customer & { updatedAt?: string }>
  );

  const mergedOrders = mergeByIdWithTimestamp(
    newer.orders as Array<Order & { updatedAt?: string }>,
    older.orders as Array<Order & { updatedAt?: string }>
  );

  const mergedProduction = mergeByIdWithTimestamp(
    newer.production as Array<ProductionBatch & { updatedAt?: string }>,
    older.production as Array<ProductionBatch & { updatedAt?: string }>
  );

  const mergedExpenses = mergeByIdWithTimestamp(
    newer.expenses as Array<ExpenseRecord & { updatedAt?: string }>,
    older.expenses as Array<ExpenseRecord & { updatedAt?: string }>
  );

  const mergedStaff = mergeByIdWithTimestamp(
    newer.staff as Array<UserProfile & { updatedAt?: string }>,
    older.staff as Array<UserProfile & { updatedAt?: string }>
  );

  const mergedBagStock = ensureBagStockForProducts(mergedProducts, newer.bagStock);

  return {
    version: CURRENT_ERP_VERSION,
    timestamp: new Date(Math.max(primaryTs, secondaryTs, Date.now())).toISOString(),
    settings: migrateSettings(newer.settings),
    products: mergedProducts,
    rawStock: migrateRawStock(newer.rawStock),
    bagStock: mergedBagStock,
    customers: mergedCustomers,
    orders: mergedOrders,
    production: mergedProduction,
    expenses: mergedExpenses,
    staff: mergedStaff,
  };
}
