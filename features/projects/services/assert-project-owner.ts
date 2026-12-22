export interface OwnedProjectResource {
  id: string;
  userId: string | null;
}

/** Return the same not-found outcome for a missing resource and an ownership mismatch. */
export function assertProjectOwner<Project extends OwnedProjectResource>(
  project: Project | null,
  authenticatedUserId: string,
): Project {
  if (!project || project.userId !== authenticatedUserId) {
    throw new ProjectNotFoundError();
  }
  return project;
}

export class ProjectNotFoundError extends Error {
  constructor() {
    super("Project not found.");
    this.name = "ProjectNotFoundError";
  }
}
