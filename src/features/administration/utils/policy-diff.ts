/**
 * Utility functions for computing structural differences between policy versions,
 * including machine-readable JSON configuration, dotted path hierarchies,
 * and unresolved/disputed decision keys.
 */

export type DiffChangeType = "added" | "removed" | "modified" | "unchanged";

export interface ConfigDiffEntry {
  path: string;
  type: DiffChangeType;
  oldValue?: unknown;
  newValue?: unknown;
}

export interface UnresolvedKeysDiff {
  newlyDisputed: string[];
  resolved: string[];
  persisted: string[];
}

export interface PolicyDiffResult {
  hasChanges: boolean;
  entries: ConfigDiffEntry[];
  summary: {
    addedCount: number;
    removedCount: number;
    modifiedCount: number;
    unchangedCount: number;
    totalCount: number;
  };
  unresolvedKeysDiff: UnresolvedKeysDiff;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === "[object Object]"
  );
}

/**
 * Recursively flattens a nested object into dotted-path key-value pairs
 * e.g. { tiers: { B1: { xp: 100 } } } -> { "tiers.B1.xp": 100 }
 */
export function flattenConfig(
  config: unknown,
  prefix = "",
): Record<string, unknown> {
  if (!isPlainObject(config)) {
    return prefix ? { [prefix]: config } : {};
  }

  const result: Record<string, unknown> = {};
  const entries = Object.entries(config);

  if (entries.length === 0 && prefix) {
    result[prefix] = {};
    return result;
  }

  for (const [key, value] of entries) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value) && Object.keys(value).length > 0) {
      Object.assign(result, flattenConfig(value, fullPath));
    } else {
      result[fullPath] = value;
    }
  }

  return result;
}

/**
 * Computes deep differences between base policy configuration and target policy configuration.
 */
export function computePolicyDiff(
  baseConfig: unknown,
  targetConfig: unknown,
  baseUnresolved: string[] = [],
  targetUnresolved: string[] = [],
): PolicyDiffResult {
  const flatBase = flattenConfig(baseConfig);
  const flatTarget = flattenConfig(targetConfig);

  const allKeys = Array.from(
    new Set([...Object.keys(flatBase), ...Object.keys(flatTarget)]),
  ).sort();

  const entries: ConfigDiffEntry[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let modifiedCount = 0;
  let unchangedCount = 0;

  for (const path of allKeys) {
    const hasBase = Object.prototype.hasOwnProperty.call(flatBase, path);
    const hasTarget = Object.prototype.hasOwnProperty.call(flatTarget, path);

    if (!hasBase && hasTarget) {
      entries.push({
        path,
        type: "added",
        newValue: flatTarget[path],
      });
      addedCount++;
    } else if (hasBase && !hasTarget) {
      entries.push({
        path,
        type: "removed",
        oldValue: flatBase[path],
      });
      removedCount++;
    } else {
      const oldVal = flatBase[path];
      const newVal = flatTarget[path];
      const isIdentical = JSON.stringify(oldVal) === JSON.stringify(newVal);

      if (isIdentical) {
        entries.push({
          path,
          type: "unchanged",
          oldValue: oldVal,
          newValue: newVal,
        });
        unchangedCount++;
      } else {
        entries.push({
          path,
          type: "modified",
          oldValue: oldVal,
          newValue: newVal,
        });
        modifiedCount++;
      }
    }
  }

  // Compute Unresolved Keys Diff
  const baseSet = new Set(baseUnresolved);
  const targetSet = new Set(targetUnresolved);

  const newlyDisputed = targetUnresolved.filter((k) => !baseSet.has(k)).sort();
  const resolved = baseUnresolved.filter((k) => !targetSet.has(k)).sort();
  const persisted = targetUnresolved.filter((k) => baseSet.has(k)).sort();

  const hasConfigChanges =
    addedCount > 0 || removedCount > 0 || modifiedCount > 0;
  const hasUnresolvedChanges = newlyDisputed.length > 0 || resolved.length > 0;
  const hasChanges = hasConfigChanges || hasUnresolvedChanges;

  return {
    hasChanges,
    entries,
    summary: {
      addedCount,
      removedCount,
      modifiedCount,
      unchangedCount,
      totalCount: entries.length,
    },
    unresolvedKeysDiff: {
      newlyDisputed,
      resolved,
      persisted,
    },
  };
}
