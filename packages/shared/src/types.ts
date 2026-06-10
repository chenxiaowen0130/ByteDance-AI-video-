// ── Generic utility types ────────────────────────────────────

/** Makes T or null */
export type Nullable<T> = T | null;

/** Makes T or undefined */
export type Optional<T> = T | undefined;

/** Deep partial — makes every nested property optional */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/** Standard API response envelope */
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  timestamp: string;
}

// ── Domain types ────────────────────────────────────────────

export interface DemoData {
  id: string;
  name: string;
  message: string;
  timestamp: number;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
}

export type AsyncResult<T> = {
  data: T | null;
  error: Error | null;
  loading: boolean;
};

export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ═══════════════════════════════════════════════════════════════
// Merged from packages/types (v18b consolidation)
// ═══════════════════════════════════════════════════════════════

// ── Branded / Opaque types ──────────────────────────────────

export type Brand<T, BrandT extends symbol> = T & { readonly __brand: BrandT };
export type Unbrand<T> = T extends Brand<infer U, never> ? U : T;
export type Nominal<T, Tag extends symbol> = T & { readonly [K in Tag]: never };

// ── Function signatures ─────────────────────────────────────

export type AsyncFn<Args extends unknown[] = unknown[], R = unknown> = (...args: Args) => Promise<R>;
export type Fn<Args extends unknown[] = unknown[], R = unknown> = (...args: Args) => R | Promise<R>;

// ── Object utilities ────────────────────────────────────────

export type PickByValue<T, V> = { [K in keyof T as T[K] extends V ? K : never]: T[K] };
export type OmitByValue<T, V> = { [K in keyof T as T[K] extends V ? never : K]: T[K] };
export type RequiredKeys<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;
export type PartialKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type DeepReadonly<T> = { readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P] };
export type DeepWritable<T> = { -readonly [P in keyof T]: T[P] extends object ? DeepWritable<T[P]> : T[P] };

// ── Union / Enum utilities ──────────────────────────────────

export type Discriminate<U, K extends string, V> = U extends { [_ in K]: V } ? U : never;
export type ValueOf<T extends readonly unknown[]> = T[number];
export type ValueOfRecord<T> = T[keyof T];

// ── String utilities ────────────────────────────────────────

export type KebabToPascal<S extends string> =
  S extends `${infer Head}-${infer Tail}` ? `${Capitalize<Head>}${KebabToPascal<Tail>}` : Capitalize<S>;
export type KebabToCamel<S extends string> = Uncapitalize<KebabToPascal<S>>;

// ── Array / Tuple utilities ─────────────────────────────────

export type HeadT<T extends readonly unknown[]> = T extends readonly [infer H, ...unknown[]] ? H : never;
export type TailT<T extends readonly unknown[]> = T extends readonly [unknown, ...infer Rest] ? Rest : never;
export type LastT<T extends readonly unknown[]> = T extends readonly [...unknown[], infer L] ? L : never;

// ── Timestamp / metadata ────────────────────────────────────

export type WithTimestamps<T> = T & { readonly createdAt: number; readonly updatedAt: number };
export type WithId<T> = T & { readonly id: string; readonly createdAt: number; readonly updatedAt: number };

// ── Event types ─────────────────────────────────────────────

export type Listener<T> = (event: T) => void;
export type Unsubscribe = () => void;

// ── JSON types ──────────────────────────────────────────────

export type JSONValue = string | number | boolean | null | JSONArray | JSONObject;
export interface JSONObject { [key: string]: JSONValue }
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface JSONArray extends Array<JSONValue> {}

// ── Status map ──────────────────────────────────────────────

export type StatusMap<M extends Record<string, unknown>> = {
  [K in keyof M]: { status: K } & M[K];
}[keyof M];

// ── Exact / Spread ──────────────────────────────────────────

export type Exact<T, U extends T = T> = T & { [K in Exclude<keyof U, keyof T>]: never };
export type Spread<A, B> = Omit<A, keyof B> & B;

// ── Result type ─────────────────────────────────────────────

export type Result<T, E = Error> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };
