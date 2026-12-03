import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { ESLint } from "eslint";
import plugin from "../index.js";

const files = [
  "a.js",
  "a.jsx",
  "a.mjs",
  "a.cjs",
  "a.ts",
  "a.tsx",
  "a.d.ts",
  "a.test.ts",
  "a.test.tsx",
  "a.spec.js",
  "a.stories.tsx",
  "a.mocks.tsx",
  "a.styles.tsx",
  "src/actions/actions.ts",
];

const addOns = Object.keys(plugin.configs).filter(
  (name) => name !== "basic" && name !== "react",
);

const configSets = [
  ["basic"],
  ["react"],
  ["basic", "jest"],
  ...addOns.map((name) => ["react", name]),
  ["react", ...addOns],
];

const oneLinePerEntry = (object = {}) =>
  Object.fromEntries(
    Object.entries(object)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [key, JSON.stringify(value)]),
  );

const summarize = (config) => ({
  plugins: Object.keys(config.plugins ?? {}).sort(),
  parser: config.languageOptions?.parser?.meta?.name ?? null,
  languageOptions: oneLinePerEntry({
    ...config.languageOptions,
    parser: undefined,
    globals: undefined,
  }),
  globals: oneLinePerEntry(config.languageOptions?.globals),
  settings: oneLinePerEntry(config.settings),
  rules: oneLinePerEntry(config.rules),
});

const changedEntries = (reference, current) =>
  Object.fromEntries(
    [...new Set([...Object.keys(reference), ...Object.keys(current)])]
      .sort()
      .filter((key) => reference[key] !== current[key])
      .map((key) => [key, current[key] ?? "<removed>"]),
  );

const isEntryMap = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const diffAgainst = (reference, config) =>
  Object.fromEntries(
    Object.keys(reference)
      .filter((key) => !isDeepStrictEqual(reference[key], config[key]))
      .map((key) => [
        key,
        isEntryMap(config[key])
          ? changedEntries(reference[key], config[key])
          : config[key],
      ]),
  );

const resolverFor = (names) =>
  new ESLint({
    overrideConfigFile: true,
    overrideConfig: names.flatMap((name) => plugin.configs[name]),
  });

const reference = summarize(
  await resolverFor(["react"]).calculateConfigForFile("a.tsx"),
);

test("reference: react on a.tsx", (t) => {
  t.assert.snapshot(reference);
});

for (const names of configSets) {
  test(`${names.join(" + ")}, as changes from the reference`, async (t) => {
    const eslint = resolverFor(names);
    const changes = {};
    for (const file of files) {
      const config = await eslint.calculateConfigForFile(file);
      changes[file] = config
        ? diffAgainst(reference, summarize(config))
        : "<not linted>";
    }
    t.assert.snapshot(changes);
  });
}
