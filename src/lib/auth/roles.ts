/**
 * What each admin role may do. Owner: everything, including admin accounts and backups. Editor: content (articles,
 * schedules, awards, data corrections) and running jobs. Viewer: read the admin pages, change nothing.
 * The site look (hardware cards or rings) is owner-only.
 */
export type Role = "owner" | "editor" | "viewer";
export type Action = "view" | "edit-content" | "run-jobs" | "manage-users" | "backup" | "site-look";

const ALLOWED: Record<Role, readonly Action[]> = {
  owner: ["view", "edit-content", "run-jobs", "manage-users", "backup", "site-look"],
  editor: ["view", "edit-content", "run-jobs"],
  viewer: ["view"],
};

export const can = (role: Role, action: Action) => ALLOWED[role].includes(action);

export class NotAllowed extends Error {
  constructor(role: Role, action: Action) {
    super(`A ${role} can't ${action.replace("-", " ")}.`);
  }
}
