import { Suspense } from "react";
import { Loading } from "@/components/admin/admin-ui";
import { VisitorView } from "./visitor-view";

export default function Page({ params }: PageProps<"/admin/audience/visitors/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      {params.then(({ id }) => (
        <VisitorView id={id} />
      ))}
    </Suspense>
  );
}
