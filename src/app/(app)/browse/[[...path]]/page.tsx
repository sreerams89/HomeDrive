import { notFound } from "next/navigation";
import { FileBrowser } from "@/components/files/file-browser";
import { SpaceHome } from "@/components/files/space-home";
import { getCurrentUser } from "@/lib/auth/page";
import { canAccessSpace } from "@/lib/drive/paths";

export const metadata = { title: "Files" };
export const dynamic = "force-dynamic";

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export default async function BrowsePage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  if (path.length === 0) return <SpaceHome />;
  const [space, ...rest] = path;
  if (space !== "shared" && space !== "private") notFound();
  const user = await getCurrentUser();
  if (!user) notFound();
  const segments = rest.map(decode);
  if (!canAccessSpace(user, space)) {
    return <SpaceHome noSharedAccess />;
  }
  return <FileBrowser key={`${space}/${segments.join("/")}`} space={space} path={segments} />;
}
