import { notFound } from "next/navigation";
import { NowStatusBoard } from "../../components/now/now-status-board";
import { getNowPageData } from "../../lib/now-content";

export const metadata = {
  title: "Now | David McQueston Johnson"
};

export default async function NowPage() {
  try {
    const data = await getNowPageData();
    return <NowStatusBoard data={data} />;
  } catch (_error) {
    notFound();
  }
}
