import { Hero } from "@/components/hero/Hero";
import { Credits } from "@/components/sections/Credits";
import { LiveNumbers } from "@/components/sections/LiveNumbers";
import "./home.css";

export default function Home() {
  return (
    <main className="home">
      <Hero />
      <LiveNumbers />
      <Credits />
    </main>
  );
}
