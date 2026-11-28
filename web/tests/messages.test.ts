import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import { describe, expect, it } from "vitest";

import { LOCALES } from "@/i18n/config";

const ROOT = path.join(__dirname, "..", "messages");

function keyPaths(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    keyPaths(v, prefix ? `${prefix}.${k}` : k),
  );
}

/** Argument names and rich-text tags used by a message (plural branches ignored). */
function tokens(message: string): string[] {
  const found = new Set<string>();
  const walk = (nodes: MessageFormatElement[]) => {
    for (const node of nodes) {
      if (node.type === TYPE.pound || node.type === TYPE.literal) continue;
      found.add(node.type === TYPE.tag ? `<${node.value}>` : node.value);
      if (node.type === TYPE.plural || node.type === TYPE.select) {
        for (const option of Object.values(node.options)) walk(option.value);
      } else if (node.type === TYPE.tag) {
        walk(node.children);
      }
    }
  };
  walk(parse(message));
  return [...found].sort();
}

function strings(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    strings(v, prefix ? `${prefix}.${k}` : k),
  );
}

const read = (locale: string, file: string) =>
  JSON.parse(readFileSync(path.join(ROOT, locale, file), "utf8"));
const files = readdirSync(path.join(ROOT, "en")).filter((f) => f.endsWith(".json"));

describe.each(LOCALES.filter((l) => l !== "en"))("messages/%s", (locale) => {
  it.each(files)("%s has the same keys and placeholders as English", (file) => {
    const en = read("en", file);
    const other = read(locale, file);
    expect(keyPaths(other).sort()).toEqual(keyPaths(en).sort());

    const otherStrings = new Map(strings(other));
    for (const [key, message] of strings(en)) {
      // Plural categories ({one {…}}) legitimately differ per language, so only
      // argument names and rich-text tags are compared.
      expect(tokens(otherStrings.get(key) ?? ""), `${file} › ${key}`).toEqual(tokens(message));
    }
  });
});
