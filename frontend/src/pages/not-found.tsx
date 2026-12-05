import { Link } from "react-router-dom";
import { Topbar } from "../components/shell/topbar";

export function NotFoundPage() {
  return (
    <>
      <Topbar crumbs={["Not found"]} />
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="num text-5xl font-medium text-line">404</p>
        <h1 className="mt-4 text-lg font-semibold text-fg">This page does not exist</h1>
        <p className="mt-1 text-sm text-muted">The link may be stale, or the chat was deleted.</p>
        <Link to="/" className="mt-5 inline-flex h-8 items-center rounded-md bg-fg px-3 text-sm font-medium text-ground hover:bg-white">
          Back to chat
        </Link>
      </div>
    </>
  );
}
