import type { NextRequest } from "next/server";

import {
  handleCreateObject,
  handleListObjects,
} from "@/lib/api/v1/handlers/objects";
import { handleApiRoute } from "@/lib/api/with-api-auth";

export async function GET(request: NextRequest) {
  return handleApiRoute(request, handleListObjects);
}

export async function POST(request: NextRequest) {
  return handleApiRoute(request, handleCreateObject);
}

export async function OPTIONS(request: NextRequest) {
  return handleApiRoute(request, handleListObjects);
}
