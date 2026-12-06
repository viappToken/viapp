import type { Metadata } from "next";
import { SendPage } from "@/components/send/SendPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Send a gift",
  description: "Pick a tokenized stock SAC on Stellar, sign with Freighter, and share a gasless claim link.",
};

export default function Send() {
  return <SendPage />;
}
