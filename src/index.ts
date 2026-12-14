import type { z } from "zod";

type Schemas = Readonly<Record<string, z.ZodType>>;
type Key<S extends Schemas> = Extract<keyof S, string>;
type Data<S extends Schemas> = { -readonly [K in keyof S]: z.output<S[K]> };
type Loader<T> = () => T | PromiseLike<T>;

const rawLoader = Symbol("jar.rawLoader");
type RawLoader = { readonly [rawLoader]: Loader<unknown> };

export function fromJSON(load: Loader<unknown>): RawLoader {
  return { [rawLoader]: load };
}

type Loaders<S extends Schemas> = {
  readonly [K in keyof S]: Loader<z.input<S[K]>> | RawLoader;
};

export type RuleIssue<K extends string> = {
  readonly ingredient: K;
  readonly code: string;
  readonly detail: string;
};

export type Issue<K extends string> =
  | { readonly ingredient: K; readonly kind: "load"; readonly code: "loader_failed" }
  | { readonly ingredient: K; readonly kind: "schema"; readonly code: string; readonly path: readonly string[] }
  | ({ readonly kind: "rule" } & RuleIssue<K>)
  | { readonly ingredient: null; readonly kind: "recipe"; readonly code: "check_failed" };

type Recipe<S extends Schemas> = {
  readonly schemas: S;
  readonly check: ((valid: Readonly<Partial<Data<S>>>) => readonly RuleIssue<Key<S>>[]) | undefined;
};

export type JarResult<S extends Schemas> =
  | { readonly botched: false; readonly data: Readonly<Data<S>> }
  | { readonly botched: true; readonly valid: Readonly<Partial<Data<S>>>; readonly issues: readonly Issue<Key<S>>[] };

export function recipe<const S extends Schemas>(
  schemas: S,
  check?: Recipe<NoInfer<S>>["check"],
): Recipe<S> {
  return { schemas, check };
}

type Checked =
  | { ok: true; value: unknown }
  | { ok: false; issues: readonly (
      | { kind: "load"; code: "loader_failed" }
      | { kind: "schema"; code: string; path: readonly string[] }
    )[] };

async function readIngredient(schema: z.ZodType, input: Loader<unknown> | RawLoader): Promise<Checked> {
  let value: unknown;
  try {
    value = await (typeof input === "function" ? input() : input[rawLoader]());
  } catch {
    // Loader exceptions and response bodies can contain private data.
    return { ok: false, issues: [{ kind: "load", code: "loader_failed" }] };
  }

  try {
    const parsed = await schema.safeParseAsync(value);
    if (parsed.success) return { ok: true, value: parsed.data };
    return {
      ok: false,
      issues: parsed.error.issues.map(({ code, path }) => ({
        kind: "schema",
        code,
        path: path.map(String),
      })),
    };
  } catch {
    return { ok: false, issues: [{ kind: "schema", code: "validator_failed", path: [] }] };
  }
}

export async function ferment<const S extends Schemas>(
  spec: Recipe<S>,
  loaders: NoInfer<Loaders<S>>,
): Promise<JarResult<S>> {
  // Only declared own keys are used. Each loader starts before any is awaited here.
  const names = Object.keys(spec.schemas) as Key<S>[];
  const checked = await Promise.all(names.map(async (ingredient) => [
    ingredient,
    await readIngredient(spec.schemas[ingredient]!, loaders[ingredient]),
  ] as const));

  const values = new Map<Key<S>, unknown>();
  const issues: Issue<Key<S>>[] = [];
  for (const [ingredient, result] of checked) {
    if (result.ok) values.set(ingredient, result.value);
    else issues.push(...result.issues.map((issue) => ({ ...issue, ingredient })));
  }

  // Each map value came from the parser for its key; the map may omit failed keys.
  const snapshot = () => Object.freeze(Object.fromEntries(values)) as Readonly<Partial<Data<S>>>;
  if (spec.check) {
    try {
      for (const issue of spec.check(snapshot())) {
        values.delete(issue.ingredient);
        issues.push({ ...issue, kind: "rule" });
      }
    } catch {
      // A throwing rule leaves compatibility unknown, so withhold the subset too.
      values.clear();
      return { botched: true, valid: snapshot(), issues: [...issues, { ingredient: null, kind: "recipe", code: "check_failed" }] };
    }
  }

  if (issues.length > 0) return { botched: true, valid: snapshot(), issues };

  // Every declared parser passed and no cross-ingredient rule excluded a value.
  return { botched: false, data: snapshot() as Readonly<Data<S>> };
}
