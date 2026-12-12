import { auth } from "@/auth";

export const LOGIN_REQUIRED = "กรุณาเข้าสู่ระบบก่อนดำเนินการ";

/**
 * True when the request comes from a signed-in user. Every server action and API route that
 * writes data or returns private data must check this itself: they can be called directly,
 * without opening the (protected) page that uses them.
 */
export async function isSignedIn(): Promise<boolean> {
  const session = await auth();
  return !!session?.user;
}
