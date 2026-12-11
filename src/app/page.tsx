import { Footer } from "@/components/layout/Footer";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Hero } from "@/components/landing/Hero";
import { Intro } from "@/components/landing/Intro";
import { PhoneShowcase } from "@/components/landing/PhoneShowcase";
import { Story } from "@/components/landing/Story";
import { Benefits, Closing, Sectors, Showcase, Transform } from "@/components/landing/Sections";
import { Waiting } from "@/components/landing/Waiting";

/*
 * The story in order: the promise (hero), the idea in one board (intro), why
 * waiting gives way (the waiting room becoming a phone, then the same morning
 * twice), your ticket on your phone,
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
        <Waiting />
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
