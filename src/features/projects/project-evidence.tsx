type ProjectEvidenceFields = {
  route: "builder" | "upstream";
  purpose: string | null;
  license: string | null;
  working_example_url: string | null;
  contributor_docs_url: string | null;
};

function EvidenceLink({
  value,
  label,
}: {
  value: string | null;
  label: string;
}) {
  if (!value || !/^https?:\/\//i.test(value) || !URL.canParse(value)) {
    return <span>Unavailable</span>;
  }

  const url = new URL(value);
  if (url.username || url.password) {
    return <span>Unavailable</span>;
  }

  return (
    <a href={url.href} rel="noreferrer" className="text-primary underline">
      {label}
    </a>
  );
}

export function ProjectEvidence({
  project,
  repository,
}: {
  project: ProjectEvidenceFields;
  repository: string | null;
}) {
  return (
    <dl className="my-4 grid gap-2 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="font-medium">Route</dt>
      <dd className="capitalize">{project.route}</dd>
      <dt className="font-medium">Repository</dt>
      <dd>{repository ?? "Unlinked"}</dd>
      <dt className="font-medium">Purpose</dt>
      <dd className="break-words whitespace-pre-wrap">
        {project.purpose ?? "Missing"}
      </dd>
      <dt className="font-medium">License</dt>
      <dd>{project.license ?? "Missing"}</dd>
      <dt className="font-medium">Working example</dt>
      <dd>
        <EvidenceLink
          value={project.working_example_url}
          label="Open working example"
        />
      </dd>
      <dt className="font-medium">Contributor documentation</dt>
      <dd>
        <EvidenceLink
          value={project.contributor_docs_url}
          label="Open contributor documentation"
        />
      </dd>
    </dl>
  );
}
