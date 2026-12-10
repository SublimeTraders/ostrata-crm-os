import type { NextRequest } from "next/server";

import {
  handleCreateImportJob,
  handleListImportJobs,
} from "@/lib/api/v1/handlers/import-jobs";
import { handleApiRoute } from "@/lib/api/with-api-auth";

export async function GET(request: NextRequest) {
  return handleApiRoute(request, handleListImportJobs);
}

export async function POST(request: NextRequest) {
  return handleApiRoute(request, handleCreateImportJob);
}

export async function OPTIONS(request: NextRequest) {
  return handleApiRoute(request, handleListImportJobs);
}
