"use client";

import { useRouter } from "next/navigation";
import { Experiences } from "../components/experiences";
import { PhoneShell } from "../components/phone-shell";

export default function ExperiencesPage() {
  const router = useRouter();
  return (
    <PhoneShell>
      <Experiences onBack={() => router.push("/wallets")} />
    </PhoneShell>
  );
}
