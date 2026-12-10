import { CitationShowcase } from "@/components/landing/CitationShowcase";
import { CtaBand } from "@/components/landing/CtaBand";
import { Faq } from "@/components/landing/Faq";
import { FeatureGrid } from "@/components/landing/FeatureGrid";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-[10px] bg-[var(--accent)] px-4 py-2.5 text-[14px] font-semibold text-white"
      >
        Skip to content
      </a>

      <main id="main-content" tabIndex={-1}>
        <Hero />
        <HowItWorks />
        <FeatureGrid />
        <CitationShowcase />
        <Faq />
        <CtaBand />
      </main>

      <Footer />
    </div>
  );
}
