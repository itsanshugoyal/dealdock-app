import { CreatorRoute } from "../../../components/creators/creators-route";

/** One creator's page (flag creatorPages), by account id: a handle can change, and can look like a file name. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CreatorRoute id={decodeURIComponent(id)} />;
}
