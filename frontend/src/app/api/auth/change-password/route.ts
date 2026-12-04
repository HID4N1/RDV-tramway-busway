import type { NextRequest } from "next/server";
import { forwardAuthenticated } from "@/lib/auth-routes";

export function POST(request: NextRequest) {
  return forwardAuthenticated(request, "change-password", "POST");
}
