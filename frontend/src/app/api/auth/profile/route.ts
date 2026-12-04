import type { NextRequest } from "next/server";
import { forwardAuthenticated } from "@/lib/auth-routes";

export function PATCH(request: NextRequest) {
  return forwardAuthenticated(request, "profile", "PATCH");
}
