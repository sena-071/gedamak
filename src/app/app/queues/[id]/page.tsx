"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { getApi } from "@/lib/api";
import { Spinner } from "@/components/ui/Spinner";

/** Old v1 links pointed at a queue; send them to that queue's institution. */
export default function QueueRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    getApi()
      .getQueues([id])
      .then((qs) => alive && router.replace(qs[0] ? `/app/institutions/${qs[0].institution_id}` : "/app"))
      .catch(() => alive && router.replace("/app"));
    return () => {
      alive = false;
    };
  }, [id, router]);
  return (
    <div className="grid min-h-[50dvh] place-items-center text-teal-ink">
      <Spinner className="size-6" />
    </div>
  );
}
