import { Hero } from "@/components/hero/Hero";
import { AgentRun } from "@/components/sections/AgentRun";
import { Credits } from "@/components/sections/Credits";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { LiveNumbers } from "@/components/sections/LiveNumbers";
import "./home.css";

export default function Home() {
  return (
    <main className="home">
      <Hero />
      <HowItWorks />
      <LiveNumbers />
      <AgentRun />
      <Credits />
    </main>
  );
}
