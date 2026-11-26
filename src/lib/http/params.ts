import { ApiError } from "./api";
import { parseSpace, type Space } from "@/lib/drive/paths";

export function spaceAndPath(request: Request): { space: Space; path: string } {
  const url = new URL(request.url);
  try {
    return { space: parseSpace(url.searchParams.get("space")), path: url.searchParams.get("path") ?? "" };
  } catch {
    throw new ApiError(400, "invalid", "Unknown location.");
  }
}

export function bodySpace(value: unknown): Space {
  try {
    return parseSpace(value);
  } catch {
    throw new ApiError(400, "invalid", "Unknown location.");
  }
}
