import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { ROLE_HOME_PATH } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const requestId = createRequestId();
  const user = await getCurrentUser();

  if (!user) {
    return apiError(
      "UNAUTHENTICATED",
      "Pengguna belum masuk atau sesi telah berakhir.",
      401,
      undefined,
      requestId,
    );
  }

  return apiSuccess(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      homePath: ROLE_HOME_PATH[user.role],
    },
    { requestId },
  );
}
