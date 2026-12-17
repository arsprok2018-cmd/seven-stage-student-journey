/** Управлять чужим аккаунтом (удалять, менять роли) может только администратор и только не своим. */
export function canManageUser(actorId: string, actorIsAdmin: boolean, targetId: string): boolean {
  return actorIsAdmin && actorId !== targetId;
}
