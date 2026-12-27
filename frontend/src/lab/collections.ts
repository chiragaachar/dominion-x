// Statically named, per-execution numeric collections. No host object keys,
// reflection, method lookup or references cross the worker boundary.
import type { CallExpression, Expression } from "acorn";
import type { Machine, Slot } from "./runtime";
import { expression } from "./pine";
import type { Flags } from "./context";
type Kind = "array" | "matrix" | "map";
type Descriptor = {
  id: number;
  kind: Kind;
  integer: boolean;
  stringKeys: boolean;
  cols: number;
  rows: number;
};
type Read = (node: Expression) => Slot;
const max = 512;
function error(message: string): never {
  throw Error(message);
}
function spend(s: Flags, n: number) {
  if ((s.remaining -= n) < 0) error("Collection work budget exceeded");
}
function at(k: number, n: number, negative: boolean) {
  if (negative && k < 0) k += n;
  if (!Number.isInteger(k) || k < 0 || k >= n)
    error("Collection index out of bounds");
  return k;
}
function positional(e: CallExpression) {
  return e.arguments.map((x) => {
    if (x.type === "SpreadElement" || x.type === "AssignmentExpression")
      return error("Use positional collection arguments");
    return x;
  });
}

export class Collections {
  private entries = new Map<string, Descriptor>();
  constructor(
    private vm: Machine,
    private version: number,
  ) {}
  has(key: string) {
    return this.entries.has(key);
  }
  declare(text: string, read: Read, blocked: (key: string) => boolean) {
    const m = text.match(
      /^(var\s+)?(?:(array|matrix|map)\s*<([^>]+)>\s+)?([A-Za-z_]\w*)\s*=\s*(array|matrix|map)\.(new(?:_float|_int)?|from)\s*(?:<([^>]+)>)?\s*\((.*)\)$/,
    );
    if (!m) return false;
    const [, persist, explicit, type, key, namespace, ctor, argument, raw] = m;
    const kind = namespace as Kind;
    if (this.entries.size >= 16) error("Limit of 16 collections");
    if (
      this.has(key) ||
      blocked(key) ||
      [
        "array",
        "matrix",
        "map",
        "math",
        "ta",
        "strategy",
        "request",
        "input",
      ].includes(key)
    )
      error("Collection name is unavailable");
    const args = expression("create(" + raw + ")");
    if (args.type !== "CallExpression") return error("Invalid constructor");
    const values = positional(args).map(read);
    const generic = argument?.replace(/\s/g, "");
    if (ctor !== "new" && generic) error("Unexpected type argument");
    const t =
      generic ??
      (ctor === "from"
        ? values.every((v) => this.vm.modes.get(v) === "int")
          ? "int"
          : "float"
        : ctor.slice(4));
    if (
      (explicit && explicit !== kind) ||
      (type && type.replace(/\s/g, "") !== t)
    )
      error("Mismatched collection type");
    if (
      kind === "map"
        ? !/^(string|int),(int|float)$/.test(t)
        : !["int", "float"].includes(t)
    )
      error("Use an int or float collection. Map keys can be int or string");
    const dimensions = (i: number) => {
      const n = this.vm.constants.get(values[i]);
      if (n === undefined || !Number.isInteger(n) || n < 0 || n > max)
        return error("Use a constant dimension from 0 to 512");
      return n;
    };
    const isFrom = ctor === "from";
    if (kind !== "array" && ctor !== "new") error("Unsupported constructor");
    if (
      (kind === "map" && values.length) ||
      (kind === "matrix" && ![2, 3].includes(values.length)) ||
      (kind === "array" && values.length > (isFrom ? max : 2))
    )
      error("Invalid constructor arguments");
    const rows = kind === "matrix" ? dimensions(0) : 1;
    const cols =
      kind === "map"
        ? 0
        : kind === "matrix"
          ? dimensions(1)
          : isFrom
            ? values.length
            : values.length
              ? dimensions(0)
              : 0;
    const count = rows * cols;
    if (count > max) error("Limit of 512 elements per collection");
    const id = this.entries.size,
      integer = t.endsWith("int");
    const initial = kind === "matrix" ? values[2] : values[1];
    for (const v of isFrom ? values : initial === undefined ? [] : [initial]) {
      if (
        this.vm.modes.get(v) === "bool" ||
        (integer &&
          this.vm.modes.get(v) !== "int" &&
          !Number.isNaN(this.vm.constants.get(v)))
      )
        error("Wrong collection value type");
    }
    this.entries.set(key, {
      id,
      kind,
      integer,
      stringKeys: t.startsWith("string"),
      cols,
      rows,
    });
    this.vm.emit((get, i, b, s) => {
      if (!persist || i === 0) {
        spend(s, count);
        s.objects.set(
          id,
          kind === "map"
            ? new Map()
            : isFrom
              ? values.map((x) => get(x))
              : new Array(count).fill(
                  initial === undefined ? NaN : get(initial),
                ),
        );
      }
      return 0;
    });
    return true;
  }
  resolve(
    fn: string,
    e: CallExpression,
    read: Read,
    statement: boolean,
    guard?: Slot,
  ) {
    const [prefix, method] = fn.split(".");
    if (
      !method ||
      (!this.has(prefix) && !["array", "matrix", "map"].includes(prefix))
    )
      return undefined;
    const args = positional(e);
    let key = prefix;
    if (!this.has(prefix)) {
      const identifier = args.shift();
      if (identifier?.type !== "Identifier")
        return error("Expected a collection name");
      key = identifier.name;
    }
    const desc = this.entries.get(key);
    if (!desc || (prefix !== key && prefix !== desc.kind))
      return error("Unknown or incompatible collection " + key);
    const { kind, id, integer, stringKeys, cols, rows } = desc;
    const options =
      kind === "map"
        ? ["put", "get", "remove", "size", "clear", "contains"]
        : kind === "matrix"
          ? ["get", "set", "rows", "columns", "avg", "sum", "max", "min"]
          : [
              "get",
              "set",
              "size",
              "clear",
              "push",
              "pop",
              "shift",
              "unshift",
              "first",
              "last",
              "avg",
              "sum",
              "max",
              "min",
            ];
    if (!options.includes(method))
      error("Unsupported " + kind + " method " + method);
    const mutates = [
      "put",
      "remove",
      "clear",
      "set",
      "push",
      "pop",
      "shift",
      "unshift",
    ].includes(method);
    if (statement !== mutates)
      error(
        mutates
          ? "Use collection mutations as separate statements"
          : "Use the collection result in an expression",
      );
    const arity =
      method === "set"
        ? kind === "matrix"
          ? 3
          : 2
        : method === "get"
          ? kind === "matrix"
            ? 2
            : 1
          : method === "put"
            ? 2
            : ["contains", "remove", "push", "unshift"].includes(method)
              ? 1
              : 0;
    if (args.length !== arity) error("Wrong argument count for " + method);
    let stringKey: string | undefined;
    if (stringKeys && arity) {
      const node = args.shift();
      if (
        node?.type !== "Literal" ||
        typeof node.value !== "string" ||
        node.value.length > 80
      )
        return error("Use a literal map key up to 80 characters");
      stringKey = node.value;
    }
    const slots = args.map(read);
    const writes = ["set", "push", "unshift", "put"].includes(method);
    const val = slots.at(-1);
    if (
      writes &&
      val !== undefined &&
      (this.vm.modes.get(val) === "bool" ||
        (integer &&
          this.vm.modes.get(val) !== "int" &&
          !Number.isNaN(this.vm.constants.get(val))))
    )
      error("Wrong collection value type");
    for (const slot of slots.slice(0, slots.length - (writes ? 1 : 0)))
      if (this.vm.modes.get(slot) !== "int")
        error("Use an integer index or key");
    const mode =
      method === "contains"
        ? "bool"
        : ["size", "rows", "columns"].includes(method) ||
            (integer && method !== "avg")
          ? "int"
          : "float";
    return this.vm.emit((get, i, b, s) => {
      if (guard !== undefined && !get(guard)) return 0;
      const obj = s.objects.get(id)!;
      spend(s, 1);
      if (obj instanceof Map) {
        const k = arity ? (stringKey ?? String(get(slots[0]))) : "";
        if (!stringKeys && arity && !Number.isSafeInteger(get(slots[0])))
          error("Invalid integer map key");
        switch (method) {
          case "size":
            return obj.size;
          case "clear":
            obj.clear();
            return 0;
          case "contains":
            return +obj.has(k);
          case "get":
            return obj.get(k) ?? NaN;
          case "remove":
            obj.delete(k);
            return 0;
          case "put":
            if (obj.size >= max && !obj.has(k)) error("Map capacity exceeded");
            obj.set(k, get(val!));
            return 0;
        }
        return error("Unsupported map operation");
      }
      switch (method) {
        case "size":
          return obj.length;
        case "rows":
          return rows;
        case "columns":
          return cols;
        case "clear":
          obj.length = 0;
          return 0;
        case "get":
        case "set": {
          const offset =
            kind === "matrix"
              ? at(get(slots[0]), rows, false) * cols +
                at(get(slots[1]), cols, false)
              : at(get(slots[0]), obj.length, this.version === 6);
          if (method === "set") obj[offset] = get(val!);
          return obj[offset];
        }
        case "push":
        case "unshift":
          if (obj.length >= max) error("Array capacity exceeded");
          if (method === "push") obj.push(get(val!));
          else {
            spend(s, obj.length);
            obj.unshift(get(val!));
          }
          return 0;
        case "pop":
        case "shift":
        case "first":
        case "last":
          if (!obj.length) error("Array is empty");
          if (method === "shift") {
            spend(s, obj.length);
            return obj.shift()!;
          }
          if (method === "pop") return obj.pop()!;
          return method === "first" ? obj[0] : obj[obj.length - 1];
        default: {
          spend(s, obj.length);
          let total = 0,
            count = 0,
            hi = -Infinity,
            lo = Infinity;
          for (const x of obj)
            if (Number.isFinite(x)) {
              total += x;
              count++;
              hi = Math.max(x, hi);
              lo = Math.min(x, lo);
            }
          if (!count) return NaN;
          return method === "avg"
            ? total / count
            : method === "sum"
              ? total
              : method === "min"
                ? lo
                : hi;
        }
      }
    }, mode);
  }
}
