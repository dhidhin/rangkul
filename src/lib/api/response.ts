import { NextResponse } from "next/server";
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  PaginationMeta,
} from "@/types/domain";

export function createRequestId(): string {
  return crypto.randomUUID();
}

export function apiSuccess<T>(
  data: T,
  options?: {
    status?: number;
    requestId?: string;
    pagination?: PaginationMeta;
  },
): NextResponse<ApiSuccessResponse<T>> {
  const requestId = options?.requestId ?? createRequestId();
  const body: ApiSuccessResponse<T> = {
    data,
    meta: {
      requestId,
      ...(options?.pagination ? { pagination: options.pagination } : {}),
    },
  };

  return NextResponse.json(body, {
    status: options?.status ?? 200,
    headers: {
      "x-request-id": requestId,
      "Cache-Control": "no-store",
    },
  });
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: unknown,
  requestId?: string,
): NextResponse<ApiErrorResponse> {
  const id = requestId ?? createRequestId();
  const body: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      requestId: id,
    },
  };

  return NextResponse.json(body, {
    status,
    headers: {
      "x-request-id": id,
      "Cache-Control": "no-store",
    },
  });
}
