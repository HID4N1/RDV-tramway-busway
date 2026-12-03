import type { NextRequest } from "next/server";
import { forward } from "@/lib/auth-routes";

export function POST(request: NextRequest) { return forward(request, "forgotPassword"); }
