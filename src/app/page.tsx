import { Footer } from "@/components/layout/Footer";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Hero } from "@/components/landing/Hero";
import { Intro } from "@/components/landing/Intro";
import { QrShowcase } from "@/components/landing/QrShowcase";
import { Benefits, Closing, Problem, Sectors, Showcase, Steps, Transform } from "@/components/landing/Sections";

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Intro />
        <Problem />
        <QrShowcase />
        <Transform />
        <Steps />
        <Sectors />
        <Showcase />
        <Benefits />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
