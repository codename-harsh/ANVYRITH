"use client";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import "./read.css";

const Room = dynamic(() => import("@/components/room/room"), { ssr: false });
function Open() {
  return <Room id={useSearchParams().get("doc") || ""} />;
}
export default function Read() {
  return (
    <Suspense>
      <Open />
    </Suspense>
  );
}
