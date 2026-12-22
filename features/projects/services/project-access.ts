import { assertProjectOwner, ProjectNotFoundError } from "@/features/projects/services/assert-project-owner";
import { claimGuestProject, findProjectForGuest, findProjectForUser } from "@/features/projects/repositories/prisma-projects";
import { hashGuestDraftCapability } from "@/features/projects/services/guest-draft-capability";

export async function resolveProjectAccess(input: {
  projectId: string;
  userId: string | null;
  guestToken?: string;
}) {
  if (input.userId) {
    let project = await findProjectForUser(input.projectId, input.userId);
    if (!project && input.guestToken) {
      const tokenHash = hashGuestDraftCapability(input.guestToken);
      const claimed = await claimGuestProject({ projectId: input.projectId, userId: input.userId, tokenHash });
      if (claimed) project = await findProjectForUser(input.projectId, input.userId);
    }
    if (!project) throw new ProjectNotFoundError();
    assertProjectOwner(project, input.userId);
    return { project, userId: input.userId, guestTokenHash: null };
  }

  if (!input.guestToken) throw new ProjectNotFoundError();
  const guestTokenHash = hashGuestDraftCapability(input.guestToken);
  const project = await findProjectForGuest(input.projectId, guestTokenHash);
  if (!project) throw new ProjectNotFoundError();
  return { project, userId: null, guestTokenHash };
}
