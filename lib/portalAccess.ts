export type PortalProfile = {
  full_name: string | null;
  role: string;
  is_blocked: boolean | null;
};

type QueryResult<T> = {
  data: T | null;
  error: { code?: string; message?: string } | null;
};

type AccessResult =
  | { kind: "allowed"; profile: PortalProfile }
  | { kind: "denied"; message: string };

export async function verifyPortalAccess(
  loadProfile: () => PromiseLike<QueryResult<PortalProfile>>,
  loadMembership: () => PromiseLike<QueryResult<unknown>>,
): Promise<AccessResult> {
  const [profileResult, membership] = await Promise.all([loadProfile(), loadMembership()]);
  const { data: profile, error: profileError } = profileResult;
  if (profileError?.code === "42501" || (!profileError && (!profile || profile.is_blocked))) {
    return { kind: "denied", message: "Доступ к порталу ограничен." };
  }
  if (profileError) throw new Error(profileError.message || "Profile check failed");
  if (!profile || !["admin", "officer", "instructor"].includes(profile.role)) {
    return { kind: "denied", message: "Доступ к личному кабинету предоставляется только администраторам, офицерам и инструкторам." };
  }
  if (membership.error || typeof membership.data !== "boolean") {
    throw new Error("Membership check failed");
  }
  if (!membership.data) {
    return { kind: "denied", message: "Учётная запись не привязана к действующему личному составу. Обратитесь к администратору." };
  }
  return { kind: "allowed", profile };
}
