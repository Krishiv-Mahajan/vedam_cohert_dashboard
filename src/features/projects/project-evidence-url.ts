// Keep the accepted HTTP(S) subset in sync with private.is_project_evidence_url.
export function parseProjectEvidenceUrl(value: string): URL | null {
  if (value.length > 2048 || value.includes("\\")) return null;

  const match =
    /^https?:\/\/([a-z0-9][a-z0-9.-]*)(?::([0-9]{1,5}))?(?:[/?#][!-~]*)?$/i.exec(
      value,
    );
  if (
    !match ||
    match[0] !== value ||
    match[1].length > 253 ||
    Number(match[2] ?? 0) > 65535
  ) {
    return null;
  }

  const labels = match[1].toLowerCase().split(".");
  const finalLabel = labels.at(-1) ?? "";
  const validHost = /^[a-z]/.test(finalLabel)
    ? labels.every(
        (label) =>
          /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) &&
          !label.startsWith("xn--"),
      )
    : labels.length === 4 &&
      labels.every(
        (label) =>
          /^(?:0|[1-9][0-9]{0,2})$/.test(label) && Number(label) <= 255,
      );

  return validHost && URL.canParse(value) ? new URL(value) : null;
}
