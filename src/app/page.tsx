import { Footer } from "@/components/layout/Footer";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Hero } from "@/components/landing/Hero";
import { Intro } from "@/components/landing/Intro";
import { PhoneShowcase } from "@/components/landing/PhoneShowcase";
import { Story } from "@/components/landing/Story";
import { Benefits, Closing, Problem, Sectors, Showcase, Transform } from "@/components/landing/Sections";

/*
 * The story in order: the promise (hero), the idea in one board (intro), why
 * waiting hurts (problem, the same morning twice), your ticket on your phone,
 * how a ticket lives (the scroll story), where it works (institutions), what
 * each side gains (benefits), the product itself (showcase), the invitation.
 */
export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Intro />
        <Problem />
        <Transform />
        <PhoneShowcase />
        <Story />
        <Sectors />
        <Benefits />
        <Showcase />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
